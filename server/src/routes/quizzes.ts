import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  classes,
  courseQuizzes,
  quizAttempts,
  quizQuestions,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES, hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const quizzesRoutes = new Hono<AppEnv>();

quizzesRoutes.use('*', loadSession, tenantDb);

const questionInput = z.object({
  prompt: z.string().trim().min(2).max(500),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(6),
  correctIndex: z.number().int().min(0),
});

const quizInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  description: z.string().max(2000).optional(),
  questions: z.array(questionInput).min(1).max(30),
});

const submitInput = z.object({ answers: z.record(z.string(), z.number().int().min(0)) });

quizzesRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const filters = [];
  const classId = c.req.query('classId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (classId) filters.push(eq(courseQuizzes.classId, classId));
  if (subjectId) filters.push(eq(courseQuizzes.subjectId, subjectId));
  if (termId) filters.push(eq(courseQuizzes.termId, termId));
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    filters.push(inArray(courseQuizzes.classId, await teacherClassIds(tx, session.user.id)));
  }

  const rows = await tx
    .select({
      id: courseQuizzes.id,
      classId: courseQuizzes.classId,
      className: classes.name,
      subjectId: courseQuizzes.subjectId,
      subjectName: subjects.name,
      termId: courseQuizzes.termId,
      termName: terms.name,
      title: courseQuizzes.title,
      description: courseQuizzes.description,
      published: courseQuizzes.published,
      creatorName: users.name,
      createdAt: courseQuizzes.createdAt,
    })
    .from(courseQuizzes)
    .innerJoin(classes, eq(courseQuizzes.classId, classes.id))
    .innerJoin(subjects, eq(courseQuizzes.subjectId, subjects.id))
    .innerJoin(terms, eq(courseQuizzes.termId, terms.id))
    .leftJoin(users, eq(courseQuizzes.createdBy, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(courseQuizzes.createdAt));

  const counts = await tx
    .select({ quizId: quizQuestions.quizId })
    .from(quizQuestions);
  const attempts = await tx.select({ quizId: quizAttempts.quizId }).from(quizAttempts);

  return c.json(
    rows.map((row) => ({
      ...row,
      questions: counts.filter((entry) => entry.quizId === row.id).length,
      attempts: attempts.filter((entry) => entry.quizId === row.id).length,
    })),
  );
});

quizzesRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = quizInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.questions.some((question) => question.correctIndex >= question.options.length)) {
    return c.json({ error: 'A correct answer is outside its options' }, 400);
  }

  const tx = c.get('db');
  const session = c.get('session')!;
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!classIds.includes(parsed.data.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const schoolId = c.get('schoolId')!;
  const result = await tx.transaction(async (nested) => {
    const [quiz] = await nested
      .insert(courseQuizzes)
      .values({
        schoolId,
        classId: parsed.data.classId,
        subjectId: parsed.data.subjectId,
        termId: parsed.data.termId,
        title: parsed.data.title,
        description: parsed.data.description,
        createdBy: session.user.id,
      })
      .returning();
    const questions = await nested
      .insert(quizQuestions)
      .values(
        parsed.data.questions.map((question, index) => ({
          schoolId,
          quizId: quiz.id,
          prompt: question.prompt,
          options: question.options,
          correctIndex: question.correctIndex,
          orderIndex: index + 1,
        })),
      )
      .returning();
    return { ...quiz, questions };
  });

  return c.json(result, 201);
});

quizzesRoutes.patch('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = z
    .object({
      published: z.boolean().optional(),
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().max(2000).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select()
    .from(courseQuizzes)
    .where(eq(courseQuizzes.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.createdBy !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const [row] = await tx
    .update(courseQuizzes)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(courseQuizzes.id, existing.id))
    .returning();
  return c.json(row);
});

quizzesRoutes.delete('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [existing] = await tx
    .select()
    .from(courseQuizzes)
    .where(eq(courseQuizzes.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);
  if (existing.createdBy !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await tx.delete(courseQuizzes).where(eq(courseQuizzes.id, existing.id));
  return c.json({ ok: true });
});

quizzesRoutes.get('/detail/:id', async (c) => {
  const tx = c.get('db');
  const [quiz] = await tx
    .select({
      id: courseQuizzes.id,
      classId: courseQuizzes.classId,
      className: classes.name,
      subjectName: subjects.name,
      termName: terms.name,
      title: courseQuizzes.title,
      description: courseQuizzes.description,
      published: courseQuizzes.published,
    })
    .from(courseQuizzes)
    .innerJoin(classes, eq(courseQuizzes.classId, classes.id))
    .innerJoin(subjects, eq(courseQuizzes.subjectId, subjects.id))
    .innerJoin(terms, eq(courseQuizzes.termId, terms.id))
    .where(eq(courseQuizzes.id, c.req.param('id')))
    .limit(1);
  if (!quiz) return c.json({ error: 'Not found' }, 404);

  const questions = await tx
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quiz.id))
    .orderBy(asc(quizQuestions.orderIndex));
  return c.json({ quiz, questions });
});

quizzesRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student?.classId) return c.json({ child: resolved.child, quizzes: [] });

  const rows = await tx
    .select({
      id: courseQuizzes.id,
      title: courseQuizzes.title,
      description: courseQuizzes.description,
      subjectName: subjects.name,
      termName: terms.name,
      createdAt: courseQuizzes.createdAt,
    })
    .from(courseQuizzes)
    .innerJoin(subjects, eq(courseQuizzes.subjectId, subjects.id))
    .innerJoin(terms, eq(courseQuizzes.termId, terms.id))
    .where(
      and(eq(courseQuizzes.classId, student.classId), eq(courseQuizzes.published, true)),
    )
    .orderBy(desc(courseQuizzes.createdAt));

  const ids = rows.map((row) => row.id);
  const questions =
    ids.length > 0
      ? await tx
          .select({ quizId: quizQuestions.quizId })
          .from(quizQuestions)
          .where(inArray(quizQuestions.quizId, ids))
      : [];
  const attempts = await tx
    .select()
    .from(quizAttempts)
    .where(eq(quizAttempts.studentId, resolved.child.studentId));

  return c.json({
    child: resolved.child,
    quizzes: rows.map((row) => {
      const attempt = attempts.find((entry) => entry.quizId === row.id);
      return {
        ...row,
        questions: questions.filter((entry) => entry.quizId === row.id).length,
        attempt: attempt
          ? { score: attempt.score, maxScore: attempt.maxScore, submittedAt: attempt.submittedAt }
          : null,
      };
    }),
  });
});

quizzesRoutes.get('/me/:id', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  const [quiz] = await tx
    .select()
    .from(courseQuizzes)
    .where(eq(courseQuizzes.id, c.req.param('id')))
    .limit(1);
  if (!quiz || !student?.classId || quiz.classId !== student.classId || !quiz.published) {
    return c.json({ error: 'Not found' }, 404);
  }

  const [attempt] = await tx
    .select()
    .from(quizAttempts)
    .where(
      and(
        eq(quizAttempts.quizId, quiz.id),
        eq(quizAttempts.studentId, resolved.child.studentId),
      ),
    )
    .limit(1);

  const questions = await tx
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quiz.id))
    .orderBy(asc(quizQuestions.orderIndex));

  return c.json({
    quiz: { id: quiz.id, title: quiz.title, description: quiz.description },
    // Correct answers are only returned after the attempt.
    questions: attempt
      ? questions
      : questions.map((question) => ({ ...question, correctIndex: -1 })),
    attempt: attempt
      ? {
          score: attempt.score,
          maxScore: attempt.maxScore,
          answers: attempt.answers,
          submittedAt: attempt.submittedAt,
        }
      : null,
  });
});

quizzesRoutes.post('/me/:id/submit', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = submitInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  const [quiz] = await tx
    .select()
    .from(courseQuizzes)
    .where(eq(courseQuizzes.id, c.req.param('id')))
    .limit(1);
  if (!quiz || !student?.classId || quiz.classId !== student.classId || !quiz.published) {
    return c.json({ error: 'Not found' }, 404);
  }

  const [existing] = await tx
    .select({ id: quizAttempts.id })
    .from(quizAttempts)
    .where(
      and(
        eq(quizAttempts.quizId, quiz.id),
        eq(quizAttempts.studentId, resolved.child.studentId),
      ),
    )
    .limit(1);
  if (existing) return c.json({ error: 'You already submitted this quiz' }, 409);

  const questions = await tx
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quiz.id));
  const validIds = new Set(questions.map((question) => question.id));
  if (Object.keys(parsed.data.answers).some((id) => !validIds.has(id))) {
    return c.json({ error: 'One or more answers do not belong to this quiz' }, 400);
  }

  const score = questions.reduce(
    (sum, question) => sum + (parsed.data.answers[question.id] === question.correctIndex ? 1 : 0),
    0,
  );

  const [row] = await tx
    .insert(quizAttempts)
    .values({
      schoolId: c.get('schoolId')!,
      quizId: quiz.id,
      studentId: resolved.child.studentId,
      answers: parsed.data.answers,
      score,
      maxScore: questions.length,
      submittedAt: new Date(),
    })
    .returning();
  return c.json(row, 201);
});

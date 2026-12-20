import { and, asc, desc, eq, inArray, isNull, notInArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  assessmentTypes,
  assignmentSubmissions,
  assignments,
  classes,
  classLevels,
  scores,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
import { requireFeature } from '../lib/features.js';
import { CA_TOTAL_MAX } from '../lib/assessment.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const assignmentsRoutes = new Hono<AppEnv>();

assignmentsRoutes.use('*', loadSession, tenantDb);
assignmentsRoutes.use('*', requireFeature('assignments'));

const assignmentInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  title: z.string().min(2).max(160),
  instructions: z.string().max(5000).optional(),
  dueAt: z.string().optional(),
  maxScore: z.number().int().positive().max(1000).optional(),
});

assignmentsRoutes.get('/', async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');

  const filters = [];
  if (classId) filters.push(eq(assignments.classId, classId));
  if (termId) filters.push(eq(assignments.termId, termId));

  const tx = c.get('db');
  const session = c.get('session')!;
  const rows = await tx
    .select({
      id: assignments.id,
      title: assignments.title,
      instructions: assignments.instructions,
      dueAt: assignments.dueAt,
      maxScore: assignments.maxScore,
      createdAt: assignments.createdAt,
      classId: assignments.classId,
      termId: assignments.termId,
      className: classes.name,
      levelName: classLevels.name,
      subjectName: subjects.name,
      termName: terms.name,
      caTypeId: assessmentTypes.id,
      caTypeName: assessmentTypes.name,
      caMaxScore: assessmentTypes.maxScore,
    })
    .from(assignments)
    .innerJoin(classes, eq(assignments.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(assignments.subjectId, subjects.id))
    .innerJoin(terms, eq(assignments.termId, terms.id))
    .leftJoin(assessmentTypes, eq(assessmentTypes.assignmentId, assignments.id))
    .where(
      isTeacherScoped(c.get('roles') ?? session.user.role)
        ? and(
            ...(classId ? [eq(assignments.classId, classId)] : []),
            ...(termId ? [eq(assignments.termId, termId)] : []),
            inArray(assignments.classId, await teacherClassIds(tx, session.user.id)),
          )
        : filters.length > 0
          ? and(...filters)
          : undefined,
    )
    .orderBy(desc(assignments.createdAt));

  const submissions = await tx
    .select({
      assignmentId: assignmentSubmissions.assignmentId,
      gradedAt: assignmentSubmissions.gradedAt,
    })
    .from(assignmentSubmissions);

  return c.json(
    rows.map((row) => {
      const mine = submissions.filter((submission) => submission.assignmentId === row.id);
      return {
        ...row,
        submissions: mine.length,
        graded: mine.filter((submission) => submission.gradedAt).length,
      };
    }),
  );
});

assignmentsRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = assignmentInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  if (isTeacherScoped(c.get('roles') ?? c.get('session')!.user.role)) {
    const classIds = await teacherClassIds(c.get('db'), c.get('session')!.user.id);
    if (!classIds.includes(parsed.data.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const [row] = await c
    .get('db')
    .insert(assignments)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      dueAt: parsed.data.dueAt ? new Date(parsed.data.dueAt) : undefined,
      createdBy: c.get('session')!.user.id,
    })
    .returning();

  return c.json(row, 201);
});

assignmentsRoutes.get('/:id/submissions', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');

  const [assignment] = await tx
    .select({
      id: assignments.id,
      title: assignments.title,
      classId: assignments.classId,
      className: classes.name,
      levelName: classLevels.name,
      subjectName: subjects.name,
      maxScore: assignments.maxScore,
    })
    .from(assignments)
    .innerJoin(classes, eq(assignments.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(assignments.subjectId, subjects.id))
    .where(eq(assignments.id, c.req.param('id')))
    .limit(1);
  if (!assignment) return c.json({ error: 'Not found' }, 404);

  if (isTeacherScoped(c.get('roles') ?? c.get('session')!.user.role)) {
    const classIds = await teacherClassIds(tx, c.get('session')!.user.id);
    if (!classIds.includes(assignment.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const roster = await tx
    .select({ studentId: students.id, name: users.name, regNumber: users.regNumber })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(students.classId, assignment.classId), isNull(students.deletedAt)))
    .orderBy(asc(users.name));

  const submissions = await tx
    .select()
    .from(assignmentSubmissions)
    .where(eq(assignmentSubmissions.assignmentId, assignment.id));

  return c.json({
    assignment,
    rows: roster.map((student) => ({
      ...student,
      submission:
        submissions.find((submission) => submission.studentId === student.studentId) ?? null,
    })),
  });
});

const gradeInput = z.object({
  score: z.number().min(0),
  feedback: z.string().max(2000).optional(),
});

assignmentsRoutes.patch(
  '/submissions/:id',
  requireRole(...TEACHING_ROLES),
  async (c) => {
    const parsed = gradeInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

    const tx = c.get('db');
    const [row] = await tx
      .select({
        submission: assignmentSubmissions,
        maxScore: assignments.maxScore,
        classId: assignments.classId,
      })
      .from(assignmentSubmissions)
      .innerJoin(assignments, eq(assignmentSubmissions.assignmentId, assignments.id))
      .where(eq(assignmentSubmissions.id, c.req.param('id')))
      .limit(1);
    if (!row) return c.json({ error: 'Not found' }, 404);

    if (isTeacherScoped(c.get('roles') ?? c.get('session')!.user.role)) {
      const classIds = await teacherClassIds(tx, c.get('session')!.user.id);
      if (!classIds.includes(row.classId)) {
        return c.json({ error: 'Forbidden' }, 403);
      }
    }

    if (row.maxScore !== null && parsed.data.score > row.maxScore) {
      return c.json({ error: 'Score is above the maximum for this assignment' }, 400);
    }

    const [updated] = await tx
      .update(assignmentSubmissions)
      .set({
        score: String(parsed.data.score),
        feedback: parsed.data.feedback,
        gradedBy: c.get('session')!.user.id,
        gradedAt: new Date(),
      })
      .where(eq(assignmentSubmissions.id, row.submission.id))
      .returning();

    return c.json(updated);
  },
);

const postCaInput = z.object({ weight: z.number().int().positive().max(40) });

assignmentsRoutes.post('/:id/post-ca', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = postCaInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Weight must be between 1 and 40' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const schoolId = c.get('schoolId')!;

  const [assignment] = await tx
    .select()
    .from(assignments)
    .where(eq(assignments.id, c.req.param('id')))
    .limit(1);
  if (!assignment) return c.json({ error: 'Not found' }, 404);

  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!classIds.includes(assignment.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const maxScore = assignment.maxScore;
  if (!maxScore) {
    return c.json({ error: 'Set a maximum score on this assignment first' }, 400);
  }

  const submissions = await tx
    .select({ studentId: assignmentSubmissions.studentId, score: assignmentSubmissions.score })
    .from(assignmentSubmissions)
    .where(eq(assignmentSubmissions.assignmentId, assignment.id));
  const graded = submissions.filter((row) => row.score !== null);
  if (graded.length === 0) {
    return c.json({ error: 'Grade at least one submission first' }, 400);
  }

  const [existingType] = await tx
    .select()
    .from(assessmentTypes)
    .where(eq(assessmentTypes.assignmentId, assignment.id))
    .limit(1);

  const caTypes = await tx
    .select({
      name: assessmentTypes.name,
      maxScore: assessmentTypes.maxScore,
      orderIndex: assessmentTypes.orderIndex,
    })
    .from(assessmentTypes)
    .where(
      and(
        eq(assessmentTypes.isExam, false),
        eq(assessmentTypes.classId, assignment.classId),
        eq(assessmentTypes.termId, assignment.termId),
      ),
    );
  const used =
    caTypes.reduce((sum, row) => sum + row.maxScore, 0) - (existingType?.maxScore ?? 0);
  if (used + parsed.data.weight > CA_TOTAL_MAX) {
    return c.json(
      {
        error: `CA is capped at ${CA_TOTAL_MAX}. Only ${Math.max(0, CA_TOTAL_MAX - used)} point(s) left.`,
      },
      400,
    );
  }

  let type = existingType;
  if (type) {
    [type] = await tx
      .update(assessmentTypes)
      .set({ maxScore: parsed.data.weight })
      .where(eq(assessmentTypes.id, type.id))
      .returning();
  } else {
    const names = new Set(caTypes.map((row) => row.name));
    let number = 1;
    while (names.has(`CA${number}`)) number += 1;
    const orderIndex = caTypes.reduce((top, row) => Math.max(top, row.orderIndex), 0) + 1;
    [type] = await tx
      .insert(assessmentTypes)
      .values({
        schoolId,
        name: `CA${number}`,
        maxScore: parsed.data.weight,
        orderIndex,
        classId: assignment.classId,
        termId: assignment.termId,
        assignmentId: assignment.id,
      })
      .returning();
  }

  for (const entry of graded) {
    const value = ((Number(entry.score) / maxScore) * parsed.data.weight).toFixed(2);
    await tx
      .insert(scores)
      .values({
        schoolId,
        studentId: entry.studentId,
        subjectId: assignment.subjectId,
        classId: assignment.classId,
        termId: assignment.termId,
        assessmentTypeId: type.id,
        score: value,
        source: 'assignment',
        enteredBy: session.user.id,
      })
      .onConflictDoUpdate({
        target: [scores.studentId, scores.subjectId, scores.termId, scores.assessmentTypeId],
        set: { score: value, source: 'assignment', enteredBy: session.user.id },
      });
  }

  await tx
    .delete(scores)
    .where(
      and(
        eq(scores.assessmentTypeId, type.id),
        notInArray(
          scores.studentId,
          graded.map((row) => row.studentId),
        ),
      ),
    );

  return c.json({ assessmentType: type, posted: graded.length });
});

assignmentsRoutes.delete('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const [assignment] = await tx
    .select({ classId: assignments.classId })
    .from(assignments)
    .where(eq(assignments.id, c.req.param('id')))
    .limit(1);
  if (!assignment) return c.json({ error: 'Not found' }, 404);

  if (isTeacherScoped(c.get('roles') ?? c.get('session')!.user.role)) {
    const classIds = await teacherClassIds(tx, c.get('session')!.user.id);
    if (!classIds.includes(assignment.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  await tx.delete(assignments).where(eq(assignments.id, c.req.param('id')));
  return c.json({ ok: true });
});

assignmentsRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ id: students.id, classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student?.classId) return c.json({ child: resolved.child, assignments: [] });

  const termId = c.req.query('termId');
  const filters = [eq(assignments.classId, student.classId)];
  if (termId) filters.push(eq(assignments.termId, termId));

  const rows = await tx
    .select({
      id: assignments.id,
      title: assignments.title,
      instructions: assignments.instructions,
      dueAt: assignments.dueAt,
      maxScore: assignments.maxScore,
      subjectName: subjects.name,
      termName: terms.name,
      submittedAt: assignmentSubmissions.submittedAt,
      content: assignmentSubmissions.content,
      score: assignmentSubmissions.score,
      feedback: assignmentSubmissions.feedback,
      gradedAt: assignmentSubmissions.gradedAt,
    })
    .from(assignments)
    .innerJoin(subjects, eq(assignments.subjectId, subjects.id))
    .innerJoin(terms, eq(assignments.termId, terms.id))
    .leftJoin(
      assignmentSubmissions,
      and(
        eq(assignmentSubmissions.assignmentId, assignments.id),
        eq(assignmentSubmissions.studentId, student.id),
      ),
    )
    .where(and(...filters))
    .orderBy(desc(assignments.createdAt));

  return c.json({ child: resolved.child, assignments: rows });
});

assignmentsRoutes.post('/:id/submit', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  if (!hasRole(c.get('roles') ?? session.user.role, ['student'])) {
    return c.json({ error: 'Only a student can submit an assignment' }, 403);
  }
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = z
    .object({ content: z.string().min(1).max(10000) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [assignment] = await tx
    .select()
    .from(assignments)
    .where(eq(assignments.id, c.req.param('id')))
    .limit(1);
  if (!assignment) return c.json({ error: 'Not found' }, 404);

  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student || student.classId !== assignment.classId) {
    return c.json({ error: 'This assignment is not for your class' }, 403);
  }

  const [existing] = await tx
    .select()
    .from(assignmentSubmissions)
    .where(
      and(
        eq(assignmentSubmissions.assignmentId, assignment.id),
        eq(assignmentSubmissions.studentId, student.id),
      ),
    )
    .limit(1);

  if (existing?.gradedAt) {
    return c.json({ error: 'This submission has already been graded' }, 400);
  }

  if (existing) {
    const [updated] = await tx
      .update(assignmentSubmissions)
      .set({ content: parsed.data.content, submittedAt: new Date() })
      .where(eq(assignmentSubmissions.id, existing.id))
      .returning();
    return c.json(updated);
  }

  const [created] = await tx
    .insert(assignmentSubmissions)
    .values({
      schoolId: c.get('schoolId')!,
      assignmentId: assignment.id,
      studentId: student.id,
      content: parsed.data.content,
    })
    .returning();

  return c.json(created, 201);
});

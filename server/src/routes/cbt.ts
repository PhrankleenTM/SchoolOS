import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  assessmentTypes,
  attemptAnswers,
  examAttempts,
  examClasses,
  examQuestions,
  exams,
  options,
  questionBanks,
  questions,
  scores,
  students,
  subjects,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { seededShuffle } from '../lib/shuffle.js';
import type { AppEnv } from '../types.js';

export const cbtRoutes = new Hono<AppEnv>();

cbtRoutes.use('*', loadSession, tenantDb);

const author = requireRole('school_admin', 'exam_officer', 'teacher');

const bankInput = z.object({
  subjectId: z.string().uuid(),
  name: z.string().min(2).max(120),
  description: z.string().max(300).optional(),
});

const optionInput = z.object({
  label: z.string().min(1).max(4),
  text: z.string().min(1).max(500),
  isCorrect: z.boolean().optional(),
});

const questionInput = z.object({
  bankId: z.string().uuid(),
  type: z.enum(['mcq_single', 'mcq_multi', 'true_false', 'short_answer']),
  text: z.string().min(1).max(2000),
  marks: z.number().int().positive().max(100).optional(),
  options: z.array(optionInput).max(10).optional(),
});

cbtRoutes.get('/banks', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: questionBanks.id,
      name: questionBanks.name,
      description: questionBanks.description,
      subjectId: questionBanks.subjectId,
      subjectName: subjects.name,
    })
    .from(questionBanks)
    .innerJoin(subjects, eq(questionBanks.subjectId, subjects.id))
    .orderBy(desc(questionBanks.createdAt));
  return c.json(rows);
});

cbtRoutes.post('/banks', author, async (c) => {
  const parsed = bankInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(questionBanks)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      createdBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

cbtRoutes.delete('/banks/:id', author, async (c) => {
  const [row] = await c
    .get('db')
    .delete(questionBanks)
    .where(eq(questionBanks.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

cbtRoutes.get('/questions', async (c) => {
  const bankId = c.req.query('bankId');
  if (!bankId) return c.json({ error: 'bankId is required' }, 400);

  const tx = c.get('db');
  const rows = await tx
    .select()
    .from(questions)
    .where(eq(questions.bankId, bankId))
    .orderBy(asc(questions.createdAt));

  const optionRows =
    rows.length === 0
      ? []
      : await tx
          .select()
          .from(options)
          .where(inArray(options.questionId, rows.map((row) => row.id)))
          .orderBy(asc(options.orderIndex));

  return c.json(
    rows.map((question) => ({
      ...question,
      options: optionRows.filter((option) => option.questionId === question.id),
    })),
  );
});

cbtRoutes.post('/questions', author, async (c) => {
  const parsed = questionInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const input = parsed.data;
  const objective = input.type !== 'short_answer';
  const optionList = input.options ?? [];

  if (objective) {
    if (optionList.length < 2) {
      return c.json({ error: 'Objective questions need at least 2 options' }, 400);
    }
    const correct = optionList.filter((option) => option.isCorrect).length;
    if (correct === 0) return c.json({ error: 'Mark at least one correct option' }, 400);
    if (input.type !== 'mcq_multi' && correct > 1) {
      return c.json({ error: 'Only multiple choice multi allows several correct options' }, 400);
    }
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const [question] = await tx
    .insert(questions)
    .values({
      schoolId,
      bankId: input.bankId,
      type: input.type,
      text: input.text,
      marks: input.marks ?? 1,
      createdBy: c.get('session')!.user.id,
    })
    .returning();

  if (objective) {
    await tx.insert(options).values(
      optionList.map((option, index) => ({
        schoolId,
        questionId: question.id,
        label: option.label,
        text: option.text,
        isCorrect: option.isCorrect ?? false,
        orderIndex: index,
      })),
    );
  }

  return c.json(question, 201);
});

cbtRoutes.delete('/questions/:id', author, async (c) => {
  const [row] = await c
    .get('db')
    .delete(questions)
    .where(and(eq(questions.id, c.req.param('id')), eq(questions.schoolId, c.get('schoolId')!)))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const examInput = z.object({
  title: z.string().min(2).max(160),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  kind: z.enum(['test', 'exam']),
  durationMinutes: z.number().int().min(5).max(240),
  assessmentTypeId: z.string().uuid().optional(),
  classIds: z.array(z.string().uuid()).min(1),
  questionIds: z.array(z.string().uuid()).min(1),
  startAt: z.string().optional(),
  endAt: z.string().optional(),
  passMark: z.number().int().min(0).max(100).optional(),
});

cbtRoutes.post('/exams', author, async (c) => {
  const parsed = examInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const input = parsed.data;

  const [exam] = await tx
    .insert(exams)
    .values({
      schoolId,
      title: input.title,
      subjectId: input.subjectId,
      termId: input.termId,
      kind: input.kind,
      durationMinutes: input.durationMinutes,
      assessmentTypeId: input.assessmentTypeId,
      startAt: input.startAt ? new Date(input.startAt) : undefined,
      endAt: input.endAt ? new Date(input.endAt) : undefined,
      passMark: input.passMark,
      createdBy: c.get('session')!.user.id,
    })
    .returning();

  await tx
    .insert(examClasses)
    .values(input.classIds.map((classId) => ({ schoolId, examId: exam.id, classId })));
  await tx.insert(examQuestions).values(
    input.questionIds.map((questionId, index) => ({
      schoolId,
      examId: exam.id,
      questionId,
      orderIndex: index,
    })),
  );

  return c.json(exam, 201);
});

cbtRoutes.get('/exams', async (c) => {
  const tx = c.get('db');
  const rows = await tx
    .select({
      id: exams.id,
      title: exams.title,
      kind: exams.kind,
      durationMinutes: exams.durationMinutes,
      status: exams.status,
      startAt: exams.startAt,
      endAt: exams.endAt,
      subjectName: subjects.name,
      createdAt: exams.createdAt,
    })
    .from(exams)
    .innerJoin(subjects, eq(exams.subjectId, subjects.id))
    .orderBy(desc(exams.createdAt));

  const questionCounts = await tx
    .select({ examId: examQuestions.examId, questionId: examQuestions.questionId })
    .from(examQuestions);

  return c.json(
    rows.map((row) => ({
      ...row,
      questionCount: questionCounts.filter((entry) => entry.examId === row.id).length,
    })),
  );
});

cbtRoutes.patch('/exams/:id', author, async (c) => {
  const parsed = z
    .object({ status: z.enum(['draft', 'scheduled', 'live', 'closed']) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(exams)
    .set({ status: parsed.data.status })
    .where(eq(exams.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

cbtRoutes.get('/exams/:id/questions', async (c) => {
  const tx = c.get('db');
  const rows = await tx
    .select({ question: questions, orderIndex: examQuestions.orderIndex })
    .from(examQuestions)
    .innerJoin(questions, eq(examQuestions.questionId, questions.id))
    .where(eq(examQuestions.examId, c.req.param('id')))
    .orderBy(asc(examQuestions.orderIndex));

  const optionRows =
    rows.length === 0
      ? []
      : await tx
          .select()
          .from(options)
          .where(inArray(options.questionId, rows.map((row) => row.question.id)))
          .orderBy(asc(options.orderIndex));

  return c.json(
    rows.map((row) => ({
      ...row.question,
      options: optionRows.filter((option) => option.questionId === row.question.id),
    })),
  );
});

cbtRoutes.get('/exams/:id/analytics', async (c) => {
  const tx = c.get('db');
  const examId = c.req.param('id');

  const attempts = await tx
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.examId, examId));
  const finished = attempts.filter((attempt) => attempt.status !== 'in_progress');
  const values = finished.map((attempt) => Number(attempt.score ?? 0));

  const assignedClasses = await tx
    .select({ classId: examClasses.classId })
    .from(examClasses)
    .where(eq(examClasses.examId, examId));
  const classIds = assignedClasses.map((row) => row.classId);
  const eligible =
    classIds.length === 0
      ? 0
      : (
          await tx
            .select({ id: students.id })
            .from(students)
            .where(and(inArray(students.classId, classIds), eq(students.status, 'active')))
        ).length;

  return c.json({
    attempts: attempts.length,
    submitted: finished.length,
    notTaken: Math.max(0, eligible - new Set(attempts.map((a) => a.studentId)).size),
    averageScore: values.length
      ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2))
      : null,
    highest: values.length ? Math.max(...values) : null,
    lowest: values.length ? Math.min(...values) : null,
  });
});

cbtRoutes.get('/available', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);
  if (!student?.classId) return c.json({ exams: [] });

  const rows = await tx
    .select({
      id: exams.id,
      title: exams.title,
      durationMinutes: exams.durationMinutes,
      status: exams.status,
      startAt: exams.startAt,
      endAt: exams.endAt,
      maxAttempts: exams.maxAttempts,
      subjectName: subjects.name,
    })
    .from(exams)
    .innerJoin(examClasses, eq(examClasses.examId, exams.id))
    .innerJoin(subjects, eq(exams.subjectId, subjects.id))
    .where(
      and(
        eq(examClasses.classId, student.classId),
        inArray(exams.status, ['scheduled', 'live']),
      ),
    )
    .orderBy(asc(exams.startAt));

  const attempts = await tx
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.studentId, student.id));

  return c.json({
    exams: rows.map((row) => {
      const mine = attempts.filter((attempt) => attempt.examId === row.id);
      return {
        ...row,
        attempts: mine.length,
        activeAttemptId: mine.find((attempt) => attempt.status === 'in_progress')?.id ?? null,
      };
    }),
  });
});

cbtRoutes.post('/exams/:id/start', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const examId = c.req.param('id');

  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);
  if (!student) return c.json({ error: 'No student profile' }, 404);

  const [exam] = await tx.select().from(exams).where(eq(exams.id, examId)).limit(1);
  if (!exam) return c.json({ error: 'Exam not found' }, 404);
  if (exam.status !== 'live') return c.json({ error: 'This exam is not live' }, 400);

  const [assigned] = await tx
    .select({ id: examClasses.id })
    .from(examClasses)
    .where(and(eq(examClasses.examId, examId), eq(examClasses.classId, student.classId!)))
    .limit(1);
  if (!assigned) return c.json({ error: 'This exam is not for your class' }, 403);

  const attempts = await tx
    .select()
    .from(examAttempts)
    .where(and(eq(examAttempts.examId, examId), eq(examAttempts.studentId, student.id)))
    .orderBy(desc(examAttempts.attemptNumber));

  const active = attempts.find((attempt) => attempt.status === 'in_progress');
  if (active) return c.json({ attemptId: active.id, resumed: true });

  if (attempts.length >= exam.maxAttempts) {
    return c.json({ error: 'No attempts left' }, 400);
  }

  const [attempt] = await tx
    .insert(examAttempts)
    .values({
      schoolId: c.get('schoolId')!,
      examId,
      studentId: student.id,
      attemptNumber: attempts.length + 1,
      expiresAt: new Date(Date.now() + exam.durationMinutes * 60_000),
    })
    .returning();

  return c.json({ attemptId: attempt.id, resumed: false }, 201);
});

cbtRoutes.get('/attempts/:id', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);

  const [attempt] = await tx
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, c.req.param('id')))
    .limit(1);
  if (!attempt) return c.json({ error: 'Not found' }, 404);
  if (!student || attempt.studentId !== student.id) return c.json({ error: 'Forbidden' }, 403);

  const [exam] = await tx.select().from(exams).where(eq(exams.id, attempt.examId)).limit(1);

  const questionRows = await tx
    .select({ question: questions, orderIndex: examQuestions.orderIndex })
    .from(examQuestions)
    .innerJoin(questions, eq(examQuestions.questionId, questions.id))
    .where(eq(examQuestions.examId, attempt.examId))
    .orderBy(asc(examQuestions.orderIndex));

  const optionRows =
    questionRows.length === 0
      ? []
      : await tx
          .select({
            id: options.id,
            questionId: options.questionId,
            label: options.label,
            text: options.text,
          })
          .from(options)
          .where(inArray(options.questionId, questionRows.map((row) => row.question.id)))
          .orderBy(asc(options.orderIndex));

  const answers = await tx
    .select()
    .from(attemptAnswers)
    .where(eq(attemptAnswers.attemptId, attempt.id));

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000),
  );

  const orderedQuestions = exam?.shuffleQuestions
    ? seededShuffle(questionRows, `${attempt.id}:questions`)
    : questionRows;

  return c.json({
    attempt: {
      id: attempt.id,
      examId: attempt.examId,
      status: attempt.status,
      expiresAt: attempt.expiresAt,
      score: attempt.score,
      maxScore: attempt.maxScore,
    },
    exam: { title: exam?.title ?? 'Exam', durationMinutes: exam?.durationMinutes ?? 0 },
    questions: orderedQuestions.map((row) => {
      const questionOptions = optionRows.filter(
        (option) => option.questionId === row.question.id,
      );
      return {
        ...row.question,
        options: exam?.shuffleOptions
          ? seededShuffle(questionOptions, `${attempt.id}:${row.question.id}`)
          : questionOptions,
      };
    }),
    answers: answers.map((answer) => ({
      questionId: answer.questionId,
      selectedOptionIds: answer.selectedOptionIds ?? [],
      answerText: answer.answerText,
      isFlagged: answer.isFlagged,
    })),
    remainingSeconds,
  });
});

cbtRoutes.post('/attempts/:id/answers', async (c) => {
  const parsed = z
    .object({
      answers: z
        .array(
          z.object({
            questionId: z.string().uuid(),
            selectedOptionIds: z.array(z.string().uuid()).optional(),
            answerText: z.string().max(5000).optional(),
            isFlagged: z.boolean().optional(),
          }),
        )
        .min(1)
        .max(200),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);
  const [attempt] = await tx
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, c.req.param('id')))
    .limit(1);

  if (!attempt || !student || attempt.studentId !== student.id) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  if (attempt.status !== 'in_progress') {
    return c.json({ error: 'This attempt is already closed' }, 400);
  }

  for (const answer of parsed.data.answers) {
    const [existing] = await tx
      .select({ id: attemptAnswers.id })
      .from(attemptAnswers)
      .where(
        and(
          eq(attemptAnswers.attemptId, attempt.id),
          eq(attemptAnswers.questionId, answer.questionId),
        ),
      )
      .limit(1);

    const values = {
      selectedOptionIds: answer.selectedOptionIds,
      answerText: answer.answerText,
      isFlagged: answer.isFlagged ?? false,
      savedAt: new Date(),
    };

    if (existing) {
      await tx.update(attemptAnswers).set(values).where(eq(attemptAnswers.id, existing.id));
    } else {
      await tx.insert(attemptAnswers).values({
        schoolId: c.get('schoolId')!,
        attemptId: attempt.id,
        questionId: answer.questionId,
        ...values,
      });
    }
  }

  return c.json({ saved: parsed.data.answers.length });
});

cbtRoutes.post('/attempts/:id/submit', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.userId, session.user.id))
    .limit(1);
  const [attempt] = await tx
    .select()
    .from(examAttempts)
    .where(eq(examAttempts.id, c.req.param('id')))
    .limit(1);

  if (!attempt || !student || attempt.studentId !== student.id) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  if (attempt.status !== 'in_progress') {
    return c.json({ score: attempt.score, maxScore: attempt.maxScore, alreadySubmitted: true });
  }

  const [exam] = await tx.select().from(exams).where(eq(exams.id, attempt.examId)).limit(1);
  if (!exam) return c.json({ error: 'Exam not found' }, 404);

  const questionRows = await tx
    .select({ question: questions })
    .from(examQuestions)
    .innerJoin(questions, eq(examQuestions.questionId, questions.id))
    .where(eq(examQuestions.examId, attempt.examId));

  const questionIds = questionRows.map((row) => row.question.id);
  const correctOptions =
    questionIds.length === 0
      ? []
      : await tx
          .select({ questionId: options.questionId, id: options.id })
          .from(options)
          .where(and(inArray(options.questionId, questionIds), eq(options.isCorrect, true)));

  const answers = await tx
    .select()
    .from(attemptAnswers)
    .where(eq(attemptAnswers.attemptId, attempt.id));

  let score = 0;
  let maxScore = 0;
  let correct = 0;

  for (const row of questionRows) {
    maxScore += row.question.marks;
    if (row.question.type === 'short_answer') continue;

    const answer = answers.find((entry) => entry.questionId === row.question.id);
    const expected = correctOptions
      .filter((option) => option.questionId === row.question.id)
      .map((option) => option.id)
      .sort();
    const selected = [...(answer?.selectedOptionIds ?? [])].sort();
    const isCorrect =
      expected.length > 0 &&
      expected.length === selected.length &&
      expected.every((value, index) => value === selected[index]);

    if (isCorrect) {
      score += row.question.marks;
      correct += 1;
    }
  }

  const expired = new Date(attempt.expiresAt).getTime() < Date.now();

  const [updated] = await tx
    .update(examAttempts)
    .set({
      status: expired ? 'expired' : 'submitted',
      submittedAt: new Date(),
      score: String(score),
      maxScore: String(maxScore),
    })
    .where(eq(examAttempts.id, attempt.id))
    .returning();

  if (exam.assessmentTypeId && student.classId && maxScore > 0) {
    const [type] = await tx
      .select()
      .from(assessmentTypes)
      .where(eq(assessmentTypes.id, exam.assessmentTypeId))
      .limit(1);

    if (type) {
      const componentScore = Math.round((score / maxScore) * type.maxScore);
      const [existing] = await tx
        .select()
        .from(scores)
        .where(
          and(
            eq(scores.studentId, student.id),
            eq(scores.subjectId, exam.subjectId),
            eq(scores.termId, exam.termId),
            eq(scores.assessmentTypeId, type.id),
          ),
        )
        .limit(1);

      if (existing) {
        if (!existing.locked) {
          await tx
            .update(scores)
            .set({ score: String(componentScore), source: 'cbt', enteredBy: session.user.id })
            .where(eq(scores.id, existing.id));
        }
      } else {
        await tx.insert(scores).values({
          schoolId: c.get('schoolId')!,
          studentId: student.id,
          subjectId: exam.subjectId,
          classId: student.classId,
          termId: exam.termId,
          assessmentTypeId: type.id,
          score: String(componentScore),
          source: 'cbt',
          enteredBy: session.user.id,
        });
      }
    }
  }

  return c.json({
    score: updated.score,
    maxScore: updated.maxScore,
    correct,
    total: questionRows.length,
    expired,
  });
});

import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { parse } from 'csv-parse/sync';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  assessmentTypes,
  attemptAnswers,
  classes,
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
import { requireFeature } from '../lib/features.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const cbtRoutes = new Hono<AppEnv>();

cbtRoutes.use('*', loadSession, tenantDb);
cbtRoutes.use('*', requireFeature('cbt'));

const author = requireRole(...TEACHING_ROLES);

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

function questionError(
  type: string,
  optionList: { isCorrect?: boolean }[],
): string | null {
  if (type === 'short_answer') return null;
  if (optionList.length < 2) return 'Objective questions need at least 2 options';
  const correct = optionList.filter((option) => option.isCorrect).length;
  if (correct === 0) return 'Mark at least one correct option';
  if (type !== 'mcq_multi' && correct > 1) {
    return 'Only multiple choice multi allows several correct options';
  }
  return null;
}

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
  const optionList = input.options ?? [];

  const error = questionError(input.type, optionList);
  if (error) return c.json({ error }, 400);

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

  if (input.type !== 'short_answer' && optionList.length > 0) {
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
  classLevelIds: z.array(z.string().uuid()).min(1),
  questionIds: z.array(z.string().uuid()).default([]),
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

  // An exam is for a whole class level, so every arm of that class writes it.
  const classRows = await tx
    .select({ id: classes.id })
    .from(classes)
    .where(inArray(classes.classLevelId, input.classLevelIds));
  if (classRows.length === 0) {
    return c.json({ error: 'No classes exist for the selected class levels' }, 400);
  }

  if (isTeacherScoped(c.get('roles') ?? c.get('session')!.user.role)) {
    const myClasses = await teacherClassIds(tx, c.get('session')!.user.id);
    const myLevels = new Set(
      myClasses.length === 0
        ? []
        : (
            await tx
              .select({ classLevelId: classes.classLevelId })
              .from(classes)
              .where(inArray(classes.id, myClasses))
          ).map((row) => row.classLevelId),
    );
    if (input.classLevelIds.some((levelId) => !myLevels.has(levelId))) {
      return c.json({ error: 'You can only set exams for your own classes' }, 403);
    }
  }

  const exam = await tx.transaction(async (nested) => {
    const [created] = await nested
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

    await nested
      .insert(examClasses)
      .values(classRows.map((row) => ({ schoolId, examId: created.id, classId: row.id })));
    if (input.questionIds.length > 0) {
      await nested.insert(examQuestions).values(
        input.questionIds.map((questionId, index) => ({
          schoolId,
          examId: created.id,
          questionId,
          orderIndex: index,
        })),
      );
    }

    return created;
  });

  return c.json(exam, 201);
});

const QUESTION_TEMPLATE = `question,type,marks,optionA,optionB,optionC,optionD,optionE,correct
What is 2 + 2?,mcq_single,1,3,4,5,2,,B
Which of these are prime numbers?,mcq_multi,2,2,3,4,5,,"A,B"
The sun is a star.,true_false,1,,,,,,true
Define osmosis.,short_answer,3,,,,,,
`;

cbtRoutes.get('/questions/import/template', author, (c) => {
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="questions-template.csv"');
  return c.body(QUESTION_TEMPLATE);
});

const QUESTION_TYPES = ['mcq_single', 'mcq_multi', 'true_false', 'short_answer'] as const;

type ParsedQuestion = {
  text: string;
  type: (typeof QUESTION_TYPES)[number];
  marks: number;
  options: { label: string; text: string; isCorrect: boolean }[];
};

type CsvResult =
  | { ok: true; rows: ParsedQuestion[] }
  | { ok: false; error?: string; errors?: { row: number; message: string }[] };

function parseQuestionCsv(csv: string): CsvResult {
  let records: Record<string, string>[];
  try {
    records = parse(csv, { columns: true, skip_empty_lines: true, trim: true }) as Record<
      string,
      string
    >[];
  } catch {
    return { ok: false, error: 'Could not parse CSV' };
  }
  if (records.length === 0) return { ok: false, error: 'CSV has no data rows' };
  if (records.length > 500) return { ok: false, error: 'Import at most 500 questions' };

  const errors: { row: number; message: string }[] = [];
  const rows: ParsedQuestion[] = [];

  records.forEach((record, index) => {
    const row = index + 2;
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(record)) {
      data[key.toLowerCase().trim()] = typeof value === 'string' ? value.trim() : '';
    }

    const text = data.question ?? '';
    if (!text) {
      errors.push({ row, message: 'question is required' });
      return;
    }

    const type = (data.type || 'mcq_single').toLowerCase();
    if (!QUESTION_TYPES.includes(type as (typeof QUESTION_TYPES)[number])) {
      errors.push({ row, message: `unknown type "${data.type}"` });
      return;
    }
    const questionType = type as (typeof QUESTION_TYPES)[number];

    const marks = data.marks ? Number(data.marks) : 1;
    if (!Number.isInteger(marks) || marks < 1 || marks > 100) {
      errors.push({ row, message: 'marks must be a whole number from 1 to 100' });
      return;
    }

    let optionList = ['a', 'b', 'c', 'd', 'e']
      .map((key, position) => ({
        label: String.fromCharCode(65 + position),
        text: data[`option${key}`] ?? '',
      }))
      .filter((option) => option.text !== '');

    let correctLetters: string[] = [];

    if (questionType === 'short_answer') {
      // Marked by hand later; no options or correct answer needed.
    } else if (questionType === 'true_false') {
      if (optionList.length === 0) {
        optionList = [
          { label: 'A', text: 'True' },
          { label: 'B', text: 'False' },
        ];
      }
      if (optionList.length < 2) {
        errors.push({ row, message: 'true/false needs two options' });
        return;
      }
      const answer = (data.correct || '').toLowerCase();
      if (['true', 'yes', '1', 'a'].includes(answer)) correctLetters = ['A'];
      else if (['false', 'no', '0', 'b'].includes(answer)) correctLetters = ['B'];
      else {
        errors.push({ row, message: 'correct must be true or false' });
        return;
      }
    } else {
      if (optionList.length < 2) {
        errors.push({ row, message: 'at least 2 options are required' });
        return;
      }
      correctLetters = (data.correct || '')
        .toUpperCase()
        .split(/[,;|]/)
        .map((value) => value.trim())
        .filter(Boolean);
      if (correctLetters.length === 0) {
        errors.push({ row, message: 'correct answer is required, for example B or A,C' });
        return;
      }
      const labels = new Set(optionList.map((option) => option.label));
      const bad = correctLetters.find((label) => !labels.has(label));
      if (bad) {
        errors.push({ row, message: `correct option ${bad} has no option text` });
        return;
      }
      if (questionType === 'mcq_single' && correctLetters.length > 1) {
        errors.push({ row, message: 'mcq_single allows only one correct option' });
        return;
      }
    }

    rows.push({
      text,
      type: questionType,
      marks,
      options:
        questionType === 'short_answer'
          ? []
          : optionList.map((option) => ({
              ...option,
              isCorrect: correctLetters.includes(option.label),
            })),
    });
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, rows };
}

cbtRoutes.post('/exams/:id/questions/import', author, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { csv?: string } | null;
  if (!body?.csv?.trim()) {
    return c.json({ error: 'CSV content is required' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;

  const [exam] = await tx
    .select()
    .from(exams)
    .where(eq(exams.id, c.req.param('id')))
    .limit(1);
  if (!exam) return c.json({ error: 'Exam not found' }, 404);

  const parsedCsv = parseQuestionCsv(body.csv);
  if (!parsedCsv.ok) {
    return parsedCsv.error
      ? c.json({ error: parsedCsv.error }, 400)
      : c.json({ imported: 0, errors: parsedCsv.errors }, 422);
  }
  const valid = parsedCsv.rows;

  const bank = await tx.transaction(async (nested) => {
    let [bankRow] = await nested
      .select()
      .from(questionBanks)
      .where(
        and(
          eq(questionBanks.subjectId, exam.subjectId),
          eq(questionBanks.name, 'Imported questions'),
        ),
      )
      .limit(1);

    if (!bankRow) {
      [bankRow] = await nested
        .insert(questionBanks)
        .values({
          schoolId,
          subjectId: exam.subjectId,
          name: 'Imported questions',
          createdBy: session.user.id,
        })
        .returning();
    }

    const existing = await nested
      .select({ id: examQuestions.id })
      .from(examQuestions)
      .where(eq(examQuestions.examId, exam.id));
    let order = existing.length;

    for (const entry of valid) {
      const [question] = await nested
        .insert(questions)
        .values({
          schoolId,
          bankId: bankRow.id,
          type: entry.type,
          text: entry.text,
          marks: entry.marks,
          createdBy: session.user.id,
        })
        .returning();

      if (entry.options.length > 0) {
        await nested.insert(options).values(
          entry.options.map((option, index) => ({
            schoolId,
            questionId: question.id,
            label: option.label,
            text: option.text,
            isCorrect: option.isCorrect,
            orderIndex: index,
          })),
        );
      }

      await nested.insert(examQuestions).values({
        schoolId,
        examId: exam.id,
        questionId: question.id,
        orderIndex: order,
      });
      order += 1;
    }

    return bankRow;
  });

  return c.json({ imported: valid.length, bankId: bank.id }, 201);
});

const examQuestionInput = z.object({
  type: z.enum(['mcq_single', 'mcq_multi', 'true_false', 'short_answer']),
  text: z.string().min(1).max(2000),
  marks: z.number().int().positive().max(100).optional(),
  options: z.array(optionInput).max(10).optional(),
});

cbtRoutes.post('/exams/:id/questions', author, async (c) => {
  const parsed = examQuestionInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const input = parsed.data;
  const optionList = input.options ?? [];
  const error = questionError(input.type, optionList);
  if (error) return c.json({ error }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;

  const [exam] = await tx
    .select()
    .from(exams)
    .where(eq(exams.id, c.req.param('id')))
    .limit(1);
  if (!exam) return c.json({ error: 'Exam not found' }, 404);

  const question = await tx.transaction(async (nested) => {
    let [bank] = await nested
      .select()
      .from(questionBanks)
      .where(
        and(
          eq(questionBanks.subjectId, exam.subjectId),
          eq(questionBanks.name, 'Imported questions'),
        ),
      )
      .limit(1);
    if (!bank) {
      [bank] = await nested
        .insert(questionBanks)
        .values({
          schoolId,
          subjectId: exam.subjectId,
          name: 'Imported questions',
          createdBy: session.user.id,
        })
        .returning();
    }

    const [created] = await nested
      .insert(questions)
      .values({
        schoolId,
        bankId: bank.id,
        type: input.type,
        text: input.text,
        marks: input.marks ?? 1,
        createdBy: session.user.id,
      })
      .returning();

    if (input.type !== 'short_answer' && optionList.length > 0) {
      await nested.insert(options).values(
        optionList.map((option, index) => ({
          schoolId,
          questionId: created.id,
          label: option.label,
          text: option.text,
          isCorrect: option.isCorrect ?? false,
          orderIndex: index,
        })),
      );
    }

    const existing = await nested
      .select({ id: examQuestions.id })
      .from(examQuestions)
      .where(eq(examQuestions.examId, exam.id));
    await nested.insert(examQuestions).values({
      schoolId,
      examId: exam.id,
      questionId: created.id,
      orderIndex: existing.length,
    });

    return created;
  });

  return c.json(question, 201);
});

cbtRoutes.post('/banks/:id/questions/import', author, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { csv?: string } | null;
  if (!body?.csv?.trim()) {
    return c.json({ error: 'CSV content is required' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;

  const [bank] = await tx
    .select()
    .from(questionBanks)
    .where(eq(questionBanks.id, c.req.param('id')))
    .limit(1);
  if (!bank) return c.json({ error: 'Question bank not found' }, 404);

  const parsedCsv = parseQuestionCsv(body.csv);
  if (!parsedCsv.ok) {
    return parsedCsv.error
      ? c.json({ error: parsedCsv.error }, 400)
      : c.json({ imported: 0, errors: parsedCsv.errors }, 422);
  }

  await tx.transaction(async (nested) => {
    for (const entry of parsedCsv.rows) {
      const [question] = await nested
        .insert(questions)
        .values({
          schoolId,
          bankId: bank.id,
          type: entry.type,
          text: entry.text,
          marks: entry.marks,
          createdBy: session.user.id,
        })
        .returning();

      if (entry.options.length > 0) {
        await nested.insert(options).values(
          entry.options.map((option, index) => ({
            schoolId,
            questionId: question.id,
            label: option.label,
            text: option.text,
            isCorrect: option.isCorrect,
            orderIndex: index,
          })),
        );
      }
    }
  });

  return c.json({ imported: parsedCsv.rows.length }, 201);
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
      resultsReleased: exams.resultsReleased,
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
    .object({
      status: z.enum(['draft', 'scheduled', 'live', 'closed']).optional(),
      resultsReleased: z.boolean().optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.status === undefined && parsed.data.resultsReleased === undefined) {
    return c.json({ error: 'Nothing to update' }, 400);
  }

  const [row] = await c
    .get('db')
    .update(exams)
    .set({
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.resultsReleased !== undefined
        ? { resultsReleased: parsed.data.resultsReleased }
        : {}),
    })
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
  const now = new Date();
  if (exam.startAt && exam.startAt > now) {
    return c.json({ error: 'This exam has not started' }, 400);
  }
  if (exam.endAt && exam.endAt < now) {
    return c.json({ error: 'This exam has ended' }, 400);
  }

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
  const released = exam?.resultsReleased ?? false;

  return c.json({
    attempt: {
      id: attempt.id,
      examId: attempt.examId,
      status: attempt.status,
      expiresAt: attempt.expiresAt,
      score: released ? attempt.score : null,
      maxScore: released ? attempt.maxScore : null,
    },
    resultsReleased: released,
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
  if (new Date(attempt.expiresAt).getTime() < Date.now()) {
    return c.json({ error: 'This attempt has expired' }, 400);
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

    if (
      type &&
      (type.isExam || (type.classId === student.classId && type.termId === exam.termId))
    ) {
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

  if (!exam.resultsReleased) {
    return c.json({ submitted: true, released: false, expired });
  }

  return c.json({
    released: true,
    score: updated.score,
    maxScore: updated.maxScore,
    correct,
    total: questionRows.length,
    expired,
  });
});

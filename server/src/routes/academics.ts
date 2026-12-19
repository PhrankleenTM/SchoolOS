import { and, asc, desc, eq, gt, isNull, lt } from 'drizzle-orm';
import { parse } from 'csv-parse/sync';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  academicSessions,
  auditLogs,
  classes,
  classLevels,
  classSubjects,
  students,
  subjects,
  terms,
  timetableSlots,
  users,
} from '../db/schema/index.js';
import { ensureTermInvoice } from '../lib/billing.js';
import { naturalCompare } from '../lib/sort.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { ADMIN_ROLES, isTeacherScoped } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';
import type { TenantDb } from '../lib/tenant.js';

export const academicsRoutes = new Hono<AppEnv>();

academicsRoutes.use('*', loadSession, tenantDb);

const admin = requireRole(...ADMIN_ROLES, 'dean_of_studies');

const sessionInput = z.object({ name: z.string().min(4).max(40) });
const termInput = z.object({
  sessionId: z.string().uuid(),
  name: z.enum(['first', 'second', 'third']),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});
const levelInput = z.object({ name: z.string().min(1).max(40) });
const classInput = z.object({
  classLevelId: z.string().uuid(),
  name: z.string().min(1).max(10),
  capacity: z.number().int().positive().optional(),
});
const subjectInput = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(20),
  category: z.string().max(60).optional(),
});

const subjectImportRow = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(20),
  category: z.string().max(60).optional(),
});

const SUBJECT_TEMPLATE = `name,code,category
Mathematics,MTH,Science
English Language,ENG,Languages
`;

const conflictMessage = 'A record with that name or code already exists';

academicsRoutes.get('/sessions', async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(academicSessions)
    .orderBy(desc(academicSessions.createdAt));
  return c.json(rows);
});

academicsRoutes.post('/sessions', admin, async (c) => {
  const parsed = sessionInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(academicSessions)
      .values({ schoolId: c.get('schoolId')!, name: parsed.data.name })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: conflictMessage }, 409);
  }
});

academicsRoutes.patch('/sessions/:id', admin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { isCurrent?: boolean } | null;
  const db = c.get('db');
  const schoolId = c.get('schoolId')!;

  if (body?.isCurrent) {
    await db
      .update(academicSessions)
      .set({ isCurrent: false })
      .where(eq(academicSessions.schoolId, schoolId));
  }
  const [row] = await db
    .update(academicSessions)
    .set({ isCurrent: body?.isCurrent ?? false })
    .where(
      and(eq(academicSessions.id, c.req.param('id')), eq(academicSessions.schoolId, schoolId)),
    )
    .returning();

  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

academicsRoutes.delete('/sessions/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(academicSessions)
    .where(eq(academicSessions.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

academicsRoutes.get('/terms', async (c) => {
  const rows = await c.get('db').select().from(terms).orderBy(asc(terms.createdAt));
  return c.json(rows);
});

academicsRoutes.post('/terms', admin, async (c) => {
  const parsed = termInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(terms)
      .values({
        schoolId: c.get('schoolId')!,
        sessionId: parsed.data.sessionId,
        name: parsed.data.name,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
      })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: conflictMessage }, 409);
  }
});

academicsRoutes.patch('/terms/:id', admin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { isCurrent?: boolean } | null;
  const db = c.get('db');
  const schoolId = c.get('schoolId')!;

  if (body?.isCurrent) {
    await db.update(terms).set({ isCurrent: false }).where(eq(terms.schoolId, schoolId));
  }
  const [row] = await db
    .update(terms)
    .set({ isCurrent: body?.isCurrent ?? false })
    .where(and(eq(terms.id, c.req.param('id')), eq(terms.schoolId, schoolId)))
    .returning();

  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

academicsRoutes.delete('/terms/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(terms)
    .where(eq(terms.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

academicsRoutes.get('/class-levels', async (c) => {
  const rows = await c.get('db').select().from(classLevels);
  return c.json([...rows].sort((a, b) => naturalCompare(a.name, b.name)));
});

academicsRoutes.post('/class-levels', admin, async (c) => {
  const parsed = levelInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(classLevels)
      .values({ schoolId: c.get('schoolId')!, name: parsed.data.name })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: conflictMessage }, 409);
  }
});

academicsRoutes.delete('/class-levels/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(classLevels)
    .where(eq(classLevels.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

academicsRoutes.get('/classes', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: classes.id,
      name: classes.name,
      capacity: classes.capacity,
      classLevelId: classes.classLevelId,
      levelName: classLevels.name,
      classTeacherId: classes.classTeacherId,
      classTeacherName: users.name,
    })
    .from(classes)
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .leftJoin(users, eq(classes.classTeacherId, users.id));
  rows.sort(
    (a, b) => naturalCompare(a.levelName, b.levelName) || naturalCompare(a.name, b.name),
  );

  const session = c.get('session');
  if (session && isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const classIds = await teacherClassIds(c.get('db'), session.user.id);
    return c.json(rows.filter((row) => classIds.includes(row.id)));
  }

  return c.json(rows);
});

academicsRoutes.post('/classes', admin, async (c) => {
  const parsed = classInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(classes)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: conflictMessage }, 409);
  }
});

academicsRoutes.delete('/classes/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(classes)
    .where(eq(classes.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

academicsRoutes.patch(
  '/classes/:id',
  requireRole('principal', 'school_admin', 'super_admin'),
  async (c) => {
  const parsed = z
    .object({
      classTeacherId: z.string().uuid().nullable().optional(),
      capacity: z.number().int().positive().nullable().optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (Object.keys(parsed.data).length === 0) {
    return c.json({ error: 'Nothing to update' }, 400);
  }

  const [row] = await c
    .get('db')
    .update(classes)
    .set(parsed.data)
    .where(eq(classes.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

academicsRoutes.get('/subjects/import/template', admin, (c) => {
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="subjects-template.csv"');
  return c.body(SUBJECT_TEMPLATE);
});

academicsRoutes.post('/subjects/import', admin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { csv?: string } | null;
  if (!body?.csv?.trim()) {
    return c.json({ error: 'CSV content is required' }, 400);
  }

  let records: Record<string, string>[];
  try {
    records = parse(body.csv, { columns: true, skip_empty_lines: true, trim: true }) as Record<
      string,
      string
    >[];
  } catch {
    return c.json({ error: 'Could not parse CSV' }, 400);
  }
  if (records.length === 0) return c.json({ error: 'CSV has no data rows' }, 400);
  if (records.length > 500) return c.json({ error: 'Import at most 500 subjects' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const errors: { row: number; message: string }[] = [];
  const valid: { row: number; name: string; code: string; category?: string }[] = [];
  const seen = new Set<string>();

  records.forEach((record, index) => {
    const row = index + 2;
    const normalized = Object.fromEntries(
      Object.entries(record).map(([key, value]) => [
        key.toLowerCase().trim(),
        value === '' ? undefined : value,
      ]),
    );
    const parsed = subjectImportRow.safeParse(normalized);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ row, message: `${issue.path.join('.') || 'row'}: ${issue.message}` });
      }
      return;
    }

    const code = parsed.data.code.toUpperCase();
    if (seen.has(code)) {
      errors.push({ row, message: `Duplicate code ${code} in the CSV` });
      return;
    }
    seen.add(code);
    valid.push({ row, ...parsed.data, code });
  });

  if (valid.length > 0) {
    const existing = await tx.select({ code: subjects.code }).from(subjects);
    const taken = new Set(existing.map((entry) => entry.code.toUpperCase()));
    for (const entry of valid) {
      if (taken.has(entry.code)) {
        errors.push({ row: entry.row, message: `Subject code ${entry.code} already exists` });
      }
    }
  }

  if (errors.length > 0) {
    return c.json({ imported: 0, errors }, 422);
  }

  const imported = await tx
    .insert(subjects)
    .values(
      valid.map((entry) => ({
        schoolId,
        name: entry.name,
        code: entry.code,
        category: entry.category,
      })),
    )
    .returning({ id: subjects.id, name: subjects.name, code: subjects.code });

  return c.json({ imported: imported.length, subjects: imported }, 201);
});

academicsRoutes.get('/class-subjects', async (c) => {
  const classId = c.req.query('classId');
  const rows = await c
    .get('db')
    .select({
      id: classSubjects.id,
      classId: classSubjects.classId,
      subjectId: classSubjects.subjectId,
      subjectName: subjects.name,
      subjectCode: subjects.code,
    })
    .from(classSubjects)
    .innerJoin(subjects, eq(classSubjects.subjectId, subjects.id))
    .where(classId ? eq(classSubjects.classId, classId) : undefined)
    .orderBy(asc(subjects.name));
  return c.json(rows);
});

academicsRoutes.put('/class-subjects', admin, async (c) => {
  const parsed = z
    .object({ classId: z.string().uuid(), subjectIds: z.array(z.string().uuid()).max(100) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const { classId, subjectIds } = parsed.data;
  const unique = [...new Set(subjectIds)];

  await tx.transaction(async (nested) => {
    await nested.delete(classSubjects).where(eq(classSubjects.classId, classId));
    if (unique.length > 0) {
      await nested
        .insert(classSubjects)
        .values(unique.map((subjectId) => ({ schoolId, classId, subjectId })));
    }
  });

  return c.json({ saved: unique.length });
});

academicsRoutes.get('/subjects', async (c) => {  const rows = await c.get('db').select().from(subjects).orderBy(asc(subjects.name));
  return c.json(rows);
});

academicsRoutes.post('/subjects', admin, async (c) => {
  const parsed = subjectInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(subjects)
      .values({
        schoolId: c.get('schoolId')!,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        category: parsed.data.category,
      })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: conflictMessage }, 409);
  }
});

academicsRoutes.delete('/subjects/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(subjects)
    .where(eq(subjects.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

type PromotionOutcome = 'promote' | 'repeat' | 'graduate';

type PromotionRow = {
  studentId: string;
  name: string;
  regNumber: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
  targetClassId: string | null;
  targetClassName: string | null;
  outcome: PromotionOutcome;
};

async function buildPromotionPlan(tx: TenantDb) {
  const levels = [...(await tx.select().from(classLevels))].sort((a, b) =>
    naturalCompare(a.name, b.name),
  );

  const classRows = await tx
    .select({
      id: classes.id,
      name: classes.name,
      classLevelId: classes.classLevelId,
      levelName: classLevels.name,
      orderIndex: classLevels.orderIndex,
    })
    .from(classes)
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id));
  classRows.sort(
    (a, b) => naturalCompare(a.levelName, b.levelName) || naturalCompare(a.name, b.name),
  );

  const roster = await tx
    .select({
      studentId: students.id,
      name: users.name,
      regNumber: users.regNumber,
      classId: students.classId,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(isNull(students.deletedAt), eq(students.status, 'active')))
    .orderBy(asc(users.name));

  const rows: PromotionRow[] = roster.map((student) => {
    const currentClass = classRows.find((row) => row.id === student.classId) ?? null;
    const levelIndex = currentClass
      ? levels.findIndex((level) => level.id === currentClass.classLevelId)
      : -1;

    let outcome: PromotionOutcome = 'repeat';
    let targetClass = null as (typeof classRows)[number] | null;

    if (currentClass && levelIndex >= 0) {
      const nextLevel = levels[levelIndex + 1];
      if (!nextLevel) {
        outcome = 'graduate';
      } else {
        outcome = 'promote';
        targetClass =
          classRows.find(
            (row) => row.classLevelId === nextLevel.id && row.name === currentClass.name,
          ) ??
          classRows.find((row) => row.classLevelId === nextLevel.id) ??
          null;
      }
    }

    return {
      studentId: student.studentId,
      name: student.name,
      regNumber: student.regNumber,
      classId: student.classId,
      className: currentClass?.name ?? null,
      levelName: currentClass?.levelName ?? null,
      targetClassId: targetClass?.id ?? null,
      targetClassName: targetClass
        ? `${targetClass.levelName} ${targetClass.name}`
        : null,
      outcome,
    };
  });

  return { levels, classes: classRows, students: rows };
}

academicsRoutes.get('/promotion/preview', async (c) => {
  const plan = await buildPromotionPlan(c.get('db'));
  const summary = {
    promote: plan.students.filter((row) => row.outcome === 'promote').length,
    repeat: plan.students.filter((row) => row.outcome === 'repeat').length,
    graduate: plan.students.filter((row) => row.outcome === 'graduate').length,
  };
  return c.json({ ...plan, summary });
});

const promotionInput = z.object({
  decisions: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        outcome: z.enum(['promote', 'repeat', 'graduate', 'withdraw']),
        targetClassId: z.string().uuid().nullable().optional(),
      }),
    )
    .max(5000)
    .default([]),
  setCurrentTermId: z.string().uuid().optional(),
  createInvoices: z.boolean().optional(),
});

academicsRoutes.post('/promotion', admin, async (c) => {
  const parsed = promotionInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;
  const plan = await buildPromotionPlan(tx);
  const decisions = new Map(parsed.data.decisions.map((row) => [row.studentId, row]));

  const existingClassIds = new Set(
    (await tx.select({ id: classes.id }).from(classes)).map((row) => row.id),
  );

  const errors: string[] = [];
  const actions: {
    studentId: string;
    name: string;
    outcome: 'promote' | 'repeat' | 'graduate' | 'withdraw';
    targetClassId: string | null;
  }[] = [];

  for (const row of plan.students) {
    const decision = decisions.get(row.studentId);
    const outcome = decision?.outcome ?? row.outcome;
    const targetClassId = decision?.targetClassId ?? row.targetClassId;

    if (outcome === 'promote') {
      if (!targetClassId) errors.push(`${row.name}: choose a target class`);
      else if (!existingClassIds.has(targetClassId)) {
        errors.push(`${row.name}: target class not found`);
      }
    }

    actions.push({
      studentId: row.studentId,
      name: row.name,
      outcome,
      targetClassId: outcome === 'promote' ? (targetClassId ?? null) : null,
    });
  }

  const termRow = parsed.data.setCurrentTermId
    ? (
        await tx
          .select()
          .from(terms)
          .where(
            and(
              eq(terms.id, parsed.data.setCurrentTermId),
              eq(terms.schoolId, schoolId),
            ),
          )
          .limit(1)
      )[0]
    : undefined;
  if (parsed.data.setCurrentTermId && !termRow) {
    return c.json({ error: 'Term not found' }, 404);
  }
  if (errors.length > 0) {
    return c.json({ error: 'Some students need attention', details: errors }, 422);
  }

  const counts = { promote: 0, repeat: 0, graduate: 0, withdraw: 0 };
  let invoicesCreated = 0;

  for (const action of actions) {
    if (action.outcome === 'promote') {
      await tx
        .update(students)
        .set({ classId: action.targetClassId })
        .where(eq(students.id, action.studentId));
    } else if (action.outcome === 'graduate' || action.outcome === 'withdraw') {
      const status = action.outcome === 'graduate' ? 'graduated' : 'withdrawn';
      const [updated] = await tx
        .update(students)
        .set({ status })
        .where(eq(students.id, action.studentId))
        .returning({ userId: students.userId });
      if (updated) {
        await tx.update(users).set({ status }).where(eq(users.id, updated.userId));
      }
    }
    counts[action.outcome] += 1;

    if (parsed.data.createInvoices && termRow && action.outcome !== 'withdraw') {
      const [student] = await tx
        .select({ classId: students.classId })
        .from(students)
        .where(eq(students.id, action.studentId))
        .limit(1);
      const invoice = await ensureTermInvoice(tx, {
        schoolId,
        studentId: action.studentId,
        classId: student?.classId,
        termId: termRow.id,
      });
      if (invoice?.created) invoicesCreated += 1;
    }
  }

  if (termRow) {
    await tx
      .update(terms)
      .set({ isCurrent: false })
      .where(eq(terms.schoolId, schoolId));
    await tx.update(terms).set({ isCurrent: true }).where(eq(terms.id, termRow.id));
    await tx
      .update(academicSessions)
      .set({ isCurrent: false })
      .where(eq(academicSessions.schoolId, schoolId));
    await tx
      .update(academicSessions)
      .set({ isCurrent: true })
      .where(eq(academicSessions.id, termRow.sessionId));
  }

  await tx.insert(auditLogs).values({
    schoolId,
    userId: session.user.id,
    action: 'promotion.run',
    entity: 'students',
    metadata: {
      counts,
      invoicesCreated,
      setCurrentTermId: termRow?.id ?? null,
    },
  });

  return c.json({
    ...counts,
    invoicesCreated,
    currentTermId: termRow?.id ?? null,
  });
});

const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const timetableInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  teacherId: z.string().uuid().optional(),
  termId: z.string().uuid(),
  dayOfWeek: z.enum(DAYS),
  startTime: z.string().regex(timePattern),
  endTime: z.string().regex(timePattern),
});

academicsRoutes.get('/timetable', async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  const teacherId = c.req.query('teacherId');

  const filters = [];
  if (classId) filters.push(eq(timetableSlots.classId, classId));
  if (termId) filters.push(eq(timetableSlots.termId, termId));
  if (teacherId) filters.push(eq(timetableSlots.teacherId, teacherId));

  const rows = await c
    .get('db')
    .select({
      id: timetableSlots.id,
      classId: timetableSlots.classId,
      className: classes.name,
      levelName: classLevels.name,
      subjectId: timetableSlots.subjectId,
      subjectName: subjects.name,
      teacherId: timetableSlots.teacherId,
      teacherName: users.name,
      termId: timetableSlots.termId,
      dayOfWeek: timetableSlots.dayOfWeek,
      startTime: timetableSlots.startTime,
      endTime: timetableSlots.endTime,
    })
    .from(timetableSlots)
    .innerJoin(classes, eq(timetableSlots.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(timetableSlots.subjectId, subjects.id))
    .leftJoin(users, eq(timetableSlots.teacherId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(asc(timetableSlots.startTime), asc(timetableSlots.dayOfWeek));

  return c.json(rows);
});

academicsRoutes.post('/timetable', admin, async (c) => {
  const parsed = timetableInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const input = parsed.data;
  if (input.startTime >= input.endTime) {
    return c.json({ error: 'End time must be after start time' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const [klass] = await tx
    .select({ id: classes.id })
    .from(classes)
    .where(eq(classes.id, input.classId))
    .limit(1);
  if (!klass) return c.json({ error: 'Class not found' }, 404);

  const overlap = and(
    eq(timetableSlots.termId, input.termId),
    eq(timetableSlots.dayOfWeek, input.dayOfWeek),
    lt(timetableSlots.startTime, input.endTime),
    gt(timetableSlots.endTime, input.startTime),
  );

  const [classClash] = await tx
    .select({ id: timetableSlots.id })
    .from(timetableSlots)
    .where(and(overlap, eq(timetableSlots.classId, input.classId)))
    .limit(1);
  if (classClash) {
    return c.json({ error: 'This class already has a period at that time' }, 409);
  }

  if (input.teacherId) {
    const [teacherClash] = await tx
      .select({ id: timetableSlots.id })
      .from(timetableSlots)
      .where(and(overlap, eq(timetableSlots.teacherId, input.teacherId)))
      .limit(1);
    if (teacherClash) {
      return c.json({ error: 'This teacher already has a period at that time' }, 409);
    }
  }

  const [row] = await tx
    .insert(timetableSlots)
    .values({ schoolId, ...input })
    .returning();
  return c.json(row, 201);
});

academicsRoutes.delete('/timetable/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(timetableSlots)
    .where(eq(timetableSlots.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

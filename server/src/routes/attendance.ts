import { and, asc, count, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  attendanceRecords,
  classes,
  classLevels,
  schools,
  students,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
import { schoolDate } from '../lib/date.js';
import { isTeacherScoped, type RoleInput } from '../lib/roles.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import type { AppEnv } from '../types.js';
import type { TenantDb } from '../lib/tenant.js';

export const attendanceRoutes = new Hono<AppEnv>();

attendanceRoutes.use('*', loadSession, tenantDb);

async function teacherCanAccessClass(
  tx: TenantDb,
  roles: RoleInput,
  userId: string,
  classId: string,
): Promise<boolean> {
  if (!isTeacherScoped(roles)) return true;
  const classIds = await teacherClassIds(tx, userId);
  return classIds.includes(classId);
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const saveInput = z.object({
  classId: z.string().uuid(),
  date: z.string().regex(datePattern),
  period: z.string().max(20).optional(),
  records: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(['present', 'absent', 'late', 'excused', 'none']),
        note: z.string().max(300).optional(),
      }),
    )
    .min(1)
    .max(300),
});

function today(): string {
  return schoolDate();
}

attendanceRoutes.get('/roster', async (c) => {
  const classId = c.req.query('classId');
  const date = c.req.query('date') ?? today();
  const period = c.req.query('period') ?? '';

  if (!classId || !datePattern.test(date)) {
    return c.json({ error: 'classId and a valid date are required' }, 400);
  }

  const session = c.get('session')!;
  if (
    !(await teacherCanAccessClass(
      c.get('db'),
      c.get('roles') ?? session.user.role,
      session.user.id,
      classId,
    ))
  ) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const rows = await c
    .get('db')
    .select({
      studentId: students.id,
      name: users.name,
      regNumber: users.regNumber,
      status: attendanceRecords.status,
      note: attendanceRecords.note,
      recordId: attendanceRecords.id,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(
      attendanceRecords,
      and(
        eq(attendanceRecords.studentId, students.id),
        eq(attendanceRecords.date, date),
        eq(attendanceRecords.period, period),
      ),
    )
    .where(and(eq(students.classId, classId), isNull(students.deletedAt)))
    .orderBy(asc(users.name));

  return c.json({ date, period, rows });
});

attendanceRoutes.post('/', async (c) => {
  const parsed = saveInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  const tx = c.get('db');
  const session = c.get('session')!;
  const schoolId = c.get('schoolId')!;
  const { classId, date, records } = parsed.data;
  const period = parsed.data.period ?? '';

  if (
    !(await teacherCanAccessClass(tx, c.get('roles') ?? session.user.role, session.user.id, classId))
  ) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const [homeroom] = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(and(eq(classes.id, classId), eq(classes.classTeacherId, session.user.id)))
      .limit(1);
    if (!homeroom) {
      return c.json(
        { error: 'Only the form teacher can mark attendance for this class' },
        403,
      );
    }
  }

  if (date > today()) {
    return c.json({ error: 'Attendance cannot be marked for a future date' }, 400);
  }

  const [school] = await tx
    .select({ settings: schools.settings })
    .from(schools)
    .where(eq(schools.id, schoolId))
    .limit(1);
  const windowDays =
    (school?.settings as { attendanceEditWindowDays?: number } | undefined)
      ?.attendanceEditWindowDays ?? 0;
  if (windowDays > 0) {
    const limit = new Date(`${today()}T00:00:00Z`);
    limit.setUTCDate(limit.getUTCDate() - windowDays);
    if (date < limit.toISOString().slice(0, 10)) {
      return c.json(
        { error: `Attendance can only be edited within ${windowDays} days` },
        400,
      );
    }
  }

  const roster = await tx
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.classId, classId), isNull(students.deletedAt)));
  const rosterIds = new Set(roster.map((row) => row.id));
  const outsider = records.find((record) => !rosterIds.has(record.studentId));
  if (outsider) {
    return c.json({ error: 'One or more students are not in this class' }, 400);
  }

  let saved = 0;
  let cleared = 0;

  for (const record of records) {
    const [existing] = await tx
      .select({ id: attendanceRecords.id })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.studentId, record.studentId),
          eq(attendanceRecords.date, date),
          eq(attendanceRecords.period, period),
        ),
      )
      .limit(1);

    if (record.status === 'none') {
      if (existing) {
        await tx.delete(attendanceRecords).where(eq(attendanceRecords.id, existing.id));
        cleared += 1;
      }
      continue;
    }

    if (existing) {
      await tx
        .update(attendanceRecords)
        .set({ status: record.status, note: record.note, markedBy: session.user.id })
        .where(eq(attendanceRecords.id, existing.id));
    } else {
      await tx.insert(attendanceRecords).values({
        schoolId,
        studentId: record.studentId,
        classId,
        date,
        period,
        status: record.status,
        note: record.note,
        markedBy: session.user.id,
      });
    }
    saved += 1;
  }

  return c.json({ saved, cleared });
});

attendanceRoutes.get('/summary', async (c) => {
  const classId = c.req.query('classId');
  const date = c.req.query('date') ?? today();
  if (!classId || !datePattern.test(date)) {
    return c.json({ error: 'classId and a valid date are required' }, 400);
  }

  const session = c.get('session')!;
  if (
    !(await teacherCanAccessClass(
      c.get('db'),
      c.get('roles') ?? session.user.role,
      session.user.id,
      classId,
    ))
  ) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const rows = await c
    .get('db')
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(and(eq(attendanceRecords.classId, classId), eq(attendanceRecords.date, date)))
    .groupBy(attendanceRecords.status);

  return c.json({ date, counts: Object.fromEntries(rows.map((row) => [row.status, row.value])) });
});

attendanceRoutes.get('/today', async (c) => {
  const rows = await c
    .get('db')
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(eq(attendanceRecords.date, today()))
    .groupBy(attendanceRecords.status);

  const counts = Object.fromEntries(rows.map((row) => [row.status, row.value]));
  const marked = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const present = (counts.present ?? 0) + (counts.late ?? 0);

  return c.json({
    date: today(),
    counts,
    marked,
    rate: marked === 0 ? null : Math.round((present / marked) * 100),
  });
});

attendanceRoutes.get('/export', async (c) => {
  const classId = c.req.query('classId');
  const date = c.req.query('date') ?? today();
  if (!classId || !datePattern.test(date)) {
    return c.json({ error: 'classId and a valid date are required' }, 400);
  }

  const session = c.get('session')!;
  if (
    !(await teacherCanAccessClass(
      c.get('db'),
      c.get('roles') ?? session.user.role,
      session.user.id,
      classId,
    ))
  ) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const rows = await c
    .get('db')
    .select({
      name: users.name,
      regNumber: users.regNumber,
      status: attendanceRecords.status,
      note: attendanceRecords.note,
    })
    .from(attendanceRecords)
    .innerJoin(students, eq(attendanceRecords.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(attendanceRecords.classId, classId), eq(attendanceRecords.date, date)))
    .orderBy(asc(users.name));

  const escape = (value: string | null) => `"${(value ?? '').replace(/"/g, '""')}"`;
  const csv = [
    'name,regNumber,status,note',
    ...rows.map((row) =>
      [escape(row.name), escape(row.regNumber), escape(row.status), escape(row.note)].join(','),
    ),
  ].join('\n');

  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', `attachment; filename="attendance-${date}.csv"`);
  return c.body(csv);
});

attendanceRoutes.get('/absentees', async (c) => {
  const date = c.req.query('date') ?? today();
  if (!datePattern.test(date)) {
    return c.json({ error: 'Invalid date' }, 400);
  }

  const rows = await c
    .get('db')
    .select({
      id: attendanceRecords.id,
      name: users.name,
      regNumber: users.regNumber,
      levelName: classLevels.name,
      className: classes.name,
      status: attendanceRecords.status,
    })
    .from(attendanceRecords)
    .innerJoin(students, eq(attendanceRecords.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(classes, eq(attendanceRecords.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(
      and(eq(attendanceRecords.date, date), eq(attendanceRecords.status, 'absent')),
    )
    .orderBy(asc(users.name));

  return c.json({ date, rows });
});

attendanceRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) {
    return c.json({ error: resolved.error }, 403);
  }
  const studentId = resolved.child.studentId;

  const [term] = await tx
    .select()
    .from(terms)
    .where(eq(terms.isCurrent, true))
    .limit(1);

  const filters = [eq(attendanceRecords.studentId, studentId)];
  if (term?.startDate) filters.push(gte(attendanceRecords.date, term.startDate));
  if (term?.endDate) filters.push(lte(attendanceRecords.date, term.endDate));

  const grouped = await tx
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(and(...filters))
    .groupBy(attendanceRecords.status);

  const recent = await tx
    .select({
      date: attendanceRecords.date,
      status: attendanceRecords.status,
      note: attendanceRecords.note,
    })
    .from(attendanceRecords)
    .where(and(...filters))
    .orderBy(desc(attendanceRecords.date))
    .limit(20);

  const counts = Object.fromEntries(grouped.map((row) => [row.status, row.value]));
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const present = (counts.present ?? 0) + (counts.late ?? 0);

  return c.json({
    child: resolved.child,
    term: term ? { id: term.id, name: term.name } : null,
    counts,
    total,
    rate: total === 0 ? null : Math.round((present / total) * 100),
    recent,
  });
});

attendanceRoutes.get('/student/:id', async (c) => {
  const termId = c.req.query('termId');
  const filters = [eq(attendanceRecords.studentId, c.req.param('id'))];
  if (termId) {
    filters.push(
      sql`${attendanceRecords.date} >= (select start_date from terms where id = ${termId})`,
    );
    filters.push(
      sql`${attendanceRecords.date} <= (select coalesce(end_date, 'infinity'::date) from terms where id = ${termId})`,
    );
  }

  const rows = await c
    .get('db')
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(and(...filters))
    .groupBy(attendanceRecords.status);

  const counts = Object.fromEntries(rows.map((row) => [row.status, row.value]));
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);

  return c.json({ counts, total });
});

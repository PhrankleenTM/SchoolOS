import { and, count, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  attendanceRecords,
  classes,
  classLevels,
  examAttempts,
  exams,
  invoices,
  results,
  staff,
  students,
  terms,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const analyticsRoutes = new Hono<AppEnv>();

analyticsRoutes.use('*', loadSession, tenantDb);

analyticsRoutes.get(
  '/overview',
  requireRole(...ADMIN_ROLES, 'dean_of_studies'),
  async (c) => {
    const tx = c.get('db');
    const termId = c.req.query('termId');
    const [term] = termId
      ? await tx.select().from(terms).where(eq(terms.id, termId)).limit(1)
      : await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);

    const enrollment = await tx
      .select({ levelName: classLevels.name, students: count() })
      .from(students)
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
      .where(isNull(students.deletedAt))
      .groupBy(classLevels.name);

    const [studentTotal] = await tx
      .select({ value: count() })
      .from(students)
      .where(isNull(students.deletedAt));
    const [staffTotal] = await tx.select({ value: count() }).from(staff);

    const attendanceFilters = [];
    if (term?.startDate) attendanceFilters.push(gte(attendanceRecords.date, term.startDate));
    if (term?.endDate) attendanceFilters.push(lte(attendanceRecords.date, term.endDate));
    const attendance = await tx
      .select({ status: attendanceRecords.status, value: count() })
      .from(attendanceRecords)
      .where(attendanceFilters.length > 0 ? and(...attendanceFilters) : undefined)
      .groupBy(attendanceRecords.status);
    const attendanceCounts = Object.fromEntries(
      attendance.map((row) => [row.status, row.value]),
    );
    const attendanceTotal = Object.values(attendanceCounts).reduce(
      (sum, value) => sum + value,
      0,
    );
    const attendancePresent =
      (attendanceCounts.present ?? 0) + (attendanceCounts.late ?? 0);

    const [fees] = await tx
      .select({
        expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
        collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
        outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
      })
      .from(invoices)
      .where(term ? eq(invoices.termId, term.id) : undefined);

    const [resultRow] = await tx
      .select({
        value: count(),
        average: sql<string | null>`avg(${results.average})`,
        published: sql<number>`(count(*) filter (where ${results.status} = 'published'))::int`,
      })
      .from(results)
      .where(term ? eq(results.termId, term.id) : undefined);

    const [examRow] = await tx
      .select({ value: count() })
      .from(exams)
      .where(term ? eq(exams.termId, term.id) : undefined);

    const attempts = await tx
      .select({ status: examAttempts.status, value: count() })
      .from(examAttempts)
      .innerJoin(exams, eq(examAttempts.examId, exams.id))
      .where(term ? eq(exams.termId, term.id) : undefined)
      .groupBy(examAttempts.status);
    const submitted = attempts.find((row) => row.status === 'submitted')?.value ?? 0;

    return c.json({
      term: term ? { id: term.id, name: term.name } : null,
      students: studentTotal.value,
      staff: staffTotal.value,
      enrollment,
      attendance: {
        total: attendanceTotal,
        present: attendancePresent,
        rate:
          attendanceTotal === 0
            ? null
            : Math.round((attendancePresent / attendanceTotal) * 100),
      },
      fees: {
        ...fees,
        collectionRate:
          fees.expected === 0 ? null : Math.round((fees.collected / fees.expected) * 100),
      },
      results: {
        count: resultRow.value,
        average:
          resultRow.average === null ? null : Number(Number(resultRow.average).toFixed(2)),
        published: resultRow.published,
      },
      cbt: { exams: examRow.value, submitted },
    });
  },
);

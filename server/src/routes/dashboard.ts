import { and, asc, count, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  assessmentTypes,
  attendanceRecords,
  auditLogs,
  behaviourIncidents,
  classes,
  classLevels,
  counsellingSessions,
  exams,
  healthVisits,
  invoices,
  payments,
  scores,
  students,
  subjects,
  supportPlans,
  teacherAssignments,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES, FINANCE_ROLES } from '../lib/roles.js';
import { schoolDate } from '../lib/date.js';
import type { AppEnv } from '../types.js';

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.use('*', loadSession, tenantDb);

dashboardRoutes.get('/summary', async (c) => {
  const tx = c.get('db');

  const [studentRow] = await tx
    .select({ value: count() })
    .from(students)
    .where(isNull(students.deletedAt));

  const [term] = await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);

  const attendance = await tx
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(eq(attendanceRecords.date, schoolDate()))
    .groupBy(attendanceRecords.status);

  const attendanceCounts = Object.fromEntries(
    attendance.map((row) => [row.status, row.value]),
  );
  const marked = Object.values(attendanceCounts).reduce((sum, value) => sum + value, 0);
  const present = (attendanceCounts.present ?? 0) + (attendanceCounts.late ?? 0);

  const [feeRow] = await tx
    .select({
      expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
      collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
      outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
    })
    .from(invoices)
    .where(term ? eq(invoices.termId, term.id) : undefined);

  const upcoming = await tx
    .select({ id: exams.id, title: exams.title, status: exams.status, startAt: exams.startAt })
    .from(exams)
    .where(eq(exams.status, 'live'))
    .orderBy(asc(exams.startAt))
    .limit(5);

  const activity = await tx
    .select({ id: auditLogs.id, action: auditLogs.action, createdAt: auditLogs.createdAt })
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(5);

  return c.json({
    students: studentRow.value,
    attendance: {
      rate: marked === 0 ? null : Math.round((present / marked) * 100),
      marked,
    },
    fees: feeRow,
    currentTerm: term ? { id: term.id, name: term.name } : null,
    liveExams: upcoming,
    recentActivity: activity,
  });
});

dashboardRoutes.get('/teacher', requireRole('teacher'), async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const today = schoolDate();

  const [term] = await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);

  const assignments = term
    ? await tx
        .select({
          classId: classes.id,
          className: classes.name,
          levelName: classLevels.name,
          subjectId: subjects.id,
          subjectName: subjects.name,
        })
        .from(teacherAssignments)
        .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
        .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
        .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
        .where(
          and(
            eq(teacherAssignments.teacherId, session.user.id),
            eq(teacherAssignments.termId, term.id),
          ),
        )
        .orderBy(asc(classLevels.name), asc(classes.name), asc(subjects.name))
    : [];

  const classIds = [...new Set(assignments.map((row) => row.classId))];

  const rosterRows =
    classIds.length > 0
      ? await tx
          .select({ classId: students.classId, value: count() })
          .from(students)
          .where(and(inArray(students.classId, classIds), isNull(students.deletedAt)))
          .groupBy(students.classId)
      : [];
  const roster = new Map(rosterRows.map((row) => [row.classId, row.value]));

  const scoreRows = term
    ? await tx
        .select({ classId: scores.classId, subjectId: scores.subjectId, value: count() })
        .from(scores)
        .where(eq(scores.termId, term.id))
        .groupBy(scores.classId, scores.subjectId)
    : [];
  const scoreMap = new Map(
    scoreRows.map((row) => [`${row.classId}:${row.subjectId}`, row.value]),
  );

  const homeroom = await tx
    .select({ classId: classes.id, className: classes.name, levelName: classLevels.name })
    .from(classes)
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(eq(classes.classTeacherId, session.user.id));
  const homeroomIds = homeroom.map((row) => row.classId);

  const homeroomRosterRows =
    homeroomIds.length > 0
      ? await tx
          .select({ classId: students.classId, value: count() })
          .from(students)
          .where(and(inArray(students.classId, homeroomIds), isNull(students.deletedAt)))
          .groupBy(students.classId)
      : [];
  const homeroomRoster = new Map(
    homeroomRosterRows.map((row) => [row.classId, row.value]),
  );

  const attendanceRows =
    homeroomIds.length > 0
      ? await tx
          .select({ classId: attendanceRecords.classId, value: count() })
          .from(attendanceRecords)
          .where(
            and(
              inArray(attendanceRecords.classId, homeroomIds),
              eq(attendanceRecords.date, today),
            ),
          )
          .groupBy(attendanceRecords.classId)
      : [];
  const attendanceMap = new Map(attendanceRows.map((row) => [row.classId, row.value]));

  const [typeRow] = await tx.select({ value: count() }).from(assessmentTypes);

  const liveExams = await tx
    .select({ id: exams.id, title: exams.title, status: exams.status, startAt: exams.startAt })
    .from(exams)
    .where(eq(exams.status, 'live'))
    .orderBy(asc(exams.startAt))
    .limit(5);

  return c.json({
    currentTerm: term ? { id: term.id, name: term.name } : null,
    assignments: assignments.map((row) => ({
      ...row,
      students: roster.get(row.classId) ?? 0,
      scoresEntered: scoreMap.get(`${row.classId}:${row.subjectId}`) ?? 0,
      expectedScores: (roster.get(row.classId) ?? 0) * typeRow.value,
    })),
    attendanceToday: homeroom.map((row) => ({
      classId: row.classId,
      className: row.className,
      levelName: row.levelName,
      marked: attendanceMap.get(row.classId) ?? 0,
      students: homeroomRoster.get(row.classId) ?? 0,
    })),
    liveExams,
  });
});

dashboardRoutes.get('/bursar', requireRole(...FINANCE_ROLES), async (c) => {
  const tx = c.get('db');
  const [term] = await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);
  const termFilter = term ? eq(invoices.termId, term.id) : undefined;

  const [fees] = await tx
    .select({
      expected: sql<number>`coalesce(sum(${invoices.totalKobo}), 0)::int`,
      collected: sql<number>`coalesce(sum(${invoices.paidKobo}), 0)::int`,
      outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
      invoices: count(),
    })
    .from(invoices)
    .where(termFilter);

  const byStatus = await tx
    .select({
      status: invoices.status,
      invoices: count(),
      outstanding: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
    })
    .from(invoices)
    .where(termFilter)
    .groupBy(invoices.status);

  const debtors = await tx
    .select({
      studentId: students.id,
      name: users.name,
      regNumber: users.regNumber,
      balance: sql<number>`coalesce(sum(${invoices.balanceKobo}), 0)::int`,
    })
    .from(invoices)
    .innerJoin(students, eq(invoices.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(termFilter, gt(invoices.balanceKobo, 0)))
    .groupBy(students.id, users.name, users.regNumber)
    .orderBy(desc(sql`coalesce(sum(${invoices.balanceKobo}), 0)`))
    .limit(5);

  const recentPayments = await tx
    .select({
      id: payments.id,
      amountKobo: payments.amountKobo,
      method: payments.method,
      provider: payments.provider,
      status: payments.status,
      paidAt: payments.paidAt,
      createdAt: payments.createdAt,
      studentName: users.name,
    })
    .from(payments)
    .innerJoin(students, eq(payments.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .orderBy(desc(payments.createdAt))
    .limit(5);

  return c.json({
    currentTerm: term ? { id: term.id, name: term.name } : null,
    fees,
    byStatus,
    debtors,
    recentPayments,
  });
});

dashboardRoutes.get(
  '/support',
  requireRole(...ADMIN_ROLES, 'counselor', 'nurse', 'dean_of_studies'),
  async (c) => {
    const tx = c.get('db');

    const [behaviourCount] = await tx.select({ value: count() }).from(behaviourIncidents);
    const [healthCount] = await tx.select({ value: count() }).from(healthVisits);
    const [counsellingCount] = await tx.select({ value: count() }).from(counsellingSessions);
    const [activePlans] = await tx
      .select({ value: count() })
      .from(supportPlans)
      .where(eq(supportPlans.status, 'active'));

    const recentBehaviour = await tx
      .select({
        id: behaviourIncidents.id,
        studentId: behaviourIncidents.studentId,
        studentName: users.name,
        type: behaviourIncidents.type,
        description: behaviourIncidents.description,
        occurredAt: behaviourIncidents.occurredAt,
      })
      .from(behaviourIncidents)
      .innerJoin(students, eq(behaviourIncidents.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .orderBy(desc(behaviourIncidents.occurredAt))
      .limit(5);

    const recentHealth = await tx
      .select({
        id: healthVisits.id,
        studentId: healthVisits.studentId,
        studentName: users.name,
        complaint: healthVisits.complaint,
        visitedAt: healthVisits.visitedAt,
      })
      .from(healthVisits)
      .innerJoin(students, eq(healthVisits.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .orderBy(desc(healthVisits.visitedAt))
      .limit(5);

    const recentPlans = await tx
      .select({
        id: supportPlans.id,
        studentId: supportPlans.studentId,
        studentName: users.name,
        title: supportPlans.title,
        category: supportPlans.category,
        status: supportPlans.status,
      })
      .from(supportPlans)
      .innerJoin(students, eq(supportPlans.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .orderBy(desc(supportPlans.createdAt))
      .limit(5);

    return c.json({
      counts: {
        behaviour: behaviourCount.value,
        health: healthCount.value,
        counselling: counsellingCount.value,
        activePlans: activePlans.value,
      },
      recentBehaviour,
      recentHealth,
      recentPlans,
    });
  },
);

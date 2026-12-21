import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lte, ne, notInArray, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  academicSessions,
  assessmentTypes,
  attendanceRecords,
  classes,
  classLevels,
  classSubjects,
  gradingScaleRanges,
  gradingScales,
  guardians,
  invoices,
  results,
  schools,
  scores,
  studentGuardians,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
import { requireFeature } from '../lib/features.js';
import { ACADEMIC_ROLES, ADMIN_ROLES, hasRole, STAFF_ROLES as ALL_STAFF_ROLES, TEACHING_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

const STAFF_ROLES: string[] = [...ALL_STAFF_ROLES];

export const resultsRoutes = new Hono<AppEnv>();

resultsRoutes.use('*', loadSession, tenantDb);

const scopeInput = z.object({ classId: z.string().uuid(), termId: z.string().uuid() });
const computeInput = scopeInput.extend({ skipIncomplete: z.boolean().optional() });
const publishInput = scopeInput.extend({ includeIncomplete: z.boolean().optional() });
const remarkInput = z.object({
  teacherRemark: z.string().max(500).optional(),
  principalRemark: z.string().max(500).optional(),
});

resultsRoutes.post('/compute', requireRole(...ACADEMIC_ROLES), async (c) => {
  const parsed = computeInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const { classId, termId, skipIncomplete } = parsed.data;

  const roster = await tx
    .select({ id: students.id, name: users.name })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(students.classId, classId), isNull(students.deletedAt)))
    .orderBy(asc(users.name));

  const subjectRows = await tx
    .select({ id: subjects.id, name: subjects.name })
    .from(subjects)
    .innerJoin(classSubjects, eq(classSubjects.subjectId, subjects.id))
    .where(eq(classSubjects.classId, classId))
    .orderBy(asc(subjects.name));

  const types = await tx
    .select()
    .from(assessmentTypes)
    .where(
      or(
        eq(assessmentTypes.isExam, true),
        and(eq(assessmentTypes.classId, classId), eq(assessmentTypes.termId, termId)),
      ),
    )
    .orderBy(asc(assessmentTypes.orderIndex));

  const scoreRows = await tx
    .select({
      studentId: scores.studentId,
      subjectId: scores.subjectId,
      assessmentTypeId: scores.assessmentTypeId,
      value: scores.score,
      source: scores.source,
    })
    .from(scores)
    .where(and(eq(scores.classId, classId), eq(scores.termId, termId)));

  const byComponent = new Map(
    scoreRows.map((row) => [
      `${row.studentId}:${row.subjectId}:${row.assessmentTypeId}`,
      row,
    ]),
  );

  const subjectTotal = (studentId: string, subjectId: string) =>
    types.reduce((sum, type) => {
      const row = byComponent.get(`${studentId}:${subjectId}:${type.id}`);
      return sum + (row ? Number(row.value) : 0);
    }, 0);

  const [scale] = await tx
    .select()
    .from(gradingScales)
    .where(eq(gradingScales.isDefault, true))
    .limit(1);
  const ranges = scale
    ? await tx
        .select()
        .from(gradingScaleRanges)
        .where(eq(gradingScaleRanges.gradingScaleId, scale.id))
        .orderBy(desc(gradingScaleRanges.minScore))
    : [];

  const gradeFor = (total: number) =>
    ranges.find((range) => total >= range.minScore && total <= range.maxScore);

  const totals = new Map<string, number>();
  for (const student of roster) {
    for (const subject of subjectRows) {
      totals.set(`${student.id}:${subject.id}`, subjectTotal(student.id, subject.id));
    }
  }

  const subjectPositions = new Map<string, number>();
  for (const subject of subjectRows) {
    const ranked = roster
      .map((student) => ({
        studentId: student.id,
        total: totals.get(`${student.id}:${subject.id}`) ?? 0,
      }))
      .filter((entry) => entry.total > 0)
      .sort((a, b) => b.total - a.total);
    ranked.forEach((entry, index) => {
      subjectPositions.set(`${entry.studentId}:${subject.id}`, index + 1);
    });
  }

  const overall = roster.map((student) => ({
    studentId: student.id,
    total: subjectRows.reduce(
      (sum, subject) => sum + (totals.get(`${student.id}:${subject.id}`) ?? 0),
      0,
    ),
  }));
  const overallPositions = new Map(
    [...overall]
      .sort((a, b) => b.total - a.total)
      .map((entry, index) => [entry.studentId, index + 1]),
  );

  let computed = 0;
  let skipped = 0;
  let incomplete = 0;

  for (const student of roster) {
    const [existing] = await tx
      .select({ id: results.id, status: results.status })
      .from(results)
      .where(and(eq(results.studentId, student.id), eq(results.termId, termId)))
      .limit(1);

    if (existing?.status === 'published') {
      skipped += 1;
      continue;
    }

    const breakdown = subjectRows.map((subject) => {
      const components = types.map((type) => {
        const row = byComponent.get(`${student.id}:${subject.id}:${type.id}`);
        return {
          assessmentTypeId: type.id,
          name: type.name,
          maxScore: type.maxScore,
          score: row ? Number(row.value) : null,
          source: row?.source ?? null,
          taken: Boolean(row),
        };
      });
      const total = components.reduce((sum, component) => sum + (component.score ?? 0), 0);
      const missing = components.filter((component) => !component.taken).length;
      const grade = gradeFor(total);
      const sumBy = (source: 'cbt' | 'manual') =>
        components
          .filter((component) => component.source === source)
          .reduce((sum, component) => sum + (component.score ?? 0), 0);

      return {
        subjectId: subject.id,
        subjectName: subject.name,
        total,
        grade: grade?.grade ?? '-',
        remark: grade?.remark ?? '',
        position: subjectPositions.get(`${student.id}:${subject.id}`) ?? null,
        cbtTotal: sumBy('cbt'),
        manualTotal: sumBy('manual'),
        missing,
        components,
      };
    });

    const isIncomplete = breakdown.some((subject) => subject.missing > 0);
    if (isIncomplete && skipIncomplete) {
      skipped += 1;
      continue;
    }
    if (isIncomplete) incomplete += 1;

    const total = overall.find((entry) => entry.studentId === student.id)?.total ?? 0;
    const values = {
      total: String(total),
      average: String(subjectRows.length ? (total / subjectRows.length).toFixed(2) : '0'),
      position: overallPositions.get(student.id) ?? null,
      subjectBreakdown: breakdown,
      incomplete: isIncomplete,
      withheld: false,
      status: 'draft' as const,
    };

    if (existing) {
      await tx.update(results).set(values).where(eq(results.id, existing.id));
    } else {
      await tx.insert(results).values({
        schoolId,
        studentId: student.id,
        classId,
        termId,
        ...values,
      });
    }
    computed += 1;
  }

  return c.json({ computed, skipped, incomplete });
});

resultsRoutes.get('/', async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  if (!classId || !termId) {
    return c.json({ error: 'classId and termId are required' }, 400);
  }

  const rows = await c
    .get('db')
    .select({
      id: results.id,
      studentId: results.studentId,
      name: users.name,
      regNumber: users.regNumber,
      total: results.total,
      average: results.average,
      position: results.position,
      status: results.status,
      withheld: results.withheld,
      incomplete: results.incomplete,
      publishedAt: results.publishedAt,
      teacherRemark: results.teacherRemark,
      principalRemark: results.principalRemark,
    })
    .from(results)
    .innerJoin(students, eq(results.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(results.classId, classId), eq(results.termId, termId)))
    .orderBy(asc(results.position));

  return c.json(rows);
});

resultsRoutes.post('/publish', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = publishInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const { classId, termId, includeIncomplete } = parsed.data;

  const [school] = await tx
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);
  const settings = (school?.settings ?? {}) as { withholdResultsForUnpaidFees?: boolean };

  let withheld = 0;
  const unpublished = and(
    eq(results.classId, classId),
    eq(results.termId, termId),
    ne(results.status, 'published'),
  );

  if (settings.withholdResultsForUnpaidFees) {
    const unpaid = await tx
      .select({ studentId: invoices.studentId })
      .from(invoices)
      .where(and(eq(invoices.termId, termId), gt(invoices.balanceKobo, 0)));
    const unpaidIds = unpaid.map((row) => row.studentId);

    if (unpaidIds.length > 0) {
      const rows = await tx
        .update(results)
        .set({ withheld: true })
        .where(and(unpublished, inArray(results.studentId, unpaidIds)))
        .returning({ id: results.id });
      withheld = rows.length;

      await tx
        .update(results)
        .set({ withheld: false })
        .where(and(unpublished, notInArray(results.studentId, unpaidIds)));
    } else {
      await tx.update(results).set({ withheld: false }).where(unpublished);
    }
  } else {
    await tx
      .update(results)
      .set({ withheld: false })
      .where(and(unpublished, eq(results.withheld, true)));
  }

  const updated = await tx
    .update(results)
    .set({ status: 'published', publishedAt: new Date() })
    .where(
      and(
        eq(results.classId, classId),
        eq(results.termId, termId),
        ne(results.status, 'published'),
        eq(results.withheld, false),
        ...(includeIncomplete ? [] : [eq(results.incomplete, false)]),
      ),
    )
    .returning({ id: results.id });

  const [incompleteRow] = includeIncomplete
    ? [{ value: 0 }]
    : await tx
        .select({ value: count() })
        .from(results)
        .where(
          and(
            eq(results.classId, classId),
            eq(results.termId, termId),
            ne(results.status, 'published'),
            eq(results.withheld, false),
            eq(results.incomplete, true),
          ),
        );

  return c.json({
    published: updated.length,
    withheld,
    skippedIncomplete: incompleteRow.value,
  });
});

resultsRoutes.patch('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = remarkInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(results)
    .set(parsed.data)
    .where(eq(results.id, c.req.param('id')))
    .returning({ id: results.id });

  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

resultsRoutes.get('/me', async (c) => {
  const session = c.get('session')!;
  const tx = c.get('db');

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) {
    return c.json({ error: resolved.error, results: [] }, 403);
  }

  const rows = await tx
    .select({
      id: results.id,
      total: results.total,
      average: results.average,
      position: results.position,
      status: results.status,
      termId: results.termId,
      termName: terms.name,
      sessionName: academicSessions.name,
      publishedAt: results.publishedAt,
    })
    .from(results)
    .innerJoin(terms, eq(results.termId, terms.id))
    .innerJoin(academicSessions, eq(terms.sessionId, academicSessions.id))
    .where(
      and(eq(results.studentId, resolved.child.studentId), eq(results.status, 'published')),
    )
    .orderBy(desc(results.publishedAt));

  return c.json({ child: resolved.child, results: rows });
});

resultsRoutes.get('/export', requireRole(...TEACHING_ROLES), async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  if (!classId || !termId) {
    return c.json({ error: 'classId and termId are required' }, 400);
  }

  const rows = await c
    .get('db')
    .select({
      name: users.name,
      regNumber: users.regNumber,
      total: results.total,
      average: results.average,
      position: results.position,
      status: results.status,
      breakdown: results.subjectBreakdown,
    })
    .from(results)
    .innerJoin(students, eq(results.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(results.classId, classId), eq(results.termId, termId)))
    .orderBy(asc(results.position));

  type SubjectRow = { subjectName: string; total: number; grade: string };
  const subjects = [
    ...new Set(
      rows.flatMap((row) =>
        ((row.breakdown as SubjectRow[]) ?? []).map((subject) => subject.subjectName),
      ),
    ),
  ].sort();

  const escape = (value: string | number | null) =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;

  const header = [
    'Position',
    'Student',
    'Reg number',
    ...subjects.flatMap((subject) => [`${subject} score`, `${subject} grade`]),
    'Total',
    'Average',
    'Status',
  ];

  const lines = rows.map((row) => {
    const bySubject = new Map(
      ((row.breakdown as SubjectRow[]) ?? []).map((subject) => [
        subject.subjectName,
        subject,
      ]),
    );
    return [
      row.position ?? '',
      row.name,
      row.regNumber ?? '',
      ...subjects.flatMap((subject) => {
        const entry = bySubject.get(subject);
        return [entry?.total ?? '', entry?.grade ?? ''];
      }),
      row.total ?? '',
      row.average ?? '',
      row.status,
    ];
  });

  const csv = [header, ...lines].map((line) => line.map(escape).join(',')).join('\n');
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', `attachment; filename="results-${termId}.csv"`);
  return c.body(csv);
});

resultsRoutes.get('/export/exam-body', requireRole(...TEACHING_ROLES), async (c) => {
  // Best-effort WAEC/NECO-style sheet: confirm each exam body's official
  // template and column codes before submitting a real file.
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  if (!classId || !termId) {
    return c.json({ error: 'classId and termId are required' }, 400);
  }

  const rows = await c
    .get('db')
    .select({
      name: users.name,
      regNumber: users.regNumber,
      gender: students.gender,
      total: results.total,
      average: results.average,
      position: results.position,
      breakdown: results.subjectBreakdown,
    })
    .from(results)
    .innerJoin(students, eq(results.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(
      and(
        eq(results.classId, classId),
        eq(results.termId, termId),
        eq(results.status, 'published'),
      ),
    )
    .orderBy(asc(results.position));

  type SubjectRow = { subjectName: string; total: number; grade: string };
  const subjects = [
    ...new Set(
      rows.flatMap((row) =>
        ((row.breakdown as SubjectRow[]) ?? []).map((subject) => subject.subjectName),
      ),
    ),
  ].sort();

  const escape = (value: string | number | null) =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;

  const header = [
    'Candidate number',
    'Name',
    'Sex',
    ...subjects.flatMap((subject) => [`${subject} score`, `${subject} grade`]),
    'Total',
    'Average',
    'Position',
  ];

  const lines = rows.map((row) => {
    const bySubject = new Map(
      ((row.breakdown as SubjectRow[]) ?? []).map((subject) => [
        subject.subjectName,
        subject,
      ]),
    );
    return [
      row.regNumber ?? '',
      row.name,
      row.gender ?? '',
      ...subjects.flatMap((subject) => {
        const entry = bySubject.get(subject);
        return [entry?.total ?? '', entry?.grade ?? ''];
      }),
      row.total ?? '',
      row.average ?? '',
      row.position ?? '',
    ];
  });

  const csv = [header, ...lines].map((line) => line.map(escape).join(',')).join('\n');
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header(
    'content-disposition',
    `attachment; filename="exam-body-${classId}-${termId}.csv"`,
  );
  return c.body(csv);
});

resultsRoutes.get('/:id/report', requireFeature('report_cards'), async (c) => {
  const session = c.get('session')!;
  const tx = c.get('db');
  const roles = c.get('roles') ?? session.user.role ?? '';

  const [row] = await tx
    .select({
      id: results.id,
      studentId: results.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      userId: users.id,
      className: classes.name,
      levelName: classLevels.name,
      termName: terms.name,
      termStart: terms.startDate,
      termEnd: terms.endDate,
      sessionName: academicSessions.name,
      total: results.total,
      average: results.average,
      position: results.position,
      subjectBreakdown: results.subjectBreakdown,
      teacherRemark: results.teacherRemark,
      principalRemark: results.principalRemark,
      status: results.status,
      publishedAt: results.publishedAt,
    })
    .from(results)
    .innerJoin(students, eq(results.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(classes, eq(results.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(terms, eq(results.termId, terms.id))
    .innerJoin(academicSessions, eq(terms.sessionId, academicSessions.id))
    .where(eq(results.id, c.req.param('id')))
    .limit(1);

  if (!row) return c.json({ error: 'Not found' }, 404);

  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = row.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(
            eq(studentGuardians.studentId, row.studentId),
            eq(guardians.userId, session.user.id),
          ),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
    if (row.status !== 'published') {
      return c.json({ error: 'This result is not published yet' }, 403);
    }
  }

  const attendanceFilters = [eq(attendanceRecords.studentId, row.studentId)];
  if (row.termStart) attendanceFilters.push(gte(attendanceRecords.date, row.termStart));
  if (row.termEnd) attendanceFilters.push(lte(attendanceRecords.date, row.termEnd));

  const attendanceRows = await tx
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(and(...attendanceFilters))
    .groupBy(attendanceRecords.status);

  const [school] = await tx
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);

  return c.json({
    result: row,
    school: { name: school?.name, logoUrl: school?.logoUrl, motto: school?.motto },
    attendance: Object.fromEntries(attendanceRows.map((entry) => [entry.status, entry.value])),
  });
});

resultsRoutes.get('/transcript/:studentId', async (c) => {
  const session = c.get('session')!;
  const tx = c.get('db');
  const roles = c.get('roles') ?? session.user.role ?? '';
  const studentId = c.req.param('studentId');

  const [student] = await tx
    .select({
      id: students.id,
      userId: users.id,
      name: users.name,
      regNumber: users.regNumber,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
      admissionDate: students.admissionDate,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(eq(students.id, studentId), isNull(students.deletedAt)))
    .limit(1);
  if (!student) return c.json({ error: 'Not found' }, 404);

  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = student.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(
            eq(studentGuardians.studentId, studentId),
            eq(guardians.userId, session.user.id),
          ),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
  }

  const rows = await tx
    .select({
      id: results.id,
      termId: results.termId,
      termName: terms.name,
      termStart: terms.startDate,
      termEnd: terms.endDate,
      sessionName: academicSessions.name,
      className: classes.name,
      levelName: classLevels.name,
      total: results.total,
      average: results.average,
      position: results.position,
      subjectBreakdown: results.subjectBreakdown,
      teacherRemark: results.teacherRemark,
      principalRemark: results.principalRemark,
      status: results.status,
      publishedAt: results.publishedAt,
    })
    .from(results)
    .innerJoin(terms, eq(results.termId, terms.id))
    .innerJoin(academicSessions, eq(terms.sessionId, academicSessions.id))
    .innerJoin(classes, eq(results.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(eq(results.studentId, studentId), eq(results.status, 'published')))
    .orderBy(asc(terms.startDate), asc(terms.name));

  const [school] = await tx
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);

  return c.json({
    student,
    school: {
      name: school?.name,
      logoUrl: school?.logoUrl,
      motto: school?.motto,
      address: school?.address,
      phone: school?.phone,
      email: school?.email,
    },
    terms: rows,
  });
});

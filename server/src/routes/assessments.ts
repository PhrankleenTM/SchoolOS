import { and, asc, desc, eq, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  assessmentTypes,
  classes,
  classLevels,
  scoreLocks,
  scores,
  students,
  subjects,
  teacherAssignments,
  terms,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ACADEMIC_ROLES, ADMIN_ROLES, hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import { CA_TOTAL_MAX } from '../lib/assessment.js';
import type { AppEnv } from '../types.js';
import type { TenantDb } from '../lib/tenant.js';

export const assessmentsRoutes = new Hono<AppEnv>();

assessmentsRoutes.use('*', loadSession, tenantDb);

const admin = requireRole(...ADMIN_ROLES, 'dean_of_studies');

const typeInput = z.object({
  name: z.string().min(1).max(40),
  maxScore: z.number().int().positive().max(100),
  orderIndex: z.number().int().min(0).optional(),
  isExam: z.boolean().optional(),
  classId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
});

const scoreInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        assessmentTypeId: z.string().uuid(),
        score: z.number().min(0).max(100),
      }),
    )
    .min(1)
    .max(2000),
});

const lockInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  locked: z.boolean(),
});

async function teacherAssigned(
  tx: TenantDb,
  userId: string,
  classId: string,
  subjectId: string,
  termId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: teacherAssignments.id })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.teacherId, userId),
        eq(teacherAssignments.classId, classId),
        eq(teacherAssignments.subjectId, subjectId),
        eq(teacherAssignments.termId, termId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

assessmentsRoutes.get('/my-assignments', async (c) => {
  const session = c.get('session')!;
  const rows = await c
    .get('db')
    .select({
      id: teacherAssignments.id,
      classId: teacherAssignments.classId,
      className: classes.name,
      levelName: classLevels.name,
      subjectId: teacherAssignments.subjectId,
      subjectName: subjects.name,
      termId: teacherAssignments.termId,
      termName: terms.name,
      termIsCurrent: terms.isCurrent,
    })
    .from(teacherAssignments)
    .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
    .innerJoin(terms, eq(teacherAssignments.termId, terms.id))
    .where(
      and(
        eq(teacherAssignments.teacherId, session.user.id),
        eq(teacherAssignments.status, 'approved'),
      ),
    )
    .orderBy(
      desc(terms.isCurrent),
      asc(classLevels.name),
      asc(classes.name),
      asc(subjects.name),
    );
  return c.json(rows);
});

assessmentsRoutes.get('/types', async (c) => {
  const classId = c.req.query('classId');
  const termId = c.req.query('termId');
  const schoolId = c.get('schoolId')!;
  const scoped =
    classId && termId && z.string().uuid().safeParse(classId).success && z.string().uuid().safeParse(termId).success;

  const rows = await c
    .get('db')
    .select()
    .from(assessmentTypes)
    .where(
      scoped
        ? and(
            eq(assessmentTypes.schoolId, schoolId),
            or(
              eq(assessmentTypes.isExam, true),
              and(
                eq(assessmentTypes.classId, classId),
                eq(assessmentTypes.termId, termId),
              ),
            ),
          )
        : eq(assessmentTypes.schoolId, schoolId),
    )
    .orderBy(asc(assessmentTypes.orderIndex));
  return c.json(rows);
});

assessmentsRoutes.post('/types', admin, async (c) => {
  const parsed = typeInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const isExam = parsed.data.isExam ?? false;
  const { classId, termId } = parsed.data;
  if (!isExam && (!classId || !termId)) {
    return c.json({ error: 'A CA component needs a class and a term' }, 400);
  }

  const existing = await tx
    .select({
      maxScore: assessmentTypes.maxScore,
      isExam: assessmentTypes.isExam,
      classId: assessmentTypes.classId,
      termId: assessmentTypes.termId,
    })
    .from(assessmentTypes)
    .where(eq(assessmentTypes.schoolId, schoolId));

  const scopeTotal = existing
    .filter((row) =>
      isExam
        ? row.isExam
        : !row.isExam && row.classId === classId && row.termId === termId,
    )
    .reduce((sum, row) => sum + row.maxScore, 0);
  const cap = isExam ? 60 : CA_TOTAL_MAX;

  if (scopeTotal + parsed.data.maxScore > cap) {
    return c.json(
      {
        error: `${isExam ? 'Exam' : 'CA'} is capped at ${cap}. Only ${Math.max(0, cap - scopeTotal)} point(s) left.`,
      },
      400,
    );
  }

  const [row] = await tx
    .insert(assessmentTypes)
    .values({ schoolId, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

assessmentsRoutes.delete('/types/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(assessmentTypes)
    .where(eq(assessmentTypes.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const manualCaInput = z.object({
  name: z.string().trim().min(1).max(40),
  maxScore: z.number().int().positive().max(40),
  classId: z.string().uuid(),
  termId: z.string().uuid(),
});

assessmentsRoutes.post('/manual-ca', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = manualCaInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Enter a class, term, name and a maximum from 1 to 40' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const { classId, termId } = parsed.data;
  const existing = await tx
    .select({
      name: assessmentTypes.name,
      maxScore: assessmentTypes.maxScore,
      isExam: assessmentTypes.isExam,
      orderIndex: assessmentTypes.orderIndex,
      classId: assessmentTypes.classId,
      termId: assessmentTypes.termId,
    })
    .from(assessmentTypes)
    .where(eq(assessmentTypes.schoolId, schoolId));

  const scopeRows = existing.filter(
    (row) => !row.isExam && row.classId === classId && row.termId === termId,
  );
  const caTotal = scopeRows.reduce((sum, row) => sum + row.maxScore, 0);
  if (caTotal + parsed.data.maxScore > CA_TOTAL_MAX) {
    return c.json(
      {
        error: `CA is capped at ${CA_TOTAL_MAX} for this class and term. Only ${Math.max(0, CA_TOTAL_MAX - caTotal)} point(s) left.`,
      },
      400,
    );
  }
  if (scopeRows.some((row) => row.name.toLowerCase() === parsed.data.name.toLowerCase())) {
    return c.json({ error: 'A component with that name already exists here' }, 409);
  }

  const orderIndex = existing.reduce((top, row) => Math.max(top, row.orderIndex), 0) + 1;
  const [row] = await tx
    .insert(assessmentTypes)
    .values({
      schoolId,
      name: parsed.data.name,
      maxScore: parsed.data.maxScore,
      orderIndex,
      classId,
      termId,
    })
    .returning();
  return c.json(row, 201);
});

assessmentsRoutes.delete('/manual-ca/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const [row] = await tx
    .select()
    .from(assessmentTypes)
    .where(eq(assessmentTypes.id, c.req.param('id')))
    .limit(1);
  if (!row) return c.json({ error: 'Not found' }, 404);
  if (row.isExam) {
    return c.json({ error: 'The exam component cannot be removed here' }, 400);
  }

  await tx.delete(assessmentTypes).where(eq(assessmentTypes.id, row.id));
  return c.json({ ok: true });
});

assessmentsRoutes.get('/scores', async (c) => {
  const classId = c.req.query('classId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (!classId || !subjectId || !termId) {
    return c.json({ error: 'classId, subjectId and termId are required' }, 400);
  }

  const session = c.get('session')!;
  const tx = c.get('db');
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const allowed = await teacherAssigned(tx, session.user.id, classId, subjectId, termId);
    if (!allowed) {
      return c.json({ error: 'Not assigned to this class and subject' }, 403);
    }
  }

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

  const roster = await tx
    .select({ studentId: students.id, name: users.name, regNumber: users.regNumber })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(and(eq(students.classId, classId), isNull(students.deletedAt)))
    .orderBy(asc(users.name));

  const scoreRows = await tx
    .select()
    .from(scores)
    .where(
      and(
        eq(scores.classId, classId),
        eq(scores.subjectId, subjectId),
        eq(scores.termId, termId),
      ),
    );

  const byStudent = new Map<
    string,
    Record<string, { score: string; locked: boolean; source: string }>
  >();
  for (const row of scoreRows) {
    const entry = byStudent.get(row.studentId) ?? {};
    entry[row.assessmentTypeId] = {
      score: row.score,
      locked: row.locked,
      source: row.source,
    };
    byStudent.set(row.studentId, entry);
  }

  const [lock] = await tx
    .select()
    .from(scoreLocks)
    .where(
      and(
        eq(scoreLocks.classId, classId),
        eq(scoreLocks.subjectId, subjectId),
        eq(scoreLocks.termId, termId),
      ),
    )
    .limit(1);

  return c.json({
    types,
    locked: Boolean(lock),
    lockedAt: lock?.lockedAt ?? null,
    rows: roster.map((student) => ({
      ...student,
      scores: byStudent.get(student.studentId) ?? {},
    })),
  });
});

assessmentsRoutes.post('/scores', async (c) => {
  const parsed = scoreInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const schoolId = c.get('schoolId')!;
  const { classId, subjectId, termId, entries } = parsed.data;
  const roles = c.get('roles') ?? session.user.role ?? '';

  if (isTeacherScoped(roles)) {
    const allowed = await teacherAssigned(tx, session.user.id, classId, subjectId, termId);
    if (!allowed) return c.json({ error: 'Not assigned to this class and subject' }, 403);
  } else if (!hasRole(roles, ACADEMIC_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const [lock] = await tx
    .select({ id: scoreLocks.id })
    .from(scoreLocks)
    .where(
      and(
        eq(scoreLocks.classId, classId),
        eq(scoreLocks.subjectId, subjectId),
        eq(scoreLocks.termId, termId),
      ),
    )
    .limit(1);
  if (lock) {
    return c.json({ error: 'Scores for this class and subject are locked' }, 422);
  }

  const roster = await tx
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.classId, classId), isNull(students.deletedAt)));
  const rosterIds = new Set(roster.map((row) => row.id));
  if (entries.some((entry) => !rosterIds.has(entry.studentId))) {
    return c.json({ error: 'One or more students are not in this class' }, 400);
  }

  const types = await tx.select().from(assessmentTypes);
  const maxByType = new Map(types.map((row) => [row.id, row.maxScore]));
  const typeById = new Map(types.map((row) => [row.id, row]));

  const existing = await tx
    .select()
    .from(scores)
    .where(
      and(
        eq(scores.classId, classId),
        eq(scores.subjectId, subjectId),
        eq(scores.termId, termId),
      ),
    );
  const existingByKey = new Map(
    existing.map((row) => [`${row.studentId}:${row.assessmentTypeId}`, row]),
  );

  const errors: string[] = [];
  for (const entry of entries) {
    const max = maxByType.get(entry.assessmentTypeId);
    if (max === undefined) {
      errors.push('Unknown assessment type');
      continue;
    }
    const type = typeById.get(entry.assessmentTypeId);
    if (type && !type.isExam && (type.classId !== classId || type.termId !== termId)) {
      errors.push('One or more components do not belong to this class and term');
    }
    if (entry.score > max) {
      errors.push(`Score ${entry.score} exceeds the maximum of ${max}`);
    }
    const current = existingByKey.get(`${entry.studentId}:${entry.assessmentTypeId}`);
    if (current?.locked) {
      errors.push('One or more scores are locked');
    }
    if (current?.source === 'cbt' && !hasRole(roles, ADMIN_ROLES)) {
      errors.push('One or more scores came from a CBT exam and cannot be edited by hand');
    }
  }
  if (errors.length > 0) {
    return c.json({ error: [...new Set(errors)].join('. ') }, 422);
  }

  for (const entry of entries) {
    const current = existingByKey.get(`${entry.studentId}:${entry.assessmentTypeId}`);
    if (current) {
      await tx
        .update(scores)
        .set({
          score: String(entry.score),
          enteredBy: session.user.id,
          ...(current.source === 'cbt' ? { source: 'manual' } : {}),
        })
        .where(eq(scores.id, current.id));
    } else {
      await tx.insert(scores).values({
        schoolId,
        studentId: entry.studentId,
        subjectId,
        classId,
        termId,
        assessmentTypeId: entry.assessmentTypeId,
        score: String(entry.score),
        enteredBy: session.user.id,
      });
    }
  }

  return c.json({ saved: entries.length });
});

assessmentsRoutes.post('/scores/lock', async (c) => {
  const parsed = lockInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const { classId, subjectId, termId, locked } = parsed.data;

  if (locked) {
    if (isTeacherScoped(roles)) {
      const allowed = await teacherAssigned(tx, session.user.id, classId, subjectId, termId);
      if (!allowed) return c.json({ error: 'Not assigned to this class and subject' }, 403);
    } else if (!hasRole(roles, ACADEMIC_ROLES)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  } else if (!hasRole(roles, ACADEMIC_ROLES)) {
    return c.json({ error: 'Only an academic staff member can unlock scores' }, 403);
  }

  const schoolId = c.get('schoolId')!;

  if (locked) {
    await tx
      .insert(scoreLocks)
      .values({ schoolId, classId, subjectId, termId, lockedBy: session.user.id })
      .onConflictDoUpdate({
        target: [scoreLocks.classId, scoreLocks.subjectId, scoreLocks.termId],
        set: { lockedBy: session.user.id, lockedAt: new Date() },
      });
  } else {
    await tx
      .delete(scoreLocks)
      .where(
        and(
          eq(scoreLocks.classId, classId),
          eq(scoreLocks.subjectId, subjectId),
          eq(scoreLocks.termId, termId),
        ),
      );
  }

  const updated = await tx
    .update(scores)
    .set({ locked, lockedAt: locked ? new Date() : null })
    .where(
      and(eq(scores.classId, classId), eq(scores.subjectId, subjectId), eq(scores.termId, termId)),
    )
    .returning({ id: scores.id });

  return c.json({ updated: updated.length, locked });
});

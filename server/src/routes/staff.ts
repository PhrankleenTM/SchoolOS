import argon2 from 'argon2';
import { and, asc, count, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  accounts,
  attendanceRecords,
  auditLogs,
  classes,
  classLevels,
  exams,
  scores,
  staff,
  subjects,
  teacherAssignments,
  terms,
  users,
  userRoles,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { hasRole } from '../lib/roles.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const staffRoutes = new Hono<AppEnv>();

staffRoutes.use('*', loadSession, tenantDb);

const admin = requireRole(...ADMIN_ROLES);

const staffRoles = [
  'school_admin',
  'principal',
  'vice_principal',
  'dean_of_studies',
  'registrar',
  'bursar',
  'accountant',
  'exam_officer',
  'teacher',
  'librarian',
  'counselor',
  'nurse',
] as const;

const staffInput = z.object({
  name: z.string().min(2).max(160),
  email: z.string().email(),
  phone: z.string().max(40).optional(),
  role: z.enum(staffRoles),
  designation: z.string().max(80).optional(),
  employeeNumber: z.string().max(40).optional(),
  dateHired: z.string().optional(),
});

staffRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const search = c.req.query('search')?.trim();
  const role = c.req.query('role');
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(c.req.query('pageSize') ?? 10)));

  const filters = [eq(staff.schoolId, schoolId), isNull(staff.deletedAt)];
  if (search) {
    filters.push(or(ilike(users.name, `%${search}%`), ilike(users.email, `%${search}%`))!);
  }
  if (role && (staffRoles as readonly string[]).includes(role)) {
    filters.push(
      sql`(${users.role} = ${role} or exists (
        select 1 from ${userRoles} ur
        where ur.user_id = ${users.id} and ur.role = ${role}
      ))`,
    );
  }
  const where = and(...filters)!;

  const rows = await tx
    .select({
      id: staff.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      designation: staff.designation,
      employeeNumber: staff.employeeNumber,
      dateHired: staff.dateHired,
    })
    .from(staff)
    .innerJoin(users, eq(staff.userId, users.id))
    .where(where)
    .orderBy(asc(users.name))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [total] = await tx
    .select({ value: count() })
    .from(staff)
    .innerJoin(users, eq(staff.userId, users.id))
    .where(where);

  return c.json({ rows, total: total.value, page, pageSize });
});

staffRoutes.get('/:id/statement', async (c) => {
  const tx = c.get('db');

  const [profile] = await tx
    .select({
      id: staff.id,
      userId: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      status: users.status,
      lastLoginAt: users.lastLoginAt,
      joinedAt: staff.createdAt,
      designation: staff.designation,
      employeeNumber: staff.employeeNumber,
      dateHired: staff.dateHired,
    })
    .from(staff)
    .innerJoin(users, eq(staff.userId, users.id))
    .where(eq(staff.id, c.req.param('id')))
    .limit(1);

  if (!profile) return c.json({ error: 'Not found' }, 404);

  const extraRoles = await tx
    .select({ id: userRoles.id, role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, profile.userId))
    .orderBy(asc(userRoles.role));
  const roles = [...new Set([profile.role, ...extraRoles.map((row) => row.role)])];

  const assignments = await tx
    .select({
      id: teacherAssignments.id,
      classId: classes.id,
      className: classes.name,
      levelName: classLevels.name,
      subjectName: subjects.name,
      termName: terms.name,
      termIsCurrent: terms.isCurrent,
      status: teacherAssignments.status,
    })
    .from(teacherAssignments)
    .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
    .innerJoin(terms, eq(teacherAssignments.termId, terms.id))
    .where(eq(teacherAssignments.teacherId, profile.userId))
    .orderBy(
      desc(terms.isCurrent),
      asc(classLevels.name),
      asc(classes.name),
      asc(subjects.name),
    );

  const [attendanceRow] = await tx
    .select({ value: count() })
    .from(attendanceRecords)
    .where(eq(attendanceRecords.markedBy, profile.userId));
  const [scoresRow] = await tx
    .select({ value: count() })
    .from(scores)
    .where(eq(scores.enteredBy, profile.userId));
  const [examsRow] = await tx
    .select({ value: count() })
    .from(exams)
    .where(eq(exams.createdBy, profile.userId));

  const activity = await tx
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entity: auditLogs.entity,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.userId, profile.userId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(10);

  const currentAssignments = assignments.filter((row) => row.termIsCurrent);

  return c.json({
    profile,
    roles,
    extraRoles,
    stats: {
      assignments: currentAssignments.length,
      classes: new Set(currentAssignments.map((row) => row.classId)).size,
      scoresEntered: scoresRow.value,
      attendanceMarked: attendanceRow.value,
      examsCreated: examsRow.value,
    },
    assignments,
    activity,
  });
});

staffRoutes.post('/', admin, async (c) => {
  const parsed = staffInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const input = parsed.data;
  const tempPassword = `Temp-${randomBytes(5).toString('base64url')}`;
  const hash = await argon2.hash(tempPassword, { type: argon2.argon2id });

  try {
    const result = await tx.transaction(async (nested) => {
      const [user] = await nested
        .insert(users)
        .values({
          schoolId,
          name: input.name,
          email: input.email,
          phone: input.phone,
          role: input.role,
          mustChangePassword: true,
        })
        .returning();

      const [profile] = await nested
        .insert(staff)
        .values({
          schoolId,
          userId: user.id,
          designation: input.designation,
          employeeNumber: input.employeeNumber,
          dateHired: input.dateHired,
        })
        .returning();

      await nested.insert(accounts).values({
        schoolId,
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hash,
      });

      return { profile, user };
    });

    return c.json(
      {
        staff: result.profile,
        user: { id: result.user.id, name: result.user.name, email: result.user.email },
        tempPassword,
      },
      201,
    );
  } catch {
    return c.json({ error: 'A staff account with that email already exists' }, 409);
  }
});

staffRoutes.patch('/:id', admin, async (c) => {
  const parsed = staffInput.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const [profile] = await tx
    .select()
    .from(staff)
    .where(eq(staff.id, c.req.param('id')))
    .limit(1);

  if (!profile) return c.json({ error: 'Not found' }, 404);

  const input = parsed.data;
  const userChanges = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
  };
  if (Object.keys(userChanges).length > 0) {
    await tx.update(users).set(userChanges).where(eq(users.id, profile.userId));
  }

  const profileChanges = {
    ...(input.designation !== undefined ? { designation: input.designation } : {}),
    ...(input.employeeNumber !== undefined
      ? { employeeNumber: input.employeeNumber }
      : {}),
    ...(input.dateHired !== undefined ? { dateHired: input.dateHired } : {}),
  };

  const [updated] =
    Object.keys(profileChanges).length > 0
      ? await tx
          .update(staff)
          .set(profileChanges)
          .where(eq(staff.id, profile.id))
          .returning()
      : await tx.select().from(staff).where(eq(staff.id, profile.id)).limit(1);

  return c.json(updated);
});

staffRoutes.post('/:id/roles', admin, async (c) => {
  const parsed = z
    .object({ role: z.enum(staffRoles) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid role' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const [profile] = await tx
    .select()
    .from(staff)
    .where(eq(staff.id, c.req.param('id')))
    .limit(1);
  if (!profile) return c.json({ error: 'Not found' }, 404);

  const [user] = await tx
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, profile.userId))
    .limit(1);
  if (!user) return c.json({ error: 'Not found' }, 404);
  if (user.role === parsed.data.role) {
    return c.json({ error: 'That is already the primary role' }, 409);
  }

  const [row] = await tx
    .insert(userRoles)
    .values({ schoolId, userId: profile.userId, role: parsed.data.role })
    .onConflictDoNothing()
    .returning();
  if (!row) return c.json({ error: 'That role is already assigned' }, 409);
  return c.json(row, 201);
});

staffRoutes.delete('/:id/roles/:role', admin, async (c) => {
  const role = c.req.param('role');
  if (!(staffRoles as readonly string[]).includes(role)) {
    return c.json({ error: 'Invalid role' }, 400);
  }

  const tx = c.get('db');
  const [profile] = await tx
    .select()
    .from(staff)
    .where(eq(staff.id, c.req.param('id')))
    .limit(1);
  if (!profile) return c.json({ error: 'Not found' }, 404);

  const [row] = await tx
    .delete(userRoles)
    .where(and(eq(userRoles.userId, profile.userId), eq(userRoles.role, role)))
    .returning();
  if (!row) {
    return c.json(
      { error: 'That role is not assigned here (the primary role is changed above)' },
      404,
    );
  }
  return c.json({ ok: true });
});

staffRoutes.delete('/assignments/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(teacherAssignments)
    .where(eq(teacherAssignments.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

staffRoutes.post(
  '/:id/assignments',
  requireRole('dean_of_studies', 'principal', 'school_admin', 'super_admin'),
  async (c) => {
    const parsed = z
      .object({
        classId: z.string().uuid(),
        subjectId: z.string().uuid(),
        termId: z.string().uuid(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

    const tx = c.get('db');
    const [profile] = await tx
      .select()
      .from(staff)
      .where(eq(staff.id, c.req.param('id')))
      .limit(1);
    if (!profile) return c.json({ error: 'Not found' }, 404);

    const input = parsed.data;
    const [klass] = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.id, input.classId))
      .limit(1);
    if (!klass) return c.json({ error: 'Class not found' }, 404);

    const [term] = await tx
      .select({ id: terms.id })
      .from(terms)
      .where(eq(terms.id, input.termId))
      .limit(1);
    if (!term) return c.json({ error: 'Term not found' }, 404);

    const [subject] = await tx
      .select({ id: subjects.id })
      .from(subjects)
      .where(eq(subjects.id, input.subjectId))
      .limit(1);
    if (!subject) return c.json({ error: 'Subject not found' }, 404);

    const [existing] = await tx
      .select({ id: teacherAssignments.id })
      .from(teacherAssignments)
      .where(
        and(
          eq(teacherAssignments.teacherId, profile.userId),
          eq(teacherAssignments.classId, input.classId),
          eq(teacherAssignments.subjectId, input.subjectId),
          eq(teacherAssignments.termId, input.termId),
        ),
      )
      .limit(1);
    if (existing) {
      return c.json({ error: 'That class, subject and term is already assigned' }, 409);
    }

    const roles = c.get('roles') ?? c.get('session')!.user.role ?? '';
    const status = hasRole(roles, ['principal', 'school_admin', 'super_admin'])
      ? 'approved'
      : hasRole(roles, ['dean_of_studies'])
        ? 'pending'
        : 'approved';
    const [row] = await tx
      .insert(teacherAssignments)
      .values({
        schoolId: c.get('schoolId')!,
        teacherId: profile.userId,
        ...input,
        status,
        requestedBy: c.get('session')!.user.id,
        ...(status === 'approved'
          ? { approvedBy: c.get('session')!.user.id, approvedAt: new Date() }
          : {}),
      })
      .returning();
    return c.json(row, 201);
  },
);

staffRoutes.patch(
  '/assignments/:id',
  requireRole('principal', 'school_admin', 'super_admin'),
  async (c) => {
    const parsed = z
      .object({ status: z.enum(['approved', 'rejected']) })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

    const [row] = await c
      .get('db')
      .update(teacherAssignments)
      .set({
        status: parsed.data.status,
        approvedBy: c.get('session')!.user.id,
        approvedAt: new Date(),
      })
      .where(eq(teacherAssignments.id, c.req.param('id')))
      .returning();
    if (!row) return c.json({ error: 'Not found' }, 404);
    return c.json(row);
  },
);

staffRoutes.delete('/:id', admin, async (c) => {
  const tx = c.get('db');
  const [profile] = await tx
    .select()
    .from(staff)
    .where(eq(staff.id, c.req.param('id')))
    .limit(1);

  if (!profile) return c.json({ error: 'Not found' }, 404);

  const now = new Date();
  await tx.update(staff).set({ deletedAt: now }).where(eq(staff.id, profile.id));
  await tx.update(users).set({ deletedAt: now }).where(eq(users.id, profile.userId));

  return c.json({ ok: true });
});

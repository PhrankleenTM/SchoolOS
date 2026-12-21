import argon2 from 'argon2';
import { parse } from 'csv-parse/sync';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  accounts,
  assessmentTypes,
  attendanceRecords,
  behaviourIncidents,
  classes,
  classLevels,
  counsellingSessions,
  discounts,
  examAttempts,
  examClasses,
  exams,
  guardians,
  healthVisits,
  invoices,
  payments,
  results,
  schools,
  scores,
  studentGuardians,
  students,
  studentDocuments,
  studentHealthProfiles,
  studentImmunisations,
  studentMedications,
  studentTransfers,
  subjects,
  supportPlans,
  terms,
  users,
} from '../db/schema/index.js';
import { enrollStudent, nextRegNumber } from '../lib/enrollment.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { hasRole, isTeacherScoped, STUDENT_WRITE_ROLES, STAFF_ROLES as ALL_STAFF_ROLES, ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const studentsRoutes = new Hono<AppEnv>();

studentsRoutes.use('*', loadSession, tenantDb);

const admin = requireRole(...STUDENT_WRITE_ROLES);

const studentInput = z.object({
  name: z.string().min(2).max(160),
  regNumber: z.string().min(3).max(40).optional(),
  classId: z.string().uuid().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().optional(),
  admissionDate: z.string().optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
});

const guardianInput = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
  relationship: z.string().max(40).optional(),
  address: z.string().max(200).optional(),
  isPrimary: z.boolean().optional(),
});

const enrollInput = studentInput.extend({
  guardians: z.array(guardianInput).max(4).optional(),
  termId: z.string().uuid().optional(),
  createInvoice: z.boolean().optional(),
});

const studentUpdateInput = studentInput.partial().extend({
  status: z.enum(['active', 'suspended', 'graduated', 'withdrawn']).optional(),
  photoUrl: z.string().max(2048).optional(),
});

const importRow = z.object({
  name: z.string().min(2).max(160),
  regNumber: z.string().min(3).max(40).optional(),
  class: z.string().max(60).optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().optional(),
  admissionDate: z.string().optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
});

const TEMPLATE = `name,regNumber,class,gender,dateOfBirth,admissionDate,phone,email
Amina Bello,,JSS1 A,female,2013-04-12,2026-09-01,,
`;

studentsRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const session = c.get('session')!;
  const search = c.req.query('search')?.trim();
  const classId = c.req.query('classId');
  const status = c.req.query('status');
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const pageSize = Math.min(50, Math.max(5, Number(c.req.query('pageSize') ?? 10)));

  const filters = [eq(students.schoolId, schoolId), isNull(students.deletedAt)];
  if (search) {
    filters.push(
      or(ilike(users.name, `%${search}%`), ilike(users.regNumber, `%${search}%`))!,
    );
  }
  if (classId) filters.push(eq(students.classId, classId));
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (classIds.length === 0) {
      return c.json({ rows: [], total: 0, page, pageSize });
    }
    filters.push(inArray(students.classId, classIds));
  }
  if (status === 'active' || status === 'graduated' || status === 'withdrawn') {
    filters.push(eq(students.status, status));
  }
  const where = and(...filters)!;

  const rows = await tx
    .select({
      id: students.id,
      userId: users.id,
      name: users.name,
      regNumber: users.regNumber,
      phone: users.phone,
      email: users.email,
      status: students.status,
      gender: students.gender,
      dateOfBirth: students.dateOfBirth,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(where)
    .orderBy(asc(users.name))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [total] = await tx
    .select({ value: count() })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .where(where);

  return c.json({ rows, total: total.value, page, pageSize });
});

studentsRoutes.get('/import/template', admin, (c) => {
  c.header('content-type', 'text/csv; charset=utf-8');
  c.header('content-disposition', 'attachment; filename="students-template.csv"');
  return c.body(TEMPLATE);
});

studentsRoutes.post('/import', admin, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { csv?: string } | null;
  if (!body?.csv) {
    return c.json({ error: 'CSV content is required' }, 400);
  }

  let records: Record<string, string>[];
  try {
    records = parse(body.csv, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];
  } catch {
    return c.json({ error: 'Could not parse CSV' }, 400);
  }

  if (records.length === 0) {
    return c.json({ error: 'CSV has no data rows' }, 400);
  }
  if (records.length > 500) {
    return c.json({ error: 'Import at most 500 rows at a time' }, 400);
  }

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const classRows = await tx
    .select({ id: classes.id, name: classes.name, level: classLevels.name })
    .from(classes)
    .innerJoin(classLevels, eq(classes.classLevelId, classLevels.id));
  const classMap = new Map(
    classRows.map((row) => [`${row.level} ${row.name}`.toLowerCase(), row.id]),
  );

  type ValidRow = {
    row: number;
    name: string;
    regNumber?: string;
    classId?: string;
    gender?: 'male' | 'female' | 'other';
    dateOfBirth?: string;
    admissionDate?: string;
    phone?: string;
    email?: string;
  };

  const errors: { row: number; message: string }[] = [];
  const valid: ValidRow[] = [];
  const seenReg = new Set<string>();

  records.forEach((record, index) => {
    const row = index + 2;
    const normalized = Object.fromEntries(
      Object.entries(record).map(([key, value]) => [key, value === '' ? undefined : value]),
    );
    const parsed = importRow.safeParse(normalized);

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({ row, message: `${issue.path.join('.') || 'row'}: ${issue.message}` });
      }
      return;
    }

    const data = parsed.data;
    let classId: string | undefined;
    if (data.class) {
      classId = classMap.get(data.class.toLowerCase());
      if (!classId) {
        errors.push({ row, message: `Unknown class "${data.class}"` });
        return;
      }
    }
    if (data.regNumber) {
      const key = data.regNumber.toUpperCase();
      if (seenReg.has(key)) {
        errors.push({ row, message: `Duplicate registration number ${data.regNumber}` });
        return;
      }
      seenReg.add(key);
    }

    valid.push({ row, ...data, classId });
  });

  if (valid.some((entry) => entry.regNumber)) {
    const existing = await tx
      .select({ reg: users.regNumber })
      .from(users)
      .where(eq(users.schoolId, schoolId));
    const taken = new Set(existing.map((entry) => entry.reg?.toUpperCase()));
    for (const entry of valid) {
      if (entry.regNumber && taken.has(entry.regNumber.toUpperCase())) {
        errors.push({
          row: entry.row,
          message: `Registration number ${entry.regNumber} already exists`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return c.json({ imported: 0, errors }, 422);
  }

  const credentials: { name: string; regNumber: string; tempPassword: string }[] = [];

  for (const entry of valid) {
    const regNumber = entry.regNumber ?? (await nextRegNumber(tx, schoolId, seenReg));
    seenReg.add(regNumber.toUpperCase());
    const tempPassword = `Temp-${randomBytes(5).toString('base64url')}`;
    const hash = await argon2.hash(tempPassword, { type: argon2.argon2id });

    const [user] = await tx
      .insert(users)
      .values({
        schoolId,
        name: entry.name,
        regNumber,
        username: regNumber.toUpperCase(),
        displayUsername: regNumber,
        email: entry.email,
        phone: entry.phone,
        role: 'student',
        mustChangePassword: true,
      })
      .returning();

    await tx.insert(students).values({
      schoolId,
      userId: user.id,
      classId: entry.classId,
      gender: entry.gender,
      dateOfBirth: entry.dateOfBirth,
      admissionDate: entry.admissionDate,
    });

    await tx.insert(accounts).values({
      schoolId,
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hash,
    });

    credentials.push({ name: entry.name, regNumber, tempPassword });
  }

  return c.json({ imported: credentials.length, errors: [], credentials }, 201);
});

studentsRoutes.post('/', admin, async (c) => {
  const parsed = enrollInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  try {
    const result = await enrollStudent(c.get('db'), c.get('schoolId')!, parsed.data);
    if ('error' in result) return c.json({ error: result.error }, 400);

    return c.json(
      {
        student: result.student,
        user: { id: result.user.id, name: result.user.name, regNumber: result.user.regNumber },
        guardians: result.guardians.map((guardian) => ({
          id: guardian.id,
          name: `${guardian.firstName} ${guardian.lastName}`,
        })),
        invoice: result.invoice
          ? {
              id: result.invoice.invoice.id,
              invoiceNumber: result.invoice.invoice.invoiceNumber,
              totalKobo: result.invoice.invoice.totalKobo,
              created: result.invoice.created,
            }
          : null,
        tempPassword: result.tempPassword,
      },
      201,
    );
  } catch (cause) {
    const code = (cause as { code?: string } | null)?.code;
    if (code === '23505') {
      return c.json({ error: 'Registration number or invoice already exists' }, 409);
    }
    throw cause;
  }
});

studentsRoutes.patch('/:id', admin, async (c) => {
  const parsed = studentUpdateInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.id, c.req.param('id')))
    .limit(1);

  if (!student) return c.json({ error: 'Not found' }, 404);

  const input = parsed.data;
  const userChanges = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  };
  if (Object.keys(userChanges).length > 0) {
    await tx.update(users).set(userChanges).where(eq(users.id, student.userId));
  }

  const studentChanges = {
    ...(input.classId !== undefined ? { classId: input.classId } : {}),
    ...(input.gender !== undefined ? { gender: input.gender } : {}),
    ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
    ...(input.admissionDate !== undefined ? { admissionDate: input.admissionDate } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
  };

  const [updated] =
    Object.keys(studentChanges).length > 0
      ? await tx
          .update(students)
          .set(studentChanges)
          .where(and(eq(students.id, student.id), eq(students.schoolId, schoolId)))
          .returning()
      : await tx
          .select()
          .from(students)
          .where(eq(students.id, student.id))
          .limit(1);

  return c.json(updated);
});

studentsRoutes.delete('/:id', admin, async (c) => {
  const tx = c.get('db');
  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.id, c.req.param('id')))
    .limit(1);

  if (!student) return c.json({ error: 'Not found' }, 404);

  const now = new Date();
  await tx.update(students).set({ deletedAt: now }).where(eq(students.id, student.id));
  await tx.update(users).set({ deletedAt: now }).where(eq(users.id, student.userId));

  return c.json({ ok: true });
});

const STAFF_ROLES: string[] = [...ALL_STAFF_ROLES];

const guardianAccountInput = z.object({ email: z.string().email().optional() });

const documentInput = z.object({
  title: z.string().min(1).max(120),
  kind: z
    .enum(['photo', 'birth_certificate', 'transcript', 'medical', 'id_card', 'other'])
    .optional(),
  url: z.string().min(1).max(2048),
  notes: z.string().max(500).optional(),
});

studentsRoutes.post('/:id/documents', admin, async (c) => {
  const parsed = documentInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const [student] = await tx
    .select({ id: students.id })
    .from(students)
    .where(eq(students.id, c.req.param('id')))
    .limit(1);
  if (!student) return c.json({ error: 'Not found' }, 404);

  const [row] = await tx
    .insert(studentDocuments)
    .values({
      schoolId: c.get('schoolId')!,
      studentId: student.id,
      ...parsed.data,
      uploadedBy: c.get('session')!.user.id,
    })
    .returning();

  if (parsed.data.kind === 'photo') {
    await tx
      .update(students)
      .set({ photoUrl: parsed.data.url })
      .where(eq(students.id, student.id));
  }

  return c.json(row, 201);
});

studentsRoutes.delete('/documents/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(studentDocuments)
    .where(eq(studentDocuments.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

studentsRoutes.post('/:id/guardians/:guardianId/account', admin, async (c) => {
  const parsed = guardianAccountInput.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const studentId = c.req.param('id');

  const [guardian] = await tx
    .select()
    .from(guardians)
    .where(eq(guardians.id, c.req.param('guardianId')))
    .limit(1);
  if (!guardian) return c.json({ error: 'Guardian not found' }, 404);

  const [link] = await tx
    .select({ id: studentGuardians.id })
    .from(studentGuardians)
    .where(
      and(
        eq(studentGuardians.studentId, studentId),
        eq(studentGuardians.guardianId, guardian.id),
      ),
    )
    .limit(1);
  if (!link) return c.json({ error: 'Guardian is not linked to this student' }, 404);
  if (guardian.userId) return c.json({ error: 'This guardian already has a login' }, 409);

  const email = parsed.data.email ?? guardian.email ?? undefined;
  if (!email) return c.json({ error: 'An email is required to create the login' }, 400);

  const [existing] = await tx.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    if (existing.role !== 'parent') {
      return c.json({ error: 'That email belongs to another account' }, 409);
    }
    await tx
      .update(guardians)
      .set({ userId: existing.id, email })
      .where(eq(guardians.id, guardian.id));
    return c.json({ linked: true, userId: existing.id, tempPassword: null });
  }

  const tempPassword = `Temp-${randomBytes(6).toString('base64url')}`;
  const hash = await argon2.hash(tempPassword, { type: argon2.argon2id });

  const [user] = await tx
    .insert(users)
    .values({
      schoolId,
      name: `${guardian.firstName} ${guardian.lastName}`,
      email,
      role: 'parent',
      mustChangePassword: true,
    })
    .returning();

  await tx.insert(accounts).values({
    schoolId,
    userId: user.id,
    accountId: user.id,
    providerId: 'credential',
    password: hash,
  });
  await tx
    .update(guardians)
    .set({ userId: user.id, email })
    .where(eq(guardians.id, guardian.id));

  return c.json({ linked: false, userId: user.id, tempPassword }, 201);
});

studentsRoutes.get('/:id/id-card', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const id = c.req.param('id');

  const [profile] = await tx
    .select({
      id: students.id,
      userId: users.id,
      name: users.name,
      regNumber: users.regNumber,
      status: students.status,
      photoUrl: students.photoUrl,
      admissionDate: students.admissionDate,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(eq(students.id, id), isNull(students.deletedAt)))
    .limit(1);

  if (!profile) return c.json({ error: 'Not found' }, 404);

  const roles = c.get('roles') ?? session.user.role ?? '';
  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!profile.classId || !classIds.includes(profile.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }
  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = profile.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(eq(studentGuardians.studentId, id), eq(guardians.userId, session.user.id)),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
  }

  const [school] = await tx
    .select({
      name: schools.name,
      logoUrl: schools.logoUrl,
      motto: schools.motto,
      address: schools.address,
      phone: schools.phone,
    })
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);
  const [term] = await tx
    .select({ name: terms.name })
    .from(terms)
    .where(eq(terms.isCurrent, true))
    .limit(1);

  return c.json({ student: profile, school: school ?? null, term: term ?? null });
});

studentsRoutes.get('/:id/transfers', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const id = c.req.param('id');

  const [profile] = await tx
    .select({ id: students.id, userId: students.userId, classId: students.classId })
    .from(students)
    .where(and(eq(students.id, id), isNull(students.deletedAt)))
    .limit(1);
  if (!profile) return c.json({ error: 'Not found' }, 404);

  const roles = c.get('roles') ?? session.user.role ?? '';
  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!profile.classId || !classIds.includes(profile.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }
  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = profile.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(eq(studentGuardians.studentId, id), eq(guardians.userId, session.user.id)),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
  }

  const rows = await tx
    .select()
    .from(studentTransfers)
    .where(eq(studentTransfers.studentId, id))
    .orderBy(desc(studentTransfers.transferDate), desc(studentTransfers.createdAt));
  return c.json(rows);
});

const transferInput = z.object({
  direction: z.enum(['in', 'out']),
  otherSchool: z.string().max(160).optional(),
  transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(300).optional(),
  notes: z.string().max(2000).optional(),
});

studentsRoutes.post(
  '/:id/transfers',
  requireRole(...STUDENT_WRITE_ROLES),
  async (c) => {
    const parsed = transferInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

    const tx = c.get('db');
    const id = c.req.param('id');
    const [profile] = await tx
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, id), isNull(students.deletedAt)))
      .limit(1);
    if (!profile) return c.json({ error: 'Not found' }, 404);

    const [row] = await tx
      .insert(studentTransfers)
      .values({
        schoolId: c.get('schoolId')!,
        studentId: id,
        ...parsed.data,
        createdBy: c.get('session')!.user.id,
      })
      .returning();
    return c.json(row, 201);
  },
);

studentsRoutes.delete('/transfers/:id', requireRole(...STUDENT_WRITE_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(studentTransfers)
    .where(eq(studentTransfers.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const healthProfileInput = z.object({
  bloodGroup: z.string().max(10).optional(),
  allergies: z.string().max(1000).optional(),
  conditions: z.string().max(1000).optional(),
  medicalAlert: z.string().max(500).optional(),
  emergencyContactName: z.string().max(120).optional(),
  emergencyContactPhone: z.string().max(40).optional(),
  notes: z.string().max(2000).optional(),
});

const immunisationInput = z.object({
  vaccine: z.string().min(1).max(120),
  dateGiven: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
});

const medicationInput = z.object({
  name: z.string().min(1).max(120),
  dosage: z.string().max(120).optional(),
  frequency: z.string().max(120).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
});

const healthWrite = requireRole(...ADMIN_ROLES, 'nurse');

studentsRoutes.get('/:id/health-records', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const id = c.req.param('id');

  const [profile] = await tx
    .select({ id: students.id, userId: students.userId, classId: students.classId })
    .from(students)
    .where(and(eq(students.id, id), isNull(students.deletedAt)))
    .limit(1);
  if (!profile) return c.json({ error: 'Not found' }, 404);

  const roles = c.get('roles') ?? session.user.role ?? '';
  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!profile.classId || !classIds.includes(profile.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }
  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = profile.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(eq(studentGuardians.studentId, id), eq(guardians.userId, session.user.id)),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
  }

  const [[health], immunisations, medications] = await Promise.all([
    tx.select().from(studentHealthProfiles).where(eq(studentHealthProfiles.studentId, id)),
    tx
      .select()
      .from(studentImmunisations)
      .where(eq(studentImmunisations.studentId, id))
      .orderBy(desc(studentImmunisations.dateGiven)),
    tx
      .select()
      .from(studentMedications)
      .where(eq(studentMedications.studentId, id))
      .orderBy(desc(studentMedications.createdAt)),
  ]);

  return c.json({ profile: health ?? null, immunisations, medications });
});

studentsRoutes.put('/:id/health-records', healthWrite, async (c) => {
  const parsed = healthProfileInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const id = c.req.param('id');
  const [student] = await tx
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.id, id), isNull(students.deletedAt)))
    .limit(1);
  if (!student) return c.json({ error: 'Not found' }, 404);

  const [row] = await tx
    .insert(studentHealthProfiles)
    .values({ schoolId: c.get('schoolId')!, studentId: id, ...parsed.data })
    .onConflictDoUpdate({
      target: studentHealthProfiles.studentId,
      set: { ...parsed.data, updatedAt: new Date() },
    })
    .returning();
  return c.json(row);
});

studentsRoutes.post('/:id/immunisations', healthWrite, async (c) => {
  const parsed = immunisationInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(studentImmunisations)
    .values({
      schoolId: c.get('schoolId')!,
      studentId: c.req.param('id'),
      ...parsed.data,
    })
    .returning();
  return c.json(row, 201);
});

studentsRoutes.delete('/immunisations/:id', healthWrite, async (c) => {
  const [row] = await c
    .get('db')
    .delete(studentImmunisations)
    .where(eq(studentImmunisations.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

studentsRoutes.post('/:id/medications', healthWrite, async (c) => {
  const parsed = medicationInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(studentMedications)
    .values({
      schoolId: c.get('schoolId')!,
      studentId: c.req.param('id'),
      ...parsed.data,
    })
    .returning();
  return c.json(row, 201);
});

studentsRoutes.patch('/medications/:id', healthWrite, async (c) => {
  const parsed = z
    .object({ active: z.boolean() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(studentMedications)
    .set({ active: parsed.data.active })
    .where(eq(studentMedications.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

studentsRoutes.delete('/medications/:id', healthWrite, async (c) => {
  const [row] = await c
    .get('db')
    .delete(studentMedications)
    .where(eq(studentMedications.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

studentsRoutes.get('/:id/statement', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const id = c.req.param('id');

  const [profile] = await tx
    .select({
      id: students.id,
      userId: users.id,
      name: users.name,
      regNumber: users.regNumber,
      email: users.email,
      phone: users.phone,
      status: students.status,
      gender: students.gender,
      dateOfBirth: students.dateOfBirth,
      admissionDate: students.admissionDate,
      photoUrl: students.photoUrl,
      classId: students.classId,
      className: classes.name,
      levelName: classLevels.name,
    })
    .from(students)
    .innerJoin(users, eq(students.userId, users.id))
    .leftJoin(classes, eq(students.classId, classes.id))
    .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
    .where(and(eq(students.id, id), isNull(students.deletedAt)))
    .limit(1);

  if (!profile) return c.json({ error: 'Not found' }, 404);

  const roles = c.get('roles') ?? session.user.role ?? '';
  if (isTeacherScoped(roles)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!profile.classId || !classIds.includes(profile.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }
  if (!hasRole(roles, STAFF_ROLES)) {
    let allowed = profile.userId === session.user.id;
    if (!allowed && hasRole(roles, ['parent'])) {
      const [link] = await tx
        .select({ id: studentGuardians.id })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(eq(studentGuardians.studentId, id), eq(guardians.userId, session.user.id)),
        )
        .limit(1);
      allowed = Boolean(link);
    }
    if (!allowed) return c.json({ error: 'Forbidden' }, 403);
  }

  const requestedTermId = c.req.query('termId');
  const [term] = await tx
    .select()
    .from(terms)
    .where(requestedTermId ? eq(terms.id, requestedTermId) : eq(terms.isCurrent, true))
    .limit(1);

  const guardianRows = await tx
    .select({
      id: guardians.id,
      userId: guardians.userId,
      firstName: guardians.firstName,
      lastName: guardians.lastName,
      phone: guardians.phone,
      email: guardians.email,
      relationship: guardians.relationship,
      address: guardians.address,
      isPrimary: studentGuardians.isPrimary,
    })
    .from(studentGuardians)
    .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
    .where(eq(studentGuardians.studentId, id));

  const invoiceFilters = [eq(invoices.studentId, id)];
  if (term) invoiceFilters.push(eq(invoices.termId, term.id));
  const invoiceRows = await tx
    .select()
    .from(invoices)
    .where(and(...invoiceFilters))
    .orderBy(desc(invoices.createdAt));

  const invoiceIds = invoiceRows.map((row) => row.id);
  const paymentRows =
    invoiceIds.length > 0
      ? await tx
          .select()
          .from(payments)
          .where(inArray(payments.invoiceId, invoiceIds))
          .orderBy(desc(payments.createdAt))
      : [];

  const attendanceFilters = [eq(attendanceRecords.studentId, id)];
  if (term?.startDate) attendanceFilters.push(gte(attendanceRecords.date, term.startDate));
  if (term?.endDate) attendanceFilters.push(lte(attendanceRecords.date, term.endDate));
  const attendanceRows = await tx
    .select({ status: attendanceRecords.status, value: count() })
    .from(attendanceRecords)
    .where(and(...attendanceFilters))
    .groupBy(attendanceRecords.status);
  const attendanceCounts = Object.fromEntries(
    attendanceRows.map((row) => [row.status, row.value]),
  );
  const attendanceTotal = Object.values(attendanceCounts).reduce(
    (sum, value) => sum + value,
    0,
  );
  const attendancePresent =
    (attendanceCounts.present ?? 0) + (attendanceCounts.late ?? 0);

  const assignedExams =
    term && profile.classId
      ? await tx
          .select({
            examId: exams.id,
            title: exams.title,
            subjectName: subjects.name,
            kind: exams.kind,
            examStatus: exams.status,
            durationMinutes: exams.durationMinutes,
          })
          .from(exams)
          .innerJoin(examClasses, eq(examClasses.examId, exams.id))
          .innerJoin(subjects, eq(exams.subjectId, subjects.id))
          .where(and(eq(examClasses.classId, profile.classId), eq(exams.termId, term.id)))
          .orderBy(asc(subjects.name))
      : [];

  const attemptRows =
    assignedExams.length > 0
      ? await tx
          .select({
            id: examAttempts.id,
            examId: examAttempts.examId,
            attemptNumber: examAttempts.attemptNumber,
            status: examAttempts.status,
            score: examAttempts.score,
            maxScore: examAttempts.maxScore,
            startedAt: examAttempts.startedAt,
            submittedAt: examAttempts.submittedAt,
          })
          .from(examAttempts)
          .where(
            and(
              eq(examAttempts.studentId, id),
              inArray(
                examAttempts.examId,
                assignedExams.map((exam) => exam.examId),
              ),
            ),
          )
          .orderBy(desc(examAttempts.attemptNumber))
      : [];

  const examList = assignedExams.map((exam) => {
    const attempts = attemptRows.filter((attempt) => attempt.examId === exam.examId);
    return {
      ...exam,
      attempts,
      latestAttempt: attempts[0] ?? null,
      takenOnPlatform: attempts.length > 0,
    };
  });

  const scoreRows = term
    ? await tx
        .select({
          subjectId: scores.subjectId,
          subjectName: subjects.name,
          assessmentTypeId: scores.assessmentTypeId,
          assessmentName: assessmentTypes.name,
          maxScore: assessmentTypes.maxScore,
          score: scores.score,
          source: scores.source,
          locked: scores.locked,
        })
        .from(scores)
        .innerJoin(subjects, eq(scores.subjectId, subjects.id))
        .innerJoin(assessmentTypes, eq(scores.assessmentTypeId, assessmentTypes.id))
        .where(and(eq(scores.studentId, id), eq(scores.termId, term.id)))
    : [];

  const [result] = term
    ? await tx
        .select()
        .from(results)
        .where(and(eq(results.studentId, id), eq(results.termId, term.id)))
        .limit(1)
    : [];

  const documentRows = await tx
    .select()
    .from(studentDocuments)
    .where(eq(studentDocuments.studentId, id))
    .orderBy(desc(studentDocuments.createdAt));

  const discountRows = await tx
    .select()
    .from(discounts)
    .where(
      term
        ? and(eq(discounts.studentId, id), eq(discounts.termId, term.id))
        : eq(discounts.studentId, id),
    )
    .orderBy(desc(discounts.createdAt));

  const [behaviourRows, healthRows, counsellingRows, planRows] = await Promise.all([
    tx
      .select()
      .from(behaviourIncidents)
      .where(eq(behaviourIncidents.studentId, id))
      .orderBy(desc(behaviourIncidents.occurredAt))
      .limit(50),
    tx
      .select()
      .from(healthVisits)
      .where(eq(healthVisits.studentId, id))
      .orderBy(desc(healthVisits.visitedAt))
      .limit(50),
    tx
      .select()
      .from(counsellingSessions)
      .where(eq(counsellingSessions.studentId, id))
      .orderBy(desc(counsellingSessions.sessionAt))
      .limit(50),
    tx
      .select()
      .from(supportPlans)
      .where(eq(supportPlans.studentId, id))
      .orderBy(desc(supportPlans.createdAt)),
  ]);

  const typeRows = await tx
    .select()
    .from(assessmentTypes)
    .where(
      term && profile.classId
        ? or(
            eq(assessmentTypes.isExam, true),
            and(
              eq(assessmentTypes.classId, profile.classId),
              eq(assessmentTypes.termId, term.id),
            ),
          )
        : eq(assessmentTypes.isExam, true),
    )
    .orderBy(asc(assessmentTypes.orderIndex));

  return c.json({
    profile,
    guardians: guardianRows,
    term: term
      ? {
          id: term.id,
          name: term.name,
          isCurrent: term.isCurrent,
          startDate: term.startDate,
          endDate: term.endDate,
        }
      : null,
    fees: {
      invoices: invoiceRows,
      payments: paymentRows,
      summary: {
        expected: invoiceRows.reduce((sum, row) => sum + row.totalKobo, 0),
        paid: invoiceRows.reduce((sum, row) => sum + row.paidKobo, 0),
        balance: invoiceRows.reduce((sum, row) => sum + row.balanceKobo, 0),
      },
    },
    attendance: {
      counts: attendanceCounts,
      total: attendanceTotal,
      present: attendancePresent,
      rate: attendanceTotal === 0 ? null : Math.round((attendancePresent / attendanceTotal) * 100),
    },
    exams: examList,
    scores: scoreRows,
    assessmentTypes: typeRows,
    documents: documentRows,
    discounts: discountRows,
    behaviour: behaviourRows,
    health: healthRows,
    counselling: counsellingRows,
    supportPlans: planRows,
    result: result ?? null,
  });
});

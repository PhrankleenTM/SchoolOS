import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  applications,
  classes,
  classLevels,
} from '../db/schema/index.js';
import { enrollStudent } from '../lib/enrollment.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const applicationsRoutes = new Hono<AppEnv>();

applicationsRoutes.use('*', loadSession, tenantDb);

const staff = requireRole(...ADMIN_ROLES, 'registrar');

const STATUSES = [
  'new',
  'screening',
  'offered',
  'accepted',
  'rejected',
  'withdrawn',
] as const;

const applicationInput = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().optional(),
  guardianFirstName: z.string().max(80).optional(),
  guardianLastName: z.string().max(80).optional(),
  guardianPhone: z.string().max(40).optional(),
  guardianEmail: z.string().email().optional(),
  guardianRelationship: z.string().max(40).optional(),
  classLevelId: z.string().uuid().optional(),
  source: z.string().max(40).optional(),
  notes: z.string().max(2000).optional(),
});

const updateInput = z.object({
  status: z.enum(STATUSES).optional(),
  notes: z.string().max(2000).optional(),
  classLevelId: z.string().uuid().optional(),
});

const enrollInput = z.object({
  classId: z.string().uuid().optional(),
  termId: z.string().uuid().optional(),
  createInvoice: z.boolean().optional(),
});

applicationsRoutes.get('/', staff, async (c) => {
  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const status = c.req.query('status');
  const search = c.req.query('search')?.trim();

  const filters = [eq(applications.schoolId, schoolId), isNull(applications.deletedAt)];
  if (status && (STATUSES as readonly string[]).includes(status)) {
    filters.push(eq(applications.status, status));
  }
  if (search) {
    filters.push(
      or(
        ilike(applications.firstName, `%${search}%`),
        ilike(applications.lastName, `%${search}%`),
        ilike(applications.applicationNumber, `%${search}%`),
        ilike(applications.guardianPhone, `%${search}%`),
      )!,
    );
  }
  const where = and(...filters)!;

  const rows = await tx
    .select({
      id: applications.id,
      applicationNumber: applications.applicationNumber,
      firstName: applications.firstName,
      lastName: applications.lastName,
      gender: applications.gender,
      dateOfBirth: applications.dateOfBirth,
      guardianFirstName: applications.guardianFirstName,
      guardianLastName: applications.guardianLastName,
      guardianPhone: applications.guardianPhone,
      guardianEmail: applications.guardianEmail,
      guardianRelationship: applications.guardianRelationship,
      classLevelId: applications.classLevelId,
      classLevelName: classLevels.name,
      status: applications.status,
      source: applications.source,
      notes: applications.notes,
      studentId: applications.studentId,
      createdAt: applications.createdAt,
    })
    .from(applications)
    .leftJoin(classLevels, eq(applications.classLevelId, classLevels.id))
    .where(where)
    .orderBy(desc(applications.createdAt));

  return c.json(rows);
});

applicationsRoutes.post('/', staff, async (c) => {
  const parsed = applicationInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;
  const year = new Date().getFullYear();
  const [row] = await tx
    .select({ value: count() })
    .from(applications)
    .where(eq(applications.schoolId, schoolId));
  let sequence = row.value + 1;
  let applicationNumber = `APP-${year}-${String(sequence).padStart(4, '0')}`;
  for (;;) {
    const [clash] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(
        and(
          eq(applications.schoolId, schoolId),
          eq(applications.applicationNumber, applicationNumber),
        ),
      )
      .limit(1);
    if (!clash) break;
    sequence += 1;
    applicationNumber = `APP-${year}-${String(sequence).padStart(4, '0')}`;
  }

  const [created] = await tx
    .insert(applications)
    .values({
      schoolId,
      applicationNumber,
      ...parsed.data,
      createdBy: c.get('session')!.user.id,
    })
    .returning();

  return c.json(created, 201);
});

applicationsRoutes.patch('/:id', staff, async (c) => {
  const parsed = updateInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [updated] = await c
    .get('db')
    .update(applications)
    .set({
      ...parsed.data,
      ...(parsed.data.status
        ? {
            decidedAt: ['offered', 'accepted', 'rejected', 'withdrawn'].includes(
              parsed.data.status,
            )
              ? new Date()
              : null,
          }
        : {}),
    })
    .where(eq(applications.id, c.req.param('id')))
    .returning();

  if (!updated) return c.json({ error: 'Not found' }, 404);
  return c.json(updated);
});

applicationsRoutes.post('/:id/enroll', staff, async (c) => {
  const parsed = enrollInput.safeParse((await c.req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const [application] = await tx
    .select()
    .from(applications)
    .where(eq(applications.id, c.req.param('id')))
    .limit(1);
  if (!application) return c.json({ error: 'Application not found' }, 404);
  if (application.studentId) {
    return c.json({ error: 'This application has already been enrolled' }, 409);
  }

  let classId = parsed.data.classId;
  if (!classId && application.classLevelId) {
    const [klass] = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.classLevelId, application.classLevelId))
      .limit(1);
    classId = klass?.id;
  }
  if (!classId) {
    return c.json({ error: 'Choose a class for the new student' }, 400);
  }

  const guardians =
    application.guardianFirstName || application.guardianLastName
      ? [
          {
            firstName: application.guardianFirstName ?? 'Guardian',
            lastName: application.guardianLastName ?? '',
            phone: application.guardianPhone ?? undefined,
            email: application.guardianEmail ?? undefined,
            relationship: application.guardianRelationship ?? 'Guardian',
            isPrimary: true,
          },
        ]
      : [];

  try {
    const result = await enrollStudent(tx, schoolId, {
      name: `${application.firstName} ${application.lastName}`,
      classId,
      gender: application.gender ?? undefined,
      dateOfBirth: application.dateOfBirth ?? undefined,
      guardians,
      termId: parsed.data.termId,
      createInvoice: parsed.data.createInvoice,
    });

    if ('error' in result) return c.json({ error: result.error }, 400);

    await tx
      .update(applications)
      .set({ studentId: result.student.id, status: 'accepted', decidedAt: new Date() })
      .where(eq(applications.id, application.id));

    return c.json(
      {
        applicationId: application.id,
        student: result.student,
        user: {
          id: result.user.id,
          name: result.user.name,
          regNumber: result.user.regNumber,
        },
        invoice: result.invoice
          ? {
              id: result.invoice.invoice.id,
              invoiceNumber: result.invoice.invoice.invoiceNumber,
              totalKobo: result.invoice.invoice.totalKobo,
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

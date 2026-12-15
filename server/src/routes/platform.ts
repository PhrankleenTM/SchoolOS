import argon2 from 'argon2';
import { and, count, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { accounts, auditLogs, schoolFeatures, schools, students, users } from '../db/schema/index.js';
import { auth } from '../auth.js';
import { loadSession } from '../middleware/session.js';
import { platformDb, requireRole } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const platformRoutes = new Hono<AppEnv>();

platformRoutes.use('*', loadSession, requireRole('super_admin'), platformDb);

const PLAN_FEATURES: Record<string, string[]> = {
  starter: ['fees', 'report_cards'],
  standard: ['fees', 'report_cards', 'cbt', 'parent_portal'],
  premium: [
    'fees',
    'report_cards',
    'cbt',
    'parent_portal',
    'sms_notifications',
    'custom_branding',
  ],
};

const createInput = z.object({
  name: z.string().min(2).max(160),
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/),
  plan: z.enum(['starter', 'standard', 'premium']).default('standard'),
  adminName: z.string().min(2).max(160),
  adminEmail: z.string().email(),
});

const updateInput = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  plan: z.enum(['starter', 'standard', 'premium']).optional(),
});

const featureInput = z.object({ feature: z.string().min(1).max(60), enabled: z.boolean() });

platformRoutes.get('/schools', async (c) => {
  const tx = c.get('db');
  const rows = await tx.select().from(schools).orderBy(desc(schools.createdAt));
  const features = await tx.select().from(schoolFeatures);
  const studentCounts = await tx
    .select({ schoolId: students.schoolId, value: count() })
    .from(students)
    .groupBy(students.schoolId);

  return c.json(
    rows.map((school) => ({
      id: school.id,
      name: school.name,
      slug: school.slug,
      plan: school.plan,
      status: school.status,
      createdAt: school.createdAt,
      students: studentCounts.find((row) => row.schoolId === school.id)?.value ?? 0,
      features: features
        .filter((feature) => feature.schoolId === school.id)
        .map((feature) => ({ feature: feature.feature, enabled: feature.enabled })),
    })),
  );
});

platformRoutes.get('/stats', async (c) => {
  const tx = c.get('db');
  const [schoolRow] = await tx.select({ value: count() }).from(schools);
  const [studentRow] = await tx.select({ value: count() }).from(students);
  return c.json({ schools: schoolRow.value, students: studentRow.value });
});

platformRoutes.post('/schools', async (c) => {
  const parsed = createInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const input = parsed.data;
  const tempPassword = `Temp-${randomBytes(5).toString('base64url')}`;

  try {
    const result = await tx.transaction(async (nested) => {
      const [school] = await nested
        .insert(schools)
        .values({ name: input.name, slug: input.slug, plan: input.plan })
        .returning();

      await nested.insert(schoolFeatures).values(
        (PLAN_FEATURES[input.plan] ?? []).map((feature) => ({
          schoolId: school.id,
          feature,
          enabled: true,
        })),
      );

      const [admin] = await nested
        .insert(users)
        .values({
          schoolId: school.id,
          name: input.adminName,
          email: input.adminEmail,
          role: 'school_admin',
          mustChangePassword: true,
        })
        .returning();

      await nested.insert(accounts).values({
        schoolId: school.id,
        userId: admin.id,
        accountId: admin.id,
        providerId: 'credential',
        password: await argon2.hash(tempPassword, { type: argon2.argon2id }),
      });

      return { school, admin };
    });

    return c.json(
      {
        school: result.school,
        admin: { id: result.admin.id, email: result.admin.email, tempPassword },
      },
      201,
    );
  } catch {
    return c.json({ error: 'That slug or admin email already exists' }, 409);
  }
});

platformRoutes.patch('/schools/:id', async (c) => {
  const parsed = updateInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(schools)
    .set(parsed.data)
    .where(eq(schools.id, c.req.param('id')))
    .returning();

  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

platformRoutes.post('/schools/:id/impersonate', async (c) => {
  const tx = c.get('db');
  const schoolId = c.req.param('id');

  const [adminUser] = await tx
    .select()
    .from(users)
    .where(and(eq(users.schoolId, schoolId), eq(users.role, 'school_admin')))
    .limit(1);

  if (!adminUser) {
    return c.json({ error: 'This school has no admin to impersonate' }, 404);
  }

  const response = await auth.api.impersonateUser({
    body: { userId: adminUser.id },
    headers: c.req.raw.headers,
    asResponse: true,
  });

  if (response.ok) {
    await tx.insert(auditLogs).values({
      schoolId,
      userId: c.get('session')!.user.id,
      action: 'tenant_impersonated',
      entity: 'users',
      entityId: adminUser.id,
    });
  }

  return response;
});

platformRoutes.get('/schools/:id/features', async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(schoolFeatures)
    .where(eq(schoolFeatures.schoolId, c.req.param('id')));
  return c.json(rows);
});

platformRoutes.patch('/schools/:id/features', async (c) => {
  const parsed = featureInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const schoolId = c.req.param('id');
  const [existing] = await tx
    .select()
    .from(schoolFeatures)
    .where(
      and(
        eq(schoolFeatures.schoolId, schoolId),
        eq(schoolFeatures.feature, parsed.data.feature),
      ),
    )
    .limit(1);

  if (existing) {
    const [row] = await tx
      .update(schoolFeatures)
      .set({ enabled: parsed.data.enabled })
      .where(eq(schoolFeatures.id, existing.id))
      .returning();
    return c.json(row);
  }

  const [row] = await tx
    .insert(schoolFeatures)
    .values({
      schoolId,
      feature: parsed.data.feature,
      enabled: parsed.data.enabled,
    })
    .returning();
  return c.json(row, 201);
});

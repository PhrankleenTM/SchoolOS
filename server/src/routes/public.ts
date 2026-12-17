import { and, asc, count, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { applications, classLevels } from '../db/schema/index.js';
import { withTenant } from '../lib/tenant.js';
import { naturalCompare } from '../lib/sort.js';
import type { AppEnv } from '../types.js';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get('/class-levels', async (c) => {
  const schoolId = c.get('schoolId');
  if (!schoolId) return c.json([]);
  const rows = await withTenant({ schoolId, role: 'service' }, (tx) =>
    tx
      .select({ id: classLevels.id, name: classLevels.name })
      .from(classLevels)
      .orderBy(asc(classLevels.name)),
  );
  return c.json([...rows].sort((a, b) => naturalCompare(a.name, b.name)));
});

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const applicationInput = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: z.string().regex(datePattern).optional(),
  guardianFirstName: z.string().max(80).optional(),
  guardianLastName: z.string().max(80).optional(),
  guardianPhone: z.string().max(40).optional(),
  guardianEmail: z.string().email().optional(),
  guardianRelationship: z.string().max(40).optional(),
  classLevelId: z.string().uuid().optional(),
  notes: z.string().max(2000).optional(),
  // Honeypot: real people never fill this hidden field.
  website: z.string().max(200).optional(),
});

publicRoutes.post('/applications', async (c) => {
  const parsed = applicationInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Please check the form fields', details: parsed.error.flatten() }, 400);
  }

  const schoolId = c.get('schoolId');
  if (!schoolId) return c.json({ error: 'School not resolved' }, 400);

  const { website, ...input } = parsed.data;
  if (website) {
    // Pretend it worked so bots do not learn anything.
    return c.json({ applicationNumber: 'APP-RECEIVED' }, 201);
  }

  const created = await withTenant({ schoolId, role: 'service' }, async (tx) => {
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

    const [inserted] = await tx
      .insert(applications)
      .values({ schoolId, applicationNumber, ...input, source: 'online' })
      .returning({ applicationNumber: applications.applicationNumber });
    return inserted;
  });

  return c.json(created, 201);
});

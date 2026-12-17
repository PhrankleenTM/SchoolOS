import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { schools } from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { hasFeature } from '../lib/features.js';
import type { AppEnv } from '../types.js';

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.use('*', loadSession, tenantDb);

const input = z.object({
  name: z.string().min(2).max(160).optional(),
  motto: z.string().max(200).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email().optional(),
  logoUrl: z.string().url().optional(),
  settings: z
    .object({
      attendanceEditWindowDays: z.number().int().min(0).max(30).optional(),
      withholdResultsForUnpaidFees: z.boolean().optional(),
      lateFeeGraceDays: z.number().int().min(0).max(60).optional(),
      libraryFinePerDayKobo: z.number().int().min(0).max(100000).optional(),
    })
    .optional(),
});

settingsRoutes.get('/', async (c) => {
  const [school] = await c
    .get('db')
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);
  return c.json(school);
});

settingsRoutes.patch('/', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [current] = await c
    .get('db')
    .select()
    .from(schools)
    .where(eq(schools.id, c.get('schoolId')!))
    .limit(1);

  const { settings, ...profile } = parsed.data;

  if (profile.logoUrl !== undefined && !(await hasFeature(c.get('db'), 'custom_branding'))) {
    return c.json({ error: 'Custom branding is disabled for this school' }, 400);
  }

  const [row] = await c
    .get('db')
    .update(schools)
    .set({
      ...profile,
      ...(settings
        ? { settings: { ...(current?.settings ?? {}), ...settings } }
        : {}),
    })
    .where(eq(schools.id, c.get('schoolId')!))
    .returning();

  return c.json(row);
});

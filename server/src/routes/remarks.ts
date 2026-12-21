import { asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { remarkBank } from '../db/schema/index.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const remarksRoutes = new Hono<AppEnv>();

remarksRoutes.use('*', loadSession, tenantDb);

const remarkInput = z
  .object({
    scope: z.enum(['teacher', 'principal']).default('teacher'),
    minAverage: z.number().int().min(0).max(100),
    maxAverage: z.number().int().min(0).max(100),
    remark: z.string().trim().min(1).max(300),
  })
  .refine((value) => value.minAverage <= value.maxAverage, {
    message: 'The minimum average must not be above the maximum',
  });

remarksRoutes.get('/', async (c) => {
  const rows = await c
    .get('db')
    .select()
    .from(remarkBank)
    .orderBy(asc(remarkBank.scope), asc(remarkBank.minAverage));
  return c.json(rows);
});

remarksRoutes.post('/', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = remarkInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, 400);
  }

  const [row] = await c
    .get('db')
    .insert(remarkBank)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

remarksRoutes.delete('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(remarkBank)
    .where(eq(remarkBank.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

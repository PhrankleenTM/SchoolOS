import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { apiKeys } from '../db/schema/index.js';
import { hashApiKey } from '../lib/api-key.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const apiKeysRoutes = new Hono<AppEnv>();

apiKeysRoutes.use('*', loadSession, tenantDb);

apiKeysRoutes.get('/', requireRole(...ADMIN_ROLES), async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      prefix: apiKeys.prefix,
      lastUsedAt: apiKeys.lastUsedAt,
      revokedAt: apiKeys.revokedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .orderBy(desc(apiKeys.createdAt));
  return c.json(rows);
});

apiKeysRoutes.post('/', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({ name: z.string().trim().min(2).max(80) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Enter a name for the key' }, 400);

  const key = `sk_${randomBytes(24).toString('base64url')}`;
  const [row] = await c
    .get('db')
    .insert(apiKeys)
    .values({
      schoolId: c.get('schoolId')!,
      name: parsed.data.name,
      prefix: key.slice(0, 10),
      keyHash: hashApiKey(key),
      createdBy: c.get('session')!.user.id,
    })
    .returning({ id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix });

  // The full key is returned once; only its hash is stored.
  return c.json({ ...row, key }, 201);
});

apiKeysRoutes.delete('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(eq(apiKeys.id, c.req.param('id')))
    .returning({ id: apiKeys.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

import { and, eq, isNull } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { authDb } from '../auth.js';
import { apiKeys } from '../db/schema/index.js';
import { hashApiKey } from '../lib/api-key.js';
import { withTenant } from '../lib/tenant.js';
import type { AppEnv } from '../types.js';

/**
 * Authenticates an external request with an API key instead of a session.
 * The key's school becomes the tenant for the request.
 */
export const apiKeyAuth = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('authorization') ?? '';
  const raw = header.toLowerCase().startsWith('bearer ')
    ? header.slice(7).trim()
    : c.req.header('x-api-key')?.trim();
  if (!raw) return c.json({ error: 'API key required' }, 401);

  const [key] = await authDb
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, hashApiKey(raw)), isNull(apiKeys.revokedAt)))
    .limit(1);
  if (!key) return c.json({ error: 'Invalid API key' }, 401);

  await authDb.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, key.id));

  await withTenant({ schoolId: key.schoolId, role: 'school_admin' }, async (tx) => {
    c.set('db', tx);
    c.set('schoolId', key.schoolId);
    await next();
  });
});

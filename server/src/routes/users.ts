import argon2 from 'argon2';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { randomBytes } from 'node:crypto';
import { authDb } from '../auth.js';
import { accounts, auditLogs, users } from '../db/schema/index.js';
import { withTenant } from '../lib/tenant.js';
import { ADMIN_ROLES, hasRole, rlsRole } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import type { AppEnv } from '../types.js';

export const usersRoutes = new Hono<AppEnv>();

usersRoutes.use('*', loadSession);

usersRoutes.post('/:id/reset-password', async (c) => {
  const session = c.get('session');
  const schoolId = c.get('schoolId');
  const roles = c.get('roles') ?? session?.user.role ?? '';

  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  if (!schoolId) {
    return c.json({ error: 'School not resolved' }, 400);
  }
  if (!hasRole(roles, [...ADMIN_ROLES, 'teacher'])) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const targetId = c.req.param('id');
  const [target] = await authDb
    .select()
    .from(users)
    .where(and(eq(users.id, targetId), eq(users.schoolId, schoolId)))
    .limit(1);

  if (!target) {
    return c.json({ error: 'User not found' }, 404);
  }
  if (target.role !== 'student' && !(target.role === 'parent' && hasRole(roles, ADMIN_ROLES))) {
    return c.json({ error: 'Only student or parent passwords can be reset here' }, 403);
  }

  const tempPassword = `Temp-${randomBytes(6).toString('base64url')}`;
  const hash = await argon2.hash(tempPassword, { type: argon2.argon2id });

  const [account] = await authDb
    .select()
    .from(accounts)
    .where(eq(accounts.userId, targetId))
    .limit(1);

  if (account) {
    await authDb
      .update(accounts)
      .set({ password: hash, schoolId })
      .where(eq(accounts.id, account.id));
  } else {
    await authDb.insert(accounts).values({
      userId: targetId,
      accountId: targetId,
      providerId: 'credential',
      password: hash,
      schoolId,
    });
  }

  await authDb
    .update(users)
    .set({ mustChangePassword: true, failedLoginAttempts: 0, lockedUntil: null })
    .where(eq(users.id, targetId));

  await withTenant({ schoolId, userId: session.user.id, role: rlsRole(roles, session.user.role) }, async (tx) => {
    await tx
      .insert(auditLogs)
      .values({ schoolId, userId: session.user.id, action: 'password_reset', entityId: targetId });
  });

  return c.json({ tempPassword });
});

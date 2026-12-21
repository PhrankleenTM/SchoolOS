import argon2 from 'argon2';
import { and, desc, eq, gt, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { auth, authDb } from '../auth.js';
import { accounts, auditLogs, sessions, users } from '../db/schema/index.js';
import { withTenant } from '../lib/tenant.js';
import { loadSession } from '../middleware/session.js';
import type { AppEnv } from '../types.js';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export const accountRoutes = new Hono<AppEnv>();

accountRoutes.post('/login', async (c) => {
  const body = (await c.req.json().catch(() => null)) as {
    identifier?: string;
    password?: string;
  } | null;
  const identifier = body?.identifier?.trim();
  const password = body?.password;
  const schoolId = c.get('schoolId');

  if (!identifier || !password) {
    return c.json({ error: 'Identifier and password are required' }, 400);
  }
  if (!schoolId) {
    return c.json({ error: 'School not resolved' }, 400);
  }

  const [user] = await authDb
    .select()
    .from(users)
    .where(
      and(
        eq(users.schoolId, schoolId),
        or(
          eq(users.regNumber, identifier),
          eq(users.email, identifier),
          eq(users.phone, identifier),
        ),
      ),
    )
    .limit(1);

  const audit = async (action: string, metadata: Record<string, unknown>) => {
    await withTenant({ schoolId, userId: user?.id, role: 'super_admin' }, async (tx) => {
      await tx.insert(auditLogs).values({ schoolId, userId: user?.id, action, metadata });
    });
  };

  if (!user) {
    await audit('login_failed', { identifier, reason: 'unknown_user' });
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  if (user.status !== 'active') {
    return c.json({ error: 'Account is not active' }, 403);
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return c.json({ error: 'Account locked', retryAt: user.lockedUntil }, 423);
  }

  const response = user.username
    ? await auth.api.signInUsername({
        body: { username: user.username, password },
        headers: c.req.raw.headers,
        asResponse: true,
      })
    : user.email
      ? await auth.api.signInEmail({
          body: { email: user.email, password },
          headers: c.req.raw.headers,
          asResponse: true,
        })
      : null;

  if (!response) {
    return c.json({ error: 'No login method for this account' }, 400);
  }

  if (!response.ok) {
    const attempts = user.failedLoginAttempts + 1;
    const locked = attempts >= MAX_ATTEMPTS;
    const lockedUntil = locked ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;

    await authDb
      .update(users)
      .set({ failedLoginAttempts: attempts, lockedUntil })
      .where(eq(users.id, user.id));
    await audit('login_failed', { identifier, attempts });

    if (locked) {
      return c.json({ error: 'Account locked after too many attempts', retryAt: lockedUntil }, 423);
    }
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  await authDb
    .update(users)
    .set({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() })
    .where(eq(users.id, user.id));
  await audit('login_success', { identifier });

  return response;
});

accountRoutes.post('/change-password', loadSession, async (c) => {
  const session = c.get('session');
  const schoolId = c.get('schoolId');

  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const body = (await c.req.json().catch(() => null)) as {
    currentPassword?: string;
    newPassword?: string;
  } | null;

  if (!body?.newPassword) {
    return c.json({ error: 'A new password is required' }, 400);
  }
  if (body.newPassword.length < 8) {
    return c.json({ error: 'New password must be at least 8 characters' }, 400);
  }
  if (!body.currentPassword && !session.user.mustChangePassword) {
    return c.json({ error: 'Enter your current password' }, 400);
  }

  const response = body.currentPassword
    ? await auth.api.changePassword({
        body: { currentPassword: body.currentPassword, newPassword: body.newPassword },
        headers: c.req.raw.headers,
        asResponse: true,
      })
    : null;

  if (response) {
    if (response.ok) {
      await authDb
        .update(users)
        .set({ mustChangePassword: false })
        .where(eq(users.id, session.user.id));
      if (schoolId) {
        await withTenant(
          { schoolId, userId: session.user.id, role: 'super_admin' },
          async (tx) => {
            await tx
              .insert(auditLogs)
              .values({ schoolId, userId: session.user.id, action: 'password_changed' });
          },
        );
      }
    }
    return response;
  }

  // No current password supplied: the active session authorizes the change.
  const hash = await argon2.hash(body.newPassword, { type: argon2.argon2id });
  const [account] = await authDb
    .select()
    .from(accounts)
    .where(eq(accounts.userId, session.user.id))
    .limit(1);

  if (account) {
    await authDb
      .update(accounts)
      .set({ password: hash, ...(schoolId ? { schoolId } : {}) })
      .where(eq(accounts.id, account.id));
  } else {
    await authDb.insert(accounts).values({
      userId: session.user.id,
      accountId: session.user.id,
      providerId: 'credential',
      password: hash,
      ...(schoolId ? { schoolId } : {}),
    });
  }

  await authDb
    .update(users)
    .set({ mustChangePassword: false, failedLoginAttempts: 0, lockedUntil: null })
    .where(eq(users.id, session.user.id));

  if (schoolId) {
    await withTenant({ schoolId, userId: session.user.id, role: 'super_admin' }, async (tx) => {
      await tx
        .insert(auditLogs)
        .values({ schoolId, userId: session.user.id, action: 'password_changed' });
    });
  }

  return c.json({ ok: true });
});

accountRoutes.get('/sessions', loadSession, async (c) => {
  const session = c.get('session');
  if (!session) return c.json({ error: 'Unauthorized' }, 401);

  const rows = await authDb
    .select({
      id: sessions.id,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
      ipAddress: sessions.ipAddress,
      userAgent: sessions.userAgent,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, session.user.id), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.createdAt))
    .limit(20);

  return c.json(rows.map((row) => ({ ...row, current: row.id === session.session.id })));
});

accountRoutes.delete('/sessions/:id', loadSession, async (c) => {
  const session = c.get('session');
  if (!session) return c.json({ error: 'Unauthorized' }, 401);
  if (c.req.param('id') === session.session.id) {
    return c.json({ error: 'This is your current session. Sign out instead.' }, 400);
  }

  const [row] = await authDb
    .delete(sessions)
    .where(and(eq(sessions.id, c.req.param('id')), eq(sessions.userId, session.user.id)))
    .returning({ id: sessions.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

import { sql } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { db } from '../db/client.js';
import { rlsRole, roleList } from '../lib/roles.js';
import { withTenant } from '../lib/tenant.js';
import type { AppEnv } from '../types.js';

// Endpoints a student or parent may call. Everything else that runs in a
// tenant context is staff-only.
const PORTAL_ALLOWED = [
  /^\/api\/auth(\/|$)/,
  /^\/api\/account(\/|$)/,
  /^\/api\/config$/,
  /^\/api\/me(\/|$)/,
  /^\/api\/announcements\/feed$/,
  /^\/api\/notifications(\/|$)/,
  /^\/api\/attendance\/me$/,
  /^\/api\/results\/me$/,
  /^\/api\/results\/[^/]+\/report$/,
  /^\/api\/fees\/me$/,
  /^\/api\/fees\/invoices\/[^/]+\/pay$/,
  /^\/api\/assignments\/me$/,
  /^\/api\/assignments\/[^/]+\/submit$/,
  /^\/api\/timetable\/me$/,
  /^\/api\/operations\/me$/,
  /^\/api\/support\/me$/,
  /^\/api\/consent\/me$/,
  /^\/api\/consent\/[^/]+\/respond$/,
  /^\/api\/surveys\/me$/,
  /^\/api\/surveys\/[^/]+\/respond$/,
  /^\/api\/conferences\/me$/,
  /^\/api\/conferences\/slots\/[^/]+\/book$/,
  /^\/api\/conferences\/bookings\/[^/]+$/,
  /^\/api\/materials\/me$/,
  /^\/api\/discussions\/me(\/|$)/,
  /^\/api\/quizzes\/me(\/|$)/,
  /^\/api\/cbt\/available$/,
  /^\/api\/cbt\/exams\/[^/]+\/start$/,
  /^\/api\/cbt\/attempts(\/|$)/,
];

export const tenantDb = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get('session');
  const schoolId = c.get('schoolId');

  if (!session || !schoolId) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const roles = roleList(c.get('roles') ?? session.user.role);
  const isPortalOnly = roles.every((role) => role === 'student' || role === 'parent');
  if (isPortalOnly && !PORTAL_ALLOWED.some((pattern) => pattern.test(c.req.path))) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await withTenant(
    {
      schoolId,
      userId: session.user.id,
      role: rlsRole(roles, session.user.role),
    },
    async (tx) => {
      c.set('db', tx);
      await next();
    },
  );
});

export function requireRole(...roles: string[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const current = c.get('roles') ?? c.get('session')?.user.role ?? '';
    if (!roles.some((role) => roleList(current).includes(role))) {
      return c.json({ error: 'Forbidden' }, 403);
    }
    await next();
  });
}

export const platformDb = createMiddleware<AppEnv>(async (c, next) => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.role', 'super_admin', true)`);
    c.set('db', tx);
    await next();
  });
});

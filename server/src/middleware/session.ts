import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { auth, authDb } from '../auth.js';
import { userRoles } from '../db/schema/index.js';
import { roleList } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const loadSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (session) {
    c.set('session', session);
    if (session.user.schoolId) {
      c.set('schoolId', session.user.schoolId);
    }

    // Extra roles are read on the owner connection, like the rest of auth
    // identity, because no tenant context exists yet at this point.
    const extras = session.user.id
      ? await authDb
          .select({ role: userRoles.role })
          .from(userRoles)
          .where(eq(userRoles.userId, session.user.id))
      : [];
    c.set('roles', [...roleList(session.user.role), ...extras.map((row) => row.role)]);
  }

  await next();
});

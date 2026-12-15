import { createMiddleware } from 'hono/factory';
import { auth } from '../auth.js';
import type { AppEnv } from '../types.js';

export const loadSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (session) {
    c.set('session', session);
    if (session.user.schoolId) {
      c.set('schoolId', session.user.schoolId);
    }
  }

  await next();
});

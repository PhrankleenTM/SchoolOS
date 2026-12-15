import { Hono } from 'hono';
import { auth } from '../auth.js';
import { requestContext } from '../request-context.js';
import type { AppEnv } from '../types.js';

export const authRoutes = new Hono<AppEnv>();

authRoutes.on(['GET', 'POST'], '/*', (c) => {
  const context = { schoolId: c.get('schoolId'), role: 'service' };
  return requestContext.run(context, () => auth.handler(c.req.raw));
});

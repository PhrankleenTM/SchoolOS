import { count } from 'drizzle-orm';
import { Hono } from 'hono';
import { students } from '../db/schema/index.js';
import { listChildren } from '../lib/portal.js';
import { rlsRole, roleList } from '../lib/roles.js';
import { withTenant } from '../lib/tenant.js';
import { loadSession } from '../middleware/session.js';
import type { AppEnv } from '../types.js';

export const meRoutes = new Hono<AppEnv>();

meRoutes.use('*', loadSession);

meRoutes.get('/session', (c) => {
  const session = c.get('session');
  if (!session) return c.json(null);
  const roles = roleList(c.get('roles') ?? session.user.role);
  return c.json({ ...session, user: { ...session.user, roles } });
});

meRoutes.get('/', async (c) => {
  const session = c.get('session');
  const schoolId = c.get('schoolId');

  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  if (!schoolId) {
    return c.json({ error: 'School not resolved' }, 400);
  }

  const roles = roleList(c.get('roles') ?? session.user.role);
  const studentCount = await withTenant(
    {
      schoolId,
      userId: session.user.id,
      role: rlsRole(roles, session.user.role),
    },
    async (tx) => {
      const [row] = await tx.select({ value: count() }).from(students);
      return row?.value ?? 0;
    },
  );

  return c.json({
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
      roles,
      regNumber: session.user.regNumber,
    },
    schoolId,
    studentCount,
  });
});

meRoutes.get('/children', async (c) => {
  const session = c.get('session');
  const schoolId = c.get('schoolId');

  if (!session) return c.json({ error: 'Unauthorized' }, 401);
  if (!schoolId) return c.json({ error: 'School not resolved' }, 400);

  const children = await withTenant(
    {
      schoolId,
      userId: session.user.id,
      role: rlsRole(c.get('roles') ?? session.user.role, session.user.role),
    },
    (tx) => listChildren(tx, session.user),
  );

  return c.json({ children });
});

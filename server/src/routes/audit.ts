import { and, count, desc, eq, ilike } from 'drizzle-orm';
import { Hono } from 'hono';
import { auditLogs, users } from '../db/schema/index.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const auditRoutes = new Hono<AppEnv>();

auditRoutes.use('*', loadSession, tenantDb);

auditRoutes.get('/', requireRole(...ADMIN_ROLES), async (c) => {
  const tx = c.get('db');
  const action = c.req.query('action')?.trim();
  const userId = c.req.query('userId');
  const page = Math.max(1, Number(c.req.query('page') ?? 1));
  const pageSize = Math.min(100, Math.max(10, Number(c.req.query('pageSize') ?? 25)));

  const filters = [];
  if (action) filters.push(ilike(auditLogs.action, `%${action}%`));
  if (userId) filters.push(eq(auditLogs.userId, userId));
  const where = filters.length > 0 ? and(...filters) : undefined;

  const rows = await tx
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entity: auditLogs.entity,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
      userId: auditLogs.userId,
      userName: users.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [total] = await tx.select({ value: count() }).from(auditLogs).where(where);

  return c.json({ rows, total: total.value, page, pageSize });
});

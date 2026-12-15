import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { notifications } from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const notificationsRoutes = new Hono<AppEnv>();

notificationsRoutes.use('*', loadSession, tenantDb);

notificationsRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const userId = c.get('session')!.user.id;

  const rows = await tx
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(30);

  const [unread] = await tx
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));

  return c.json({
    rows,
    unread: rows.filter((row) => row.readAt === null).length,
    unreadAll: unread.value,
  });
});

notificationsRoutes.patch('/:id/read', async (c) => {
  const [row] = await c
    .get('db')
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, c.req.param('id')),
        eq(notifications.userId, c.get('session')!.user.id),
      ),
    )
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

notificationsRoutes.post('/read-all', async (c) => {
  const updated = await c
    .get('db')
    .update(notifications)
    .set({ readAt: new Date() })
    .where(eq(notifications.userId, c.get('session')!.user.id))
    .returning({ id: notifications.id });
  return c.json({ updated: updated.length });
});

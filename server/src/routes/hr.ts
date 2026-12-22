import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { staffLeave, users } from '../db/schema/index.js';
import { ADMIN_ROLES, hasRole } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const hrRoutes = new Hono<AppEnv>();

hrRoutes.use('*', loadSession, tenantDb);

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const leaveInput = z.object({
  type: z.enum(['annual', 'sick', 'maternity', 'paternity', 'emergency', 'other']).default('annual'),
  startDate: z.string().regex(datePattern),
  endDate: z.string().regex(datePattern),
  reason: z.string().max(1000).optional(),
});

hrRoutes.get('/leave', async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const isAdmin = hasRole(roles, ADMIN_ROLES);
  const status = c.req.query('status');

  const filters = [];
  if (!isAdmin) filters.push(eq(staffLeave.userId, session.user.id));
  if (status && ['pending', 'approved', 'rejected', 'cancelled'].includes(status)) {
    filters.push(eq(staffLeave.status, status));
  }

  const rows = await c
    .get('db')
    .select({
      id: staffLeave.id,
      userId: staffLeave.userId,
      staffName: users.name,
      type: staffLeave.type,
      startDate: staffLeave.startDate,
      endDate: staffLeave.endDate,
      reason: staffLeave.reason,
      status: staffLeave.status,
      decisionNote: staffLeave.decisionNote,
      decidedAt: staffLeave.decidedAt,
      createdAt: staffLeave.createdAt,
    })
    .from(staffLeave)
    .innerJoin(users, eq(staffLeave.userId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(staffLeave.startDate), desc(staffLeave.createdAt));
  return c.json(rows);
});

hrRoutes.post('/leave', async (c) => {
  const parsed = leaveInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.endDate < parsed.data.startDate) {
    return c.json({ error: 'The end date cannot be before the start date' }, 400);
  }

  const [row] = await c
    .get('db')
    .insert(staffLeave)
    .values({
      schoolId: c.get('schoolId')!,
      userId: c.get('session')!.user.id,
      ...parsed.data,
    })
    .returning();
  return c.json(row, 201);
});

hrRoutes.patch('/leave/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({
      status: z.enum(['approved', 'rejected']),
      decisionNote: z.string().max(1000).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(staffLeave)
    .set({
      status: parsed.data.status,
      decisionNote: parsed.data.decisionNote,
      decidedBy: c.get('session')!.user.id,
      decidedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(staffLeave.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

hrRoutes.delete('/leave/:id', async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const tx = c.get('db');

  const [row] = await tx
    .select()
    .from(staffLeave)
    .where(eq(staffLeave.id, c.req.param('id')))
    .limit(1);
  if (!row) return c.json({ error: 'Not found' }, 404);

  const isAdmin = hasRole(roles, ADMIN_ROLES);
  if (row.userId !== session.user.id && !isAdmin) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  if (row.userId === session.user.id && row.status !== 'pending' && !isAdmin) {
    return c.json({ error: 'Only pending leave can be cancelled' }, 400);
  }

  await tx.delete(staffLeave).where(eq(staffLeave.id, row.id));
  return c.json({ ok: true });
});

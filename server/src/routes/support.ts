import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  behaviourIncidents,
  counsellingSessions,
  healthVisits,
  supportPlans,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';

export const supportRoutes = new Hono<AppEnv>();

supportRoutes.use('*', loadSession, tenantDb);

const behaviourWriter = requireRole(...ADMIN_ROLES, 'teacher', 'counselor');
const healthWriter = requireRole(...ADMIN_ROLES, 'nurse');
const counsellorWriter = requireRole(...ADMIN_ROLES, 'counselor', 'dean_of_studies');

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuid = z.string().uuid();
const date = z.string().regex(datePattern);

const behaviourInput = z.object({
  studentId: uuid,
  type: z.enum(['merit', 'demerit', 'incident']).optional(),
  category: z.string().max(60).optional(),
  points: z.number().int().min(-100).max(100).optional(),
  description: z.string().min(2).max(1000),
  occurredAt: date,
});

const healthInput = z.object({
  studentId: uuid,
  complaint: z.string().min(2).max(500),
  treatment: z.string().max(1000).optional(),
  temperature: z.string().max(20).optional(),
  followUp: z.string().max(500).optional(),
  visitedAt: date,
});

const counsellingInput = z.object({
  studentId: uuid,
  topic: z.string().min(2).max(160),
  notes: z.string().max(2000).optional(),
  followUp: z.string().max(500).optional(),
  sessionAt: date,
});

const planInput = z.object({
  studentId: uuid,
  title: z.string().min(2).max(160),
  category: z.string().max(60).optional(),
  goals: z.string().max(2000).optional(),
  accommodations: z.string().max(2000).optional(),
  startDate: date.optional(),
  reviewDate: date.optional(),
});

supportRoutes.get('/students/:id', async (c) => {
  const tx = c.get('db');
  const studentId = c.req.param('id');
  const [behaviour, health, counselling, plans] = await Promise.all([
    tx
      .select()
      .from(behaviourIncidents)
      .where(eq(behaviourIncidents.studentId, studentId))
      .orderBy(desc(behaviourIncidents.occurredAt)),
    tx
      .select()
      .from(healthVisits)
      .where(eq(healthVisits.studentId, studentId))
      .orderBy(desc(healthVisits.visitedAt)),
    tx
      .select()
      .from(counsellingSessions)
      .where(eq(counsellingSessions.studentId, studentId))
      .orderBy(desc(counsellingSessions.sessionAt)),
    tx
      .select()
      .from(supportPlans)
      .where(eq(supportPlans.studentId, studentId))
      .orderBy(desc(supportPlans.createdAt)),
  ]);
  return c.json({ behaviour, health, counselling, plans });
});

supportRoutes.post('/behaviour', behaviourWriter, async (c) => {
  const parsed = behaviourInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(behaviourIncidents)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      recordedBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

supportRoutes.delete('/behaviour/:id', behaviourWriter, async (c) => {
  const [row] = await c
    .get('db')
    .delete(behaviourIncidents)
    .where(eq(behaviourIncidents.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

supportRoutes.post('/health', healthWriter, async (c) => {
  const parsed = healthInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(healthVisits)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      attendedBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

supportRoutes.delete('/health/:id', healthWriter, async (c) => {
  const [row] = await c
    .get('db')
    .delete(healthVisits)
    .where(eq(healthVisits.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

supportRoutes.post('/counselling', counsellorWriter, async (c) => {
  const parsed = counsellingInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(counsellingSessions)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      counselorId: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

supportRoutes.delete('/counselling/:id', counsellorWriter, async (c) => {
  const [row] = await c
    .get('db')
    .delete(counsellingSessions)
    .where(eq(counsellingSessions.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

supportRoutes.post('/plans', counsellorWriter, async (c) => {
  const parsed = planInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(supportPlans)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      createdBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

supportRoutes.patch('/plans/:id', counsellorWriter, async (c) => {
  const parsed = z
    .object({ status: z.enum(['active', 'review', 'closed']) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .update(supportPlans)
    .set({ status: parsed.data.status })
    .where(eq(supportPlans.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

supportRoutes.delete('/plans/:id', counsellorWriter, async (c) => {
  const [row] = await c
    .get('db')
    .delete(supportPlans)
    .where(eq(supportPlans.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

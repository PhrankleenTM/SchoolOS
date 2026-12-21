import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  behaviourIncidents,
  counsellingSessions,
  healthVisits,
  studentHealthProfiles,
  studentMedications,
  supportPlans,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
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

supportRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);
  const studentId = resolved.child.studentId;

  const [behaviour, visits, plans, counselling, [health], medications] = await Promise.all([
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
      .from(supportPlans)
      .where(eq(supportPlans.studentId, studentId))
      .orderBy(desc(supportPlans.createdAt)),
    tx
      .select({ sessionAt: counsellingSessions.sessionAt })
      .from(counsellingSessions)
      .where(eq(counsellingSessions.studentId, studentId))
      .orderBy(desc(counsellingSessions.sessionAt)),
    tx
      .select()
      .from(studentHealthProfiles)
      .where(eq(studentHealthProfiles.studentId, studentId)),
    tx
      .select()
      .from(studentMedications)
      .where(eq(studentMedications.studentId, studentId))
      .orderBy(desc(studentMedications.createdAt)),
  ]);

  return c.json({
    child: resolved.child,
    behaviour: {
      incidents: behaviour.length,
      points: behaviour.reduce((sum, row) => sum + (row.points ?? 0), 0),
      recent: behaviour.slice(0, 5).map((row) => ({
        id: row.id,
        type: row.type,
        category: row.category,
        points: row.points,
        occurredAt: row.occurredAt,
      })),
    },
    health: {
      medicalAlert: health?.medicalAlert ?? null,
      allergies: health?.allergies ?? null,
      bloodGroup: health?.bloodGroup ?? null,
      emergencyContactName: health?.emergencyContactName ?? null,
      emergencyContactPhone: health?.emergencyContactPhone ?? null,
      activeMedications: medications
        .filter((row) => row.active)
        .map((row) => ({ id: row.id, name: row.name, dosage: row.dosage, frequency: row.frequency })),
      recentVisits: visits.slice(0, 5).map((row) => ({
        id: row.id,
        visitedAt: row.visitedAt,
        complaint: row.complaint,
        treatment: row.treatment,
      })),
    },
    supportPlans: plans
      .filter((row) => row.status !== 'closed')
      .map((row) => ({
        id: row.id,
        title: row.title,
        category: row.category,
        accommodations: row.accommodations,
        reviewDate: row.reviewDate,
        status: row.status,
      })),
    // Counselling notes are private; the family only sees that sessions exist.
    counselling: {
      sessions: counselling.length,
      latestAt: counselling[0]?.sessionAt ?? null,
    },
  });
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

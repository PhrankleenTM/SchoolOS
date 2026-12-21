import { and, count, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  consentForms,
  consentResponses,
  students,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const consentRoutes = new Hono<AppEnv>();

consentRoutes.use('*', loadSession, tenantDb);

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const formInput = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().max(4000).optional(),
  dueDate: z.string().regex(datePattern).optional(),
  active: z.boolean().optional(),
});

const respondInput = z.object({
  response: z.enum(['accepted', 'declined']),
  note: z.string().max(1000).optional(),
});

consentRoutes.get('/', requireRole(...ADMIN_ROLES), async (c) => {
  const tx = c.get('db');
  const forms = await tx.select().from(consentForms).orderBy(desc(consentForms.createdAt));
  const counts = await tx
    .select({
      formId: consentResponses.formId,
      response: consentResponses.response,
      value: count(),
    })
    .from(consentResponses)
    .groupBy(consentResponses.formId, consentResponses.response);

  return c.json(
    forms.map((form) => {
      const mine = counts.filter((row) => row.formId === form.id);
      const accepted = mine.find((row) => row.response === 'accepted')?.value ?? 0;
      const declined = mine.find((row) => row.response === 'declined')?.value ?? 0;
      return { ...form, accepted, declined };
    }),
  );
});

consentRoutes.post('/', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = formInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(consentForms)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      createdBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

consentRoutes.patch('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = formInput.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(consentForms)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(consentForms.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

consentRoutes.delete('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(consentForms)
    .where(eq(consentForms.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

consentRoutes.get('/:id/responses', requireRole(...ADMIN_ROLES), async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: consentResponses.id,
      studentName: users.name,
      regNumber: users.regNumber,
      response: consentResponses.response,
      note: consentResponses.note,
      respondedAt: consentResponses.respondedAt,
    })
    .from(consentResponses)
    .innerJoin(students, eq(consentResponses.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(eq(consentResponses.formId, c.req.param('id')))
    .orderBy(desc(consentResponses.respondedAt));
  return c.json(rows);
});

consentRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);
  const studentId = resolved.child.studentId;

  const forms = await tx
    .select({
      id: consentForms.id,
      title: consentForms.title,
      body: consentForms.body,
      dueDate: consentForms.dueDate,
      response: consentResponses.response,
      note: consentResponses.note,
      respondedAt: consentResponses.respondedAt,
    })
    .from(consentForms)
    .leftJoin(
      consentResponses,
      and(
        eq(consentResponses.formId, consentForms.id),
        eq(consentResponses.studentId, studentId),
      ),
    )
    .where(eq(consentForms.active, true))
    .orderBy(desc(consentForms.createdAt));

  return c.json({ child: resolved.child, forms });
});

consentRoutes.post('/:id/respond', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = respondInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [form] = await tx
    .select({ id: consentForms.id, active: consentForms.active })
    .from(consentForms)
    .where(eq(consentForms.id, c.req.param('id')))
    .limit(1);
  if (!form) return c.json({ error: 'Not found' }, 404);
  if (!form.active) return c.json({ error: 'This form is closed' }, 400);

  const [row] = await tx
    .insert(consentResponses)
    .values({
      schoolId: c.get('schoolId')!,
      formId: form.id,
      studentId: resolved.child.studentId,
      guardianUserId: session.user.id,
      response: parsed.data.response,
      note: parsed.data.note,
      respondedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [consentResponses.formId, consentResponses.studentId],
      set: {
        response: parsed.data.response,
        note: parsed.data.note,
        guardianUserId: session.user.id,
        respondedAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning();
  return c.json(row);
});

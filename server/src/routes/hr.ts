import { and, asc, desc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { staffAppraisals, staffContracts, staffLeave, staffPayroll, users } from '../db/schema/index.js';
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

const contractInput = z.object({
  userId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  startDate: z.string().regex(datePattern),
  endDate: z.string().regex(datePattern).optional(),
  salaryKobo: z.number().int().min(0),
  notes: z.string().max(2000).optional(),
});

hrRoutes.get('/contracts', async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const isAdmin = hasRole(roles, ADMIN_ROLES);

  const rows = await c
    .get('db')
    .select({
      id: staffContracts.id,
      userId: staffContracts.userId,
      staffName: users.name,
      title: staffContracts.title,
      startDate: staffContracts.startDate,
      endDate: staffContracts.endDate,
      salaryKobo: staffContracts.salaryKobo,
      status: staffContracts.status,
      notes: staffContracts.notes,
    })
    .from(staffContracts)
    .innerJoin(users, eq(staffContracts.userId, users.id))
    .where(isAdmin ? undefined : eq(staffContracts.userId, session.user.id))
    .orderBy(desc(staffContracts.startDate));
  return c.json(rows);
});

hrRoutes.post('/contracts', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = contractInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.endDate && parsed.data.endDate < parsed.data.startDate) {
    return c.json({ error: 'The end date cannot be before the start date' }, 400);
  }

  const [row] = await c
    .get('db')
    .insert(staffContracts)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

hrRoutes.patch('/contracts/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({
      title: z.string().trim().min(2).max(120).optional(),
      endDate: z.string().regex(datePattern).nullable().optional(),
      salaryKobo: z.number().int().min(0).optional(),
      status: z.enum(['active', 'ended']).optional(),
      notes: z.string().max(2000).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(staffContracts)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(staffContracts.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

hrRoutes.delete('/contracts/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(staffContracts)
    .where(eq(staffContracts.id, c.req.param('id')))
    .returning({ id: staffContracts.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const periodPattern = /^\d{4}-\d{2}$/;

function periodBounds(period: string) {
  const [year, month] = period.split('-').map(Number);
  const start = `${period}-01`;
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { start, end };
}

hrRoutes.get('/payroll', requireRole(...ADMIN_ROLES), async (c) => {
  const period = c.req.query('period');
  const rows = await c
    .get('db')
    .select({
      id: staffPayroll.id,
      userId: staffPayroll.userId,
      staffName: users.name,
      period: staffPayroll.period,
      grossKobo: staffPayroll.grossKobo,
      deductionsKobo: staffPayroll.deductionsKobo,
      netKobo: staffPayroll.netKobo,
      status: staffPayroll.status,
      paidAt: staffPayroll.paidAt,
    })
    .from(staffPayroll)
    .innerJoin(users, eq(staffPayroll.userId, users.id))
    .where(period ? eq(staffPayroll.period, period) : undefined)
    .orderBy(desc(staffPayroll.period), asc(users.name));
  return c.json(rows);
});

hrRoutes.post('/payroll/generate', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({ period: z.string().regex(periodPattern) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Enter a period like 2026-12' }, 400);

  const { period } = parsed.data;
  const { start, end } = periodBounds(period);
  const tx = c.get('db');
  const schoolId = c.get('schoolId')!;

  const contracts = await tx
    .select()
    .from(staffContracts)
    .where(
      and(
        eq(staffContracts.status, 'active'),
        lte(staffContracts.startDate, end),
        or(isNull(staffContracts.endDate), gte(staffContracts.endDate, start)),
      ),
    )
    .orderBy(desc(staffContracts.startDate));

  const latest = new Map<string, (typeof contracts)[number]>();
  for (const contract of contracts) {
    if (!latest.has(contract.userId)) latest.set(contract.userId, contract);
  }

  let created = 0;
  for (const contract of latest.values()) {
    const [row] = await tx
      .insert(staffPayroll)
      .values({
        schoolId,
        userId: contract.userId,
        period,
        grossKobo: contract.salaryKobo,
        deductionsKobo: 0,
        netKobo: contract.salaryKobo,
      })
      .onConflictDoNothing()
      .returning({ id: staffPayroll.id });
    if (row) created += 1;
  }

  return c.json({ period, created, skipped: latest.size - created });
});

hrRoutes.patch('/payroll/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({
      deductionsKobo: z.number().int().min(0).optional(),
      status: z.enum(['draft', 'paid']).optional(),
      notes: z.string().max(2000).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const [existing] = await tx
    .select()
    .from(staffPayroll)
    .where(eq(staffPayroll.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'Not found' }, 404);

  const deductions = parsed.data.deductionsKobo ?? existing.deductionsKobo;
  const [row] = await tx
    .update(staffPayroll)
    .set({
      ...parsed.data,
      deductionsKobo: deductions,
      netKobo: existing.grossKobo - deductions,
      ...(parsed.data.status === 'paid' ? { paidAt: new Date() } : {}),
      ...(parsed.data.status === 'draft' ? { paidAt: null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(staffPayroll.id, existing.id))
    .returning();
  return c.json(row);
});

hrRoutes.delete('/payroll/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(staffPayroll)
    .where(eq(staffPayroll.id, c.req.param('id')))
    .returning({ id: staffPayroll.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const appraisalInput = z.object({
  userId: z.string().uuid(),
  period: z.string().trim().min(1).max(20),
  rating: z.number().int().min(1).max(5),
  strengths: z.string().max(2000).optional(),
  improvements: z.string().max(2000).optional(),
  goals: z.string().max(2000).optional(),
});

hrRoutes.get('/appraisals', async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const isAdmin = hasRole(roles, ADMIN_ROLES);

  const rows = await c
    .get('db')
    .select({
      id: staffAppraisals.id,
      userId: staffAppraisals.userId,
      staffName: users.name,
      period: staffAppraisals.period,
      rating: staffAppraisals.rating,
      strengths: staffAppraisals.strengths,
      improvements: staffAppraisals.improvements,
      goals: staffAppraisals.goals,
      status: staffAppraisals.status,
      reviewedAt: staffAppraisals.reviewedAt,
    })
    .from(staffAppraisals)
    .innerJoin(users, eq(staffAppraisals.userId, users.id))
    .where(isAdmin ? undefined : eq(staffAppraisals.userId, session.user.id))
    .orderBy(desc(staffAppraisals.period), desc(staffAppraisals.reviewedAt));
  return c.json(rows);
});

hrRoutes.post('/appraisals', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = appraisalInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .insert(staffAppraisals)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      status: 'final',
      reviewerId: c.get('session')!.user.id,
      reviewedAt: new Date(),
    })
    .returning();
  return c.json(row, 201);
});

hrRoutes.patch('/appraisals/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = appraisalInput.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(staffAppraisals)
    .set({
      ...parsed.data,
      reviewerId: c.get('session')!.user.id,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(staffAppraisals.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

hrRoutes.delete('/appraisals/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(staffAppraisals)
    .where(eq(staffAppraisals.id, c.req.param('id')))
    .returning({ id: staffAppraisals.id });
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

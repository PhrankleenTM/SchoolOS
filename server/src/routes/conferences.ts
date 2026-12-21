import { and, asc, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  conferenceBookings,
  conferenceSlots,
  students,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES, TEACHING_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const conferencesRoutes = new Hono<AppEnv>();

conferencesRoutes.use('*', loadSession, tenantDb);

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const slotInput = z.object({
  date: z.string().regex(datePattern),
  startTime: z.string().regex(timePattern),
  endTime: z.string().regex(timePattern),
  location: z.string().max(120).optional(),
  capacity: z.number().int().min(1).max(50).default(1),
  notes: z.string().max(1000).optional(),
});

const today = () => new Date().toISOString().slice(0, 10);

conferencesRoutes.get('/slots', async (c) => {
  const tx = c.get('db');
  const date = c.req.query('date');
  const teacherId = c.req.query('teacherId');

  const filters = [gte(conferenceSlots.date, date ?? today())];
  if (date) filters.push(eq(conferenceSlots.date, date));
  if (teacherId) filters.push(eq(conferenceSlots.teacherId, teacherId));

  const rows = await tx
    .select({
      id: conferenceSlots.id,
      date: conferenceSlots.date,
      startTime: conferenceSlots.startTime,
      endTime: conferenceSlots.endTime,
      location: conferenceSlots.location,
      capacity: conferenceSlots.capacity,
      notes: conferenceSlots.notes,
      teacherId: conferenceSlots.teacherId,
      teacherName: users.name,
    })
    .from(conferenceSlots)
    .leftJoin(users, eq(conferenceSlots.teacherId, users.id))
    .where(and(...filters))
    .orderBy(asc(conferenceSlots.date), asc(conferenceSlots.startTime));

  const bookings = await tx
    .select({ slotId: conferenceBookings.slotId, status: conferenceBookings.status })
    .from(conferenceBookings);

  return c.json(
    rows.map((row) => ({
      ...row,
      booked: bookings.filter(
        (booking) => booking.slotId === row.id && booking.status === 'booked',
      ).length,
    })),
  );
});

conferencesRoutes.post('/slots', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = slotInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  if (parsed.data.startTime >= parsed.data.endTime) {
    return c.json({ error: 'End time must be after start time' }, 400);
  }

  const [row] = await c
    .get('db')
    .insert(conferenceSlots)
    .values({
      schoolId: c.get('schoolId')!,
      teacherId: c.get('session')!.user.id,
      ...parsed.data,
    })
    .returning();
  return c.json(row, 201);
});

conferencesRoutes.delete('/slots/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const [slot] = await tx
    .select()
    .from(conferenceSlots)
    .where(eq(conferenceSlots.id, c.req.param('id')))
    .limit(1);
  if (!slot) return c.json({ error: 'Not found' }, 404);

  const isAdmin = (ADMIN_ROLES as string[]).some((role) => roles.includes(role));
  if (slot.teacherId !== session.user.id && !isAdmin) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await tx.delete(conferenceSlots).where(eq(conferenceSlots.id, slot.id));
  return c.json({ ok: true });
});

conferencesRoutes.get('/slots/:id/bookings', requireRole(...TEACHING_ROLES), async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: conferenceBookings.id,
      studentName: users.name,
      regNumber: users.regNumber,
      status: conferenceBookings.status,
      note: conferenceBookings.note,
      bookedAt: conferenceBookings.bookedAt,
    })
    .from(conferenceBookings)
    .innerJoin(students, eq(conferenceBookings.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .where(eq(conferenceBookings.slotId, c.req.param('id')))
    .orderBy(asc(conferenceBookings.bookedAt));
  return c.json(rows);
});

conferencesRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const slots = await tx
    .select({
      id: conferenceSlots.id,
      date: conferenceSlots.date,
      startTime: conferenceSlots.startTime,
      endTime: conferenceSlots.endTime,
      location: conferenceSlots.location,
      capacity: conferenceSlots.capacity,
      teacherName: users.name,
    })
    .from(conferenceSlots)
    .leftJoin(users, eq(conferenceSlots.teacherId, users.id))
    .where(gte(conferenceSlots.date, today()))
    .orderBy(asc(conferenceSlots.date), asc(conferenceSlots.startTime));

  const bookings = await tx
    .select()
    .from(conferenceBookings)
    .where(eq(conferenceBookings.studentId, resolved.child.studentId));

  return c.json({
    child: resolved.child,
    slots: slots.map((slot) => {
      const mine = bookings.find(
        (booking) => booking.slotId === slot.id && booking.status === 'booked',
      );
      const taken = bookings.filter(
        (booking) => booking.slotId === slot.id && booking.status === 'booked',
      ).length;
      return {
        ...slot,
        booked: taken,
        myBookingId: mine?.id ?? null,
        remaining: Math.max(0, slot.capacity - taken),
      };
    }),
  });
});

conferencesRoutes.post('/slots/:id/book', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = z
    .object({ note: z.string().max(1000).optional() })
    .safeParse(await c.req.json().catch(() => ({ note: undefined })));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [slot] = await tx
    .select()
    .from(conferenceSlots)
    .where(eq(conferenceSlots.id, c.req.param('id')))
    .limit(1);
  if (!slot) return c.json({ error: 'Not found' }, 404);
  if (slot.date < today()) return c.json({ error: 'This slot has passed' }, 400);

  const existing = await tx
    .select({ id: conferenceBookings.id })
    .from(conferenceBookings)
    .where(eq(conferenceBookings.slotId, slot.id));
  if (existing.length >= slot.capacity) {
    return c.json({ error: 'This slot is full' }, 409);
  }

  const [row] = await tx
    .insert(conferenceBookings)
    .values({
      schoolId: c.get('schoolId')!,
      slotId: slot.id,
      studentId: resolved.child.studentId,
      guardianUserId: session.user.id,
      note: parsed.data.note,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) return c.json({ error: 'You already booked this slot' }, 409);
  return c.json(row, 201);
});

conferencesRoutes.delete('/bookings/:id', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [booking] = await tx
    .select()
    .from(conferenceBookings)
    .where(eq(conferenceBookings.id, c.req.param('id')))
    .limit(1);
  if (!booking) return c.json({ error: 'Not found' }, 404);

  const roles = c.get('roles') ?? session.user.role ?? '';
  const isStaff = (ADMIN_ROLES as string[]).some((role) => roles.includes(role));
  if (booking.studentId !== resolved.child.studentId && !isStaff) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  await tx.delete(conferenceBookings).where(eq(conferenceBookings.id, booking.id));
  return c.json({ ok: true });
});

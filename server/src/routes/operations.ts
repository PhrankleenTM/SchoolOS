import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  hostelAllocations,
  hostelRooms,
  hostels,
  inventoryItems,
  inventoryMovements,
  libraryBooks,
  libraryLoans,
  schools,
  students,
  terms,
  transportAssignments,
  transportRoutes,
  transportStops,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
import { schoolDate } from '../lib/date.js';
import { requireFeature } from '../lib/features.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import type { AppEnv } from '../types.js';
import type { TenantDb } from '../lib/tenant.js';

export const operationsRoutes = new Hono<AppEnv>();

operationsRoutes.use('*', loadSession, tenantDb);
operationsRoutes.use('*', requireFeature('operations'));

const admin = requireRole(...ADMIN_ROLES);
const libraryManager = requireRole(...ADMIN_ROLES, 'librarian');

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

async function currentTermId(tx: TenantDb): Promise<string | undefined> {
  const [term] = await tx
    .select({ id: terms.id })
    .from(terms)
    .where(eq(terms.isCurrent, true))
    .limit(1);
  return term?.id;
}

async function fineRate(tx: TenantDb): Promise<number> {
  const [school] = await tx.select({ settings: schools.settings }).from(schools).limit(1);
  return (
    (school?.settings as { libraryFinePerDayKobo?: number } | undefined)
      ?.libraryFinePerDayKobo ?? 0
  );
}

function overdueDays(dueAt: string): number {
  return Math.max(0, Math.floor((Date.parse(schoolDate()) - Date.parse(dueAt)) / 86_400_000));
}

/* ------------------------------- Library ------------------------------- */

const bookInput = z.object({
  title: z.string().min(1).max(160),
  author: z.string().max(120).optional(),
  isbn: z.string().max(40).optional(),
  category: z.string().max(60).optional(),
  copies: z.number().int().positive().max(1000).optional(),
});

operationsRoutes.get('/library/books', async (c) => {
  const tx = c.get('db');
  const books = await tx.select().from(libraryBooks).orderBy(asc(libraryBooks.title));
  const active = await tx
    .select({ bookId: libraryLoans.bookId })
    .from(libraryLoans)
    .where(isNull(libraryLoans.returnedAt));
  return c.json(
    books.map((book) => ({
      ...book,
      onLoan: active.filter((loan) => loan.bookId === book.id).length,
    })),
  );
});

operationsRoutes.post('/library/books', libraryManager, async (c) => {
  const parsed = bookInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(libraryBooks)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.delete('/library/books/:id', libraryManager, async (c) => {
  const [row] = await c
    .get('db')
    .delete(libraryBooks)
    .where(eq(libraryBooks.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

const loanInput = z.object({
  bookId: z.string().uuid(),
  studentId: z.string().uuid(),
  dueAt: z.string().regex(datePattern),
});

operationsRoutes.get('/library/loans', async (c) => {
  const tx = c.get('db');
  const rows = await tx
    .select({
      id: libraryLoans.id,
      bookId: libraryLoans.bookId,
      bookTitle: libraryBooks.title,
      studentId: libraryLoans.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      borrowedAt: libraryLoans.borrowedAt,
      dueAt: libraryLoans.dueAt,
      returnedAt: libraryLoans.returnedAt,
      fineKobo: libraryLoans.fineKobo,
    })
    .from(libraryLoans)
    .innerJoin(libraryBooks, eq(libraryLoans.bookId, libraryBooks.id))
    .innerJoin(students, eq(libraryLoans.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .orderBy(desc(libraryLoans.createdAt));

  const rate = await fineRate(tx);
  return c.json(
    rows.map((row) => {
      const days = row.returnedAt ? 0 : overdueDays(row.dueAt);
      return { ...row, overdueDays: days, estimatedFineKobo: days * rate };
    }),
  );
});

operationsRoutes.post('/library/loans', libraryManager, async (c) => {
  const parsed = loanInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const [book] = await tx
    .select()
    .from(libraryBooks)
    .where(eq(libraryBooks.id, parsed.data.bookId))
    .limit(1);
  if (!book) return c.json({ error: 'Book not found' }, 404);

  const [active] = await tx
    .select({ value: count() })
    .from(libraryLoans)
    .where(and(eq(libraryLoans.bookId, book.id), isNull(libraryLoans.returnedAt)));
  if (active.value >= book.copies) {
    return c.json({ error: 'All copies of this book are out' }, 400);
  }

  const [row] = await tx
    .insert(libraryLoans)
    .values({
      schoolId: c.get('schoolId')!,
      bookId: book.id,
      studentId: parsed.data.studentId,
      borrowedAt: schoolDate(),
      dueAt: parsed.data.dueAt,
      createdBy: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.patch('/library/loans/:id/return', libraryManager, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { fineKobo?: number } | null;
  const tx = c.get('db');
  const [loan] = await tx
    .select()
    .from(libraryLoans)
    .where(and(eq(libraryLoans.id, c.req.param('id')), isNull(libraryLoans.returnedAt)))
    .limit(1);
  if (!loan) return c.json({ error: 'Loan not found or already returned' }, 404);

  const rate = await fineRate(tx);
  const fineKobo = body?.fineKobo ?? overdueDays(loan.dueAt) * rate;

  const [row] = await tx
    .update(libraryLoans)
    .set({ returnedAt: new Date(), fineKobo })
    .where(eq(libraryLoans.id, loan.id))
    .returning();
  return c.json(row);
});

/* ------------------------------ Transport ------------------------------ */

const routeInput = z.object({
  name: z.string().min(1).max(120),
  fareKobo: z.number().int().min(0).optional(),
  driverName: z.string().max(120).optional(),
  driverPhone: z.string().max(40).optional(),
});

operationsRoutes.get('/transport/routes', async (c) => {
  const tx = c.get('db');
  const routes = await tx.select().from(transportRoutes).orderBy(asc(transportRoutes.name));
  const stops = await tx.select().from(transportStops).orderBy(asc(transportStops.orderIndex));
  const assigned = await tx
    .select({ routeId: transportAssignments.routeId })
    .from(transportAssignments);
  return c.json(
    routes.map((route) => ({
      ...route,
      stops: stops.filter((stop) => stop.routeId === route.id),
      assigned: assigned.filter((row) => row.routeId === route.id).length,
    })),
  );
});

operationsRoutes.post('/transport/routes', admin, async (c) => {
  const parsed = routeInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  try {
    const [row] = await c
      .get('db')
      .insert(transportRoutes)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: 'A route with that name already exists' }, 409);
  }
});

operationsRoutes.delete('/transport/routes/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(transportRoutes)
    .where(eq(transportRoutes.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.post('/transport/stops', admin, async (c) => {
  const parsed = z
    .object({
      routeId: z.string().uuid(),
      name: z.string().min(1).max(120),
      orderIndex: z.number().int().min(0).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(transportStops)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.delete('/transport/stops/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(transportStops)
    .where(eq(transportStops.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.get('/transport/assignments', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: transportAssignments.id,
      studentId: transportAssignments.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      routeId: transportAssignments.routeId,
      routeName: transportRoutes.name,
      stopId: transportAssignments.stopId,
      stopName: transportStops.name,
      termId: transportAssignments.termId,
    })
    .from(transportAssignments)
    .innerJoin(students, eq(transportAssignments.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(transportRoutes, eq(transportAssignments.routeId, transportRoutes.id))
    .leftJoin(transportStops, eq(transportAssignments.stopId, transportStops.id))
    .orderBy(asc(users.name));
  return c.json(rows);
});

operationsRoutes.post('/transport/assignments', admin, async (c) => {
  const parsed = z
    .object({
      studentId: z.string().uuid(),
      routeId: z.string().uuid(),
      stopId: z.string().uuid().optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const termId = await currentTermId(tx);
  if (!termId) return c.json({ error: 'There is no current term' }, 400);

  try {
    const [row] = await tx
      .insert(transportAssignments)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data, termId })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: 'This student already has transport this term' }, 409);
  }
});

operationsRoutes.delete('/transport/assignments/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(transportAssignments)
    .where(eq(transportAssignments.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

/* -------------------------------- Hostel -------------------------------- */

const hostelInput = z.object({
  name: z.string().min(1).max(120),
  gender: z.string().max(20).optional(),
});

operationsRoutes.get('/hostel/hostels', async (c) => {
  const tx = c.get('db');
  const hostelRows = await tx.select().from(hostels).orderBy(asc(hostels.name));
  const rooms = await tx.select().from(hostelRooms).orderBy(asc(hostelRooms.name));
  const allocations = await tx
    .select({ roomId: hostelAllocations.roomId })
    .from(hostelAllocations);
  return c.json(
    hostelRows.map((hostel) => ({
      ...hostel,
      rooms: rooms
        .filter((room) => room.hostelId === hostel.id)
        .map((room) => ({
          ...room,
          occupied: allocations.filter((row) => row.roomId === room.id).length,
        })),
    })),
  );
});

operationsRoutes.post('/hostel/hostels', admin, async (c) => {
  const parsed = hostelInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(hostels)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.delete('/hostel/hostels/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(hostels)
    .where(eq(hostels.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.post('/hostel/rooms', admin, async (c) => {
  const parsed = z
    .object({
      hostelId: z.string().uuid(),
      name: z.string().min(1).max(60),
      capacity: z.number().int().positive().max(50).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(hostelRooms)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.delete('/hostel/rooms/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(hostelRooms)
    .where(eq(hostelRooms.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.get('/hostel/allocations', async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: hostelAllocations.id,
      studentId: hostelAllocations.studentId,
      studentName: users.name,
      regNumber: users.regNumber,
      roomId: hostelAllocations.roomId,
      roomName: hostelRooms.name,
      hostelName: hostels.name,
      bedNumber: hostelAllocations.bedNumber,
      termId: hostelAllocations.termId,
    })
    .from(hostelAllocations)
    .innerJoin(students, eq(hostelAllocations.studentId, students.id))
    .innerJoin(users, eq(students.userId, users.id))
    .innerJoin(hostelRooms, eq(hostelAllocations.roomId, hostelRooms.id))
    .innerJoin(hostels, eq(hostelRooms.hostelId, hostels.id))
    .orderBy(asc(users.name));
  return c.json(rows);
});

operationsRoutes.post('/hostel/allocations', admin, async (c) => {
  const parsed = z
    .object({
      studentId: z.string().uuid(),
      roomId: z.string().uuid(),
      bedNumber: z.string().max(20).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const termId = await currentTermId(tx);
  if (!termId) return c.json({ error: 'There is no current term' }, 400);

  const [room] = await tx
    .select()
    .from(hostelRooms)
    .where(eq(hostelRooms.id, parsed.data.roomId))
    .limit(1);
  if (!room) return c.json({ error: 'Room not found' }, 404);
  const [occupied] = await tx
    .select({ value: count() })
    .from(hostelAllocations)
    .where(eq(hostelAllocations.roomId, room.id));
  if (occupied.value >= room.capacity) {
    return c.json({ error: 'This room is full' }, 400);
  }

  try {
    const [row] = await tx
      .insert(hostelAllocations)
      .values({ schoolId: c.get('schoolId')!, ...parsed.data, termId })
      .returning();
    return c.json(row, 201);
  } catch {
    return c.json({ error: 'This student already has a bed this term' }, 409);
  }
});

operationsRoutes.delete('/hostel/allocations/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(hostelAllocations)
    .where(eq(hostelAllocations.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);
  const studentId = resolved.child.studentId;

  const [transport] = await tx
    .select({
      routeName: transportRoutes.name,
      driverName: transportRoutes.driverName,
      driverPhone: transportRoutes.driverPhone,
      fareKobo: transportRoutes.fareKobo,
      stopName: transportStops.name,
    })
    .from(transportAssignments)
    .innerJoin(transportRoutes, eq(transportAssignments.routeId, transportRoutes.id))
    .leftJoin(transportStops, eq(transportAssignments.stopId, transportStops.id))
    .where(eq(transportAssignments.studentId, studentId))
    .limit(1);

  const [hostel] = await tx
    .select({
      hostelName: hostels.name,
      roomName: hostelRooms.name,
      bedNumber: hostelAllocations.bedNumber,
    })
    .from(hostelAllocations)
    .innerJoin(hostelRooms, eq(hostelAllocations.roomId, hostelRooms.id))
    .innerJoin(hostels, eq(hostelRooms.hostelId, hostels.id))
    .where(eq(hostelAllocations.studentId, studentId))
    .limit(1);

  const loans = await tx
    .select({
      id: libraryLoans.id,
      bookTitle: libraryBooks.title,
      borrowedAt: libraryLoans.borrowedAt,
      dueAt: libraryLoans.dueAt,
    })
    .from(libraryLoans)
    .innerJoin(libraryBooks, eq(libraryLoans.bookId, libraryBooks.id))
    .where(and(eq(libraryLoans.studentId, studentId), isNull(libraryLoans.returnedAt)))
    .orderBy(desc(libraryLoans.borrowedAt));

  return c.json({
    child: resolved.child,
    transport: transport ?? null,
    hostel: hostel ?? null,
    loans,
  });
});

/* ------------------------------ Inventory ------------------------------ */

const itemInput = z.object({
  name: z.string().min(1).max(120),
  category: z.string().max(60).optional(),
  quantity: z.number().int().min(0).optional(),
  unit: z.string().max(20).optional(),
  reorderLevel: z.number().int().min(0).optional(),
});

operationsRoutes.get('/inventory/items', async (c) => {
  const rows = await c.get('db').select().from(inventoryItems).orderBy(asc(inventoryItems.name));
  return c.json(rows);
});

operationsRoutes.post('/inventory/items', admin, async (c) => {
  const parsed = itemInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);
  const [row] = await c
    .get('db')
    .insert(inventoryItems)
    .values({ schoolId: c.get('schoolId')!, ...parsed.data })
    .returning();
  return c.json(row, 201);
});

operationsRoutes.delete('/inventory/items/:id', admin, async (c) => {
  const [row] = await c
    .get('db')
    .delete(inventoryItems)
    .where(eq(inventoryItems.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

operationsRoutes.get('/inventory/movements', async (c) => {
  const itemId = c.req.query('itemId');
  const rows = await c
    .get('db')
    .select({
      id: inventoryMovements.id,
      itemId: inventoryMovements.itemId,
      itemName: inventoryItems.name,
      type: inventoryMovements.type,
      quantity: inventoryMovements.quantity,
      reason: inventoryMovements.reason,
      movedByName: users.name,
      createdAt: inventoryMovements.createdAt,
    })
    .from(inventoryMovements)
    .innerJoin(inventoryItems, eq(inventoryMovements.itemId, inventoryItems.id))
    .leftJoin(users, eq(inventoryMovements.movedBy, users.id))
    .where(itemId ? eq(inventoryMovements.itemId, itemId) : undefined)
    .orderBy(desc(inventoryMovements.createdAt))
    .limit(100);
  return c.json(rows);
});

operationsRoutes.post('/inventory/items/:id/movements', admin, async (c) => {
  const parsed = z
    .object({
      type: z.enum(['in', 'out', 'adjust']),
      quantity: z.number().int().positive(),
      reason: z.string().max(200).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const [item] = await tx
    .select()
    .from(inventoryItems)
    .where(eq(inventoryItems.id, c.req.param('id')))
    .limit(1);
  if (!item) return c.json({ error: 'Item not found' }, 404);

  const nextQuantity =
    parsed.data.type === 'in'
      ? item.quantity + parsed.data.quantity
      : parsed.data.type === 'out'
        ? item.quantity - parsed.data.quantity
        : parsed.data.quantity;
  if (nextQuantity < 0) {
    return c.json({ error: 'Not enough stock for that movement' }, 400);
  }

  const [movement] = await tx
    .insert(inventoryMovements)
    .values({
      schoolId: c.get('schoolId')!,
      itemId: item.id,
      type: parsed.data.type,
      quantity: parsed.data.quantity,
      reason: parsed.data.reason,
      movedBy: c.get('session')!.user.id,
    })
    .returning();

  const [updated] = await tx
    .update(inventoryItems)
    .set({ quantity: nextQuantity })
    .where(eq(inventoryItems.id, item.id))
    .returning();

  return c.json({ movement, item: updated }, 201);
});

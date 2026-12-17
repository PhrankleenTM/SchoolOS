import {
  bigint,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { students } from './people.js';
import { schoolIdColumn, terms } from './school.js';

export const libraryBooks = pgTable(
  'library_books',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    author: text('author'),
    isbn: text('isbn'),
    category: text('category'),
    copies: integer('copies').notNull().default(1),
    ...timestamps(),
  },
  (t) => [index('library_books_school_idx').on(t.schoolId)],
);

export const libraryLoans = pgTable(
  'library_loans',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    bookId: uuid('book_id')
      .notNull()
      .references(() => libraryBooks.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    borrowedAt: date('borrowed_at').notNull(),
    dueAt: date('due_at').notNull(),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    fineKobo: bigint('fine_kobo', { mode: 'number' }).notNull().default(0),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    index('library_loans_book_idx').on(t.bookId),
    index('library_loans_student_idx').on(t.studentId),
  ],
);

export const transportRoutes = pgTable(
  'transport_routes',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    fareKobo: bigint('fare_kobo', { mode: 'number' }).notNull().default(0),
    driverName: text('driver_name'),
    driverPhone: text('driver_phone'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('transport_routes_school_name_idx').on(t.schoolId, t.name)],
);

export const transportStops = pgTable('transport_stops', {
  id: idColumn(),
  schoolId: schoolIdColumn(),
  routeId: uuid('route_id')
    .notNull()
    .references(() => transportRoutes.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  ...timestamps(),
});

export const transportAssignments = pgTable(
  'transport_assignments',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    routeId: uuid('route_id')
      .notNull()
      .references(() => transportRoutes.id, { onDelete: 'cascade' }),
    stopId: uuid('stop_id').references(() => transportStops.id, { onDelete: 'set null' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [uniqueIndex('transport_assignments_student_term_idx').on(t.studentId, t.termId)],
);

export const hostels = pgTable('hostels', {
  id: idColumn(),
  schoolId: schoolIdColumn(),
  name: text('name').notNull(),
  gender: text('gender'),
  ...timestamps(),
});

export const hostelRooms = pgTable('hostel_rooms', {
  id: idColumn(),
  schoolId: schoolIdColumn(),
  hostelId: uuid('hostel_id')
    .notNull()
    .references(() => hostels.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull().default(4),
  ...timestamps(),
});

export const hostelAllocations = pgTable(
  'hostel_allocations',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => hostelRooms.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    bedNumber: text('bed_number'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('hostel_allocations_student_term_idx').on(t.studentId, t.termId)],
);

export const inventoryItems = pgTable('inventory_items', {
  id: idColumn(),
  schoolId: schoolIdColumn(),
  name: text('name').notNull(),
  category: text('category'),
  quantity: integer('quantity').notNull().default(0),
  unit: text('unit'),
  reorderLevel: integer('reorder_level').notNull().default(0),
  ...timestamps(),
});

export const inventoryMovements = pgTable('inventory_movements', {
  id: idColumn(),
  schoolId: schoolIdColumn(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => inventoryItems.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  quantity: integer('quantity').notNull(),
  reason: text('reason'),
  movedBy: uuid('moved_by').references(() => users.id, { onDelete: 'set null' }),
  ...timestamps(),
});

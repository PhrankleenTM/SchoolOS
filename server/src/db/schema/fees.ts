import {
  bigint,
  boolean,
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import {
  discountType,
  invoiceStatus,
  paymentStatus,
  providerMode,
} from './enums.js';
import { students } from './people.js';
import { schools, schoolIdColumn, terms } from './school.js';

export const feeStructures = pgTable(
  'fee_structures',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classLevelId: uuid('class_level_id').notNull(),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    ...timestamps(),
  },
  (t) => [index('fee_structures_school_term_idx').on(t.schoolId, t.termId)],
);

export const feeItems = pgTable(
  'fee_items',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    feeStructureId: uuid('fee_structure_id')
      .notNull()
      .references(() => feeStructures.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    isOptional: boolean('is_optional').notNull().default(false),
    ...timestamps(),
  },
  (t) => [index('fee_items_structure_idx').on(t.feeStructureId)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull(),
    totalKobo: bigint('total_kobo', { mode: 'number' }).notNull(),
    paidKobo: bigint('paid_kobo', { mode: 'number' }).notNull().default(0),
    balanceKobo: bigint('balance_kobo', { mode: 'number' }).notNull(),
    status: invoiceStatus('status').notNull().default('unpaid'),
    dueDate: date('due_date'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('invoices_school_number_idx').on(t.schoolId, t.invoiceNumber),
    index('invoices_student_term_idx').on(t.studentId, t.termId),
  ],
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    description: text('description').notNull(),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    ...timestamps(),
  },
  (t) => [index('invoice_items_invoice_idx').on(t.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    method: text('method'),
    provider: text('provider'),
    providerReference: text('provider_reference'),
    internalReference: text('internal_reference').notNull(),
    status: paymentStatus('status').notNull().default('pending'),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>().notNull().default({}),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('payments_internal_ref_idx').on(t.schoolId, t.internalReference),
    index('payments_invoice_idx').on(t.invoiceId),
  ],
);

export const paymentProviderConfigs = pgTable(
  'payment_provider_configs',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    provider: text('provider').notNull(),
    enabled: boolean('enabled').notNull().default(false),
    isDefault: boolean('is_default').notNull().default(false),
    mode: providerMode('mode').notNull().default('test'),
    encryptedKeys: text('encrypted_keys'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('payment_provider_school_provider_idx').on(t.schoolId, t.provider)],
);

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: idColumn(),
    schoolId: uuid('school_id').references(() => schools.id, { onDelete: 'set null' }),
    provider: text('provider').notNull(),
    eventId: text('event_id').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    processed: boolean('processed').notNull().default(false),
    ...timestamps(),
  },
  (t) => [uniqueIndex('webhook_events_provider_event_idx').on(t.provider, t.eventId)],
);

export const receipts = pgTable(
  'receipts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    receiptNumber: text('receipt_number').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('receipts_school_number_idx').on(t.schoolId, t.receiptNumber)],
);

export const expenses = pgTable(
  'expenses',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    category: text('category'),
    amountKobo: bigint('amount_kobo', { mode: 'number' }).notNull(),
    spentAt: date('spent_at').notNull(),
    notes: text('notes'),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('expenses_school_date_idx').on(t.schoolId, t.spentAt)],
);

export const discounts = pgTable(  'discounts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: discountType('type').notNull(),
    value: bigint('value', { mode: 'number' }).notNull(),
    ...timestamps(),
  },
  (t) => [index('discounts_student_term_idx').on(t.studentId, t.termId)],
);

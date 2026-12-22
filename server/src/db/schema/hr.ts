import { bigint, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { schoolIdColumn } from './school.js';

export const staffLeave = pgTable(
  'staff_leave',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull().default('annual'),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    reason: text('reason'),
    status: text('status').notNull().default('pending'),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    ...timestamps(),
  },
  (t) => [index('staff_leave_school_user_idx').on(t.schoolId, t.userId)],
);

export const staffContracts = pgTable(
  'staff_contracts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date'),
    salaryKobo: bigint('salary_kobo', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('active'),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('staff_contracts_user_idx').on(t.userId)],
);

export const staffPayroll = pgTable(
  'staff_payroll',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    period: text('period').notNull(),
    grossKobo: bigint('gross_kobo', { mode: 'number' }).notNull().default(0),
    deductionsKobo: bigint('deductions_kobo', { mode: 'number' }).notNull().default(0),
    netKobo: bigint('net_kobo', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('draft'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('staff_payroll_period_user_idx').on(t.period, t.userId)],
);

export const staffAppraisals = pgTable(
  'staff_appraisals',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    period: text('period').notNull(),
    rating: integer('rating').notNull().default(3),
    strengths: text('strengths'),
    improvements: text('improvements'),
    goals: text('goals'),
    status: text('status').notNull().default('draft'),
    reviewerId: uuid('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('staff_appraisals_user_idx').on(t.userId)],
);

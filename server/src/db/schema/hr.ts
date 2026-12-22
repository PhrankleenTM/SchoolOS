import { date, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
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

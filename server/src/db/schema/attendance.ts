import { date, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { attendanceStatus } from './enums.js';
import { schoolIdColumn } from './school.js';
import { students } from './people.js';
import { classes } from './school.js';

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    period: text('period'),
    status: attendanceStatus('status').notNull(),
    markedBy: uuid('marked_by').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('attendance_student_date_period_idx').on(t.studentId, t.date, t.period),
    index('attendance_school_date_idx').on(t.schoolId, t.date),
  ],
);

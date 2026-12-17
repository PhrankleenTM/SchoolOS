import { date, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { students } from './people.js';
import { schoolIdColumn } from './school.js';

export const behaviourIncidents = pgTable(
  'behaviour_incidents',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    type: text('type').notNull().default('incident'),
    category: text('category'),
    points: integer('points').notNull().default(0),
    description: text('description').notNull(),
    occurredAt: date('occurred_at').notNull(),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('behaviour_incidents_student_idx').on(t.studentId)],
);

export const healthVisits = pgTable(
  'health_visits',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    complaint: text('complaint').notNull(),
    treatment: text('treatment'),
    temperature: text('temperature'),
    followUp: text('follow_up'),
    visitedAt: date('visited_at').notNull(),
    attendedBy: uuid('attended_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('health_visits_student_idx').on(t.studentId)],
);

export const counsellingSessions = pgTable(
  'counselling_sessions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    counselorId: uuid('counselor_id').references(() => users.id, { onDelete: 'set null' }),
    topic: text('topic').notNull(),
    notes: text('notes'),
    followUp: text('follow_up'),
    sessionAt: date('session_at').notNull(),
    ...timestamps(),
  },
  (t) => [index('counselling_sessions_student_idx').on(t.studentId)],
);

export const supportPlans = pgTable(
  'support_plans',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category'),
    goals: text('goals'),
    accommodations: text('accommodations'),
    status: text('status').notNull().default('active'),
    startDate: date('start_date'),
    reviewDate: date('review_date'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('support_plans_student_idx').on(t.studentId)],
);

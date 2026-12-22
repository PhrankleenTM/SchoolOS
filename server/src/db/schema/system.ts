import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { announcementAudience } from './enums.js';
import { students } from './people.js';
import { classes, schoolIdColumn, subjects, terms } from './school.js';

export const announcements = pgTable(
  'announcements',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audience: announcementAudience('audience').notNull().default('all'),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('announcements_school_idx').on(t.schoolId)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body'),
    channel: text('channel').notNull().default('in_app'),
    readAt: timestamp('read_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('notifications_user_idx').on(t.userId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: uuid('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address'),
    ...timestamps(),
  },
  (t) => [index('audit_logs_school_idx').on(t.schoolId)],
);

export const messageTemplates = pgTable(
  'message_templates',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    channel: text('channel').notNull().default('sms'),
    subject: text('subject'),
    body: text('body').notNull(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('message_templates_school_name_idx').on(t.schoolId, t.name)],
);

export const messageLog = pgTable(
  'message_log',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    channel: text('channel').notNull(),
    recipient: text('recipient').notNull(),
    recipientName: text('recipient_name'),
    subject: text('subject'),
    body: text('body').notNull(),
    status: text('status').notNull().default('queued'),
    provider: text('provider'),
    providerReference: text('provider_reference'),
    error: text('error'),
    sentBy: uuid('sent_by').references(() => users.id, { onDelete: 'set null' }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('message_log_school_idx').on(t.schoolId, t.createdAt)],
);

export const timetableSlots = pgTable(  'timetable_slots',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    dayOfWeek: text('day_of_week').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    ...timestamps(),
  },
  (t) => [index('timetable_slots_class_idx').on(t.classId)],
);

export const consentForms = pgTable(
  'consent_forms',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    body: text('body'),
    dueDate: date('due_date'),
    active: boolean('active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('consent_forms_school_idx').on(t.schoolId)],
);

export const consentResponses = pgTable(
  'consent_responses',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    formId: uuid('form_id')
      .notNull()
      .references(() => consentForms.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianUserId: uuid('guardian_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    response: text('response').notNull(),
    note: text('note'),
    respondedAt: timestamp('responded_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('consent_responses_pair_idx').on(t.formId, t.studentId)],
);

export const surveys = pgTable(
  'surveys',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    description: text('description'),
    audience: text('audience').notNull().default('parents'),
    dueDate: date('due_date'),
    active: boolean('active').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('surveys_school_idx').on(t.schoolId)],
);

export const surveyQuestions = pgTable(
  'survey_questions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    surveyId: uuid('survey_id')
      .notNull()
      .references(() => surveys.id, { onDelete: 'cascade' }),
    prompt: text('prompt').notNull(),
    type: text('type').notNull().default('text'),
    options: jsonb('options').$type<string[]>().notNull().default([]),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('survey_questions_survey_idx').on(t.surveyId)],
);

export const surveyResponses = pgTable(
  'survey_responses',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    surveyId: uuid('survey_id')
      .notNull()
      .references(() => surveys.id, { onDelete: 'cascade' }),
    respondentUserId: uuid('respondent_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    answers: jsonb('answers')
      .$type<{ questionId: string; value: string }[]>()
      .notNull()
      .default([]),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('survey_responses_user_idx').on(t.surveyId, t.respondentUserId)],
);

export const conferenceSlots = pgTable(
  'conference_slots',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }),
    date: date('date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    location: text('location'),
    capacity: integer('capacity').notNull().default(1),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('conference_slots_school_date_idx').on(t.schoolId, t.date)],
);

export const conferenceBookings = pgTable(
  'conference_bookings',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    slotId: uuid('slot_id')
      .notNull()
      .references(() => conferenceSlots.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianUserId: uuid('guardian_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('booked'),
    note: text('note'),
    bookedAt: timestamp('booked_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('conference_bookings_pair_idx').on(t.slotId, t.studentId),
    index('conference_bookings_slot_idx').on(t.slotId),
  ],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    prefix: text('prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('api_keys_hash_idx').on(t.keyHash),
    index('api_keys_school_idx').on(t.schoolId),
  ],
);

import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { idColumn, softDelete, timestamps } from './columns.js';
import { termName } from './enums.js';

export const schoolGroups = pgTable('school_groups', {
  id: idColumn(),
  name: text('name').notNull(),
  ...timestamps(),
});

export const schools = pgTable('schools', {
  id: idColumn(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logoUrl: text('logo_url'),
  address: text('address'),
  phone: text('phone'),
  email: text('email'),
  motto: text('motto'),
  plan: text('plan').notNull().default('standard'),
  status: text('status').notNull().default('active'),
  groupId: uuid('group_id').references(() => schoolGroups.id, { onDelete: 'set null' }),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  ...timestamps(),
  ...softDelete(),
});

export const schoolIdColumn = () =>
  uuid('school_id')
    .notNull()
    .references(() => schools.id, { onDelete: 'cascade' });

export const schoolFeatures = pgTable(
  'school_features',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    feature: text('feature').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    ...timestamps(),
  },
  (t) => [uniqueIndex('school_features_school_feature_idx').on(t.schoolId, t.feature)],
);

export const academicSessions = pgTable(
  'academic_sessions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    isCurrent: boolean('is_current').notNull().default(false),
    startDate: date('start_date'),
    endDate: date('end_date'),
    ...timestamps(),
  },
  (t) => [index('academic_sessions_school_idx').on(t.schoolId)],
);

export const terms = pgTable(
  'terms',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => academicSessions.id, { onDelete: 'cascade' }),
    name: termName('name').notNull(),
    startDate: date('start_date'),
    endDate: date('end_date'),
    isCurrent: boolean('is_current').notNull().default(false),
    ...timestamps(),
  },
  (t) => [uniqueIndex('terms_session_name_idx').on(t.sessionId, t.name)],
);

export const classLevels = pgTable(
  'class_levels',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex('class_levels_school_name_idx').on(t.schoolId, t.name)],
);

export const classes = pgTable(
  'classes',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classLevelId: uuid('class_level_id')
      .notNull()
      .references(() => classLevels.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    classTeacherId: uuid('class_teacher_id'),
    capacity: integer('capacity'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('classes_level_name_idx').on(t.classLevelId, t.name)],
);

export const subjects = pgTable(
  'subjects',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    code: text('code').notNull(),
    category: text('category'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('subjects_school_code_idx').on(t.schoolId, t.code)],
);

export const classSubjects = pgTable(
  'class_subjects',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [uniqueIndex('class_subjects_class_subject_idx').on(t.classId, t.subjectId)],
);

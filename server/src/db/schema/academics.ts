import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import { resultStatus } from './enums.js';
import { students } from './people.js';
import { classes, classLevels, schoolIdColumn, subjects, terms } from './school.js';

export const assessmentTypes = pgTable(
  'assessment_types',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    maxScore: integer('max_score').notNull(),
    orderIndex: integer('order_index').notNull().default(0),
    isExam: boolean('is_exam').notNull().default(false),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
    termId: uuid('term_id').references(() => terms.id, { onDelete: 'cascade' }),
    assignmentId: uuid('assignment_id').references(() => assignments.id, {
      onDelete: 'cascade',
    }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('assessment_types_scope_name_idx').on(
      t.schoolId,
      t.classId,
      t.termId,
      t.name,
    ),
    uniqueIndex('assessment_types_assignment_idx').on(t.assignmentId),
  ],
);

export const gradingScales = pgTable(
  'grading_scales',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    name: text('name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    ...timestamps(),
  },
  (t) => [uniqueIndex('grading_scales_school_name_idx').on(t.schoolId, t.name)],
);

export const gradingScaleRanges = pgTable(
  'grading_scale_ranges',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    gradingScaleId: uuid('grading_scale_id')
      .notNull()
      .references(() => gradingScales.id, { onDelete: 'cascade' }),
    minScore: integer('min_score').notNull(),
    maxScore: integer('max_score').notNull(),
    grade: text('grade').notNull(),
    remark: text('remark'),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('grading_ranges_scale_idx').on(t.gradingScaleId)],
);

export const scores = pgTable(
  'scores',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    assessmentTypeId: uuid('assessment_type_id')
      .notNull()
      .references(() => assessmentTypes.id, { onDelete: 'cascade' }),
    score: numeric('score', { precision: 6, scale: 2 }).notNull(),
    source: text('source').notNull().default('manual'),
    enteredBy: uuid('entered_by').references(() => users.id, { onDelete: 'set null' }),
    locked: boolean('locked').notNull().default(false),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('scores_unique_idx').on(
      t.studentId,
      t.subjectId,
      t.termId,
      t.assessmentTypeId,
    ),
    index('scores_school_term_idx').on(t.schoolId, t.termId),
  ],
);

export const scoreLocks = pgTable(
  'score_locks',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    lockedBy: uuid('locked_by').references(() => users.id, { onDelete: 'set null' }),
    lockedAt: timestamp('locked_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('score_locks_pair_idx').on(t.classId, t.subjectId, t.termId)],
);

export const assignments = pgTable(
  'assignments',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    instructions: text('instructions'),
    dueAt: timestamp('due_at', { withTimezone: true }),
    maxScore: integer('max_score'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    index('assignments_school_term_idx').on(t.schoolId, t.termId),
    index('assignments_class_idx').on(t.classId),
  ],
);

export const assignmentSubmissions = pgTable(
  'assignment_submissions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => assignments.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    content: text('content'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    score: numeric('score', { precision: 6, scale: 2 }),
    feedback: text('feedback'),
    gradedBy: uuid('graded_by').references(() => users.id, { onDelete: 'set null' }),
    gradedAt: timestamp('graded_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('assignment_submissions_pair_idx').on(t.assignmentId, t.studentId),
    index('assignment_submissions_student_idx').on(t.studentId),
  ],
);

export const results = pgTable(  'results',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    total: numeric('total', { precision: 8, scale: 2 }),
    average: numeric('average', { precision: 6, scale: 2 }),
    position: integer('position'),
    subjectBreakdown: jsonb('subject_breakdown').$type<unknown>().notNull().default({}),
    teacherRemark: text('teacher_remark'),
    principalRemark: text('principal_remark'),
    status: resultStatus('status').notNull().default('draft'),
    withheld: boolean('withheld').notNull().default(false),
    incomplete: boolean('incomplete').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('results_student_term_idx').on(t.studentId, t.termId),
    index('results_school_term_idx').on(t.schoolId, t.termId),
  ],
);

export const lessonPlans = pgTable(
  'lesson_plans',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }),
    week: integer('week').notNull().default(1),
    topic: text('topic').notNull(),
    objectives: text('objectives'),
    activities: text('activities'),
    materials: text('materials'),
    assessment: text('assessment'),
    notes: text('notes'),
    status: text('status').notNull().default('draft'),
    ...timestamps(),
  },
  (t) => [
    index('lesson_plans_scope_idx').on(t.schoolId, t.classId, t.subjectId, t.termId),
    index('lesson_plans_teacher_idx').on(t.teacherId),
  ],
);

export const remarkBank = pgTable(
  'remark_bank',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    scope: text('scope').notNull().default('teacher'),
    minAverage: integer('min_average').notNull().default(0),
    maxAverage: integer('max_average').notNull().default(100),
    remark: text('remark').notNull(),
    ...timestamps(),
  },
  (t) => [index('remark_bank_school_idx').on(t.schoolId)],
);

export const curriculumTopics = pgTable(
  'curriculum_topics',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classLevelId: uuid('class_level_id')
      .notNull()
      .references(() => classLevels.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    week: integer('week').notNull().default(1),
    topic: text('topic').notNull(),
    objectives: text('objectives'),
    notes: text('notes'),
    status: text('status').notNull().default('planned'),
    ...timestamps(),
  },
  (t) => [
    index('curriculum_scope_idx').on(t.schoolId, t.classLevelId, t.subjectId, t.termId),
  ],
);

export const courseMaterials = pgTable(
  'course_materials',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body'),
    linkUrl: text('link_url'),
    kind: text('kind').notNull().default('note'),
    published: boolean('published').notNull().default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    index('course_materials_scope_idx').on(t.schoolId, t.classId, t.subjectId, t.termId),
  ],
);

export const courseDiscussions = pgTable(
  'course_discussions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body'),
    pinned: boolean('pinned').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [
    index('course_discussions_scope_idx').on(t.schoolId, t.classId, t.subjectId, t.termId),
  ],
);

export const discussionReplies = pgTable(
  'discussion_replies',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    discussionId: uuid('discussion_id')
      .notNull()
      .references(() => courseDiscussions.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('discussion_replies_discussion_idx').on(t.discussionId)],
);

export const courseQuizzes = pgTable(
  'course_quizzes',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    published: boolean('published').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('course_quizzes_scope_idx').on(t.schoolId, t.classId, t.subjectId, t.termId)],
);

export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    quizId: uuid('quiz_id')
      .notNull()
      .references(() => courseQuizzes.id, { onDelete: 'cascade' }),
    prompt: text('prompt').notNull(),
    options: jsonb('options').$type<string[]>().notNull().default([]),
    correctIndex: integer('correct_index').notNull().default(0),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('quiz_questions_quiz_idx').on(t.quizId)],
);

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    quizId: uuid('quiz_id')
      .notNull()
      .references(() => courseQuizzes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    answers: jsonb('answers').$type<Record<string, number>>().notNull().default({}),
    score: integer('score').notNull().default(0),
    maxScore: integer('max_score').notNull().default(0),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [uniqueIndex('quiz_attempts_quiz_student_idx').on(t.quizId, t.studentId)],
);

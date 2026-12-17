import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, timestamps } from './columns.js';
import {
  attemptStatus,
  examKind,
  examStatus,
  questionType,
} from './enums.js';
import { students } from './people.js';
import { classes, schoolIdColumn, subjects, terms } from './school.js';

export const questionBanks = pgTable(
  'question_banks',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('question_banks_school_subject_idx').on(t.schoolId, t.subjectId)],
);

export const questions = pgTable(
  'questions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    bankId: uuid('bank_id')
      .notNull()
      .references(() => questionBanks.id, { onDelete: 'cascade' }),
    type: questionType('type').notNull(),
    text: text('text').notNull(),
    imageUrl: text('image_url'),
    marks: integer('marks').notNull().default(1),
    difficulty: text('difficulty'),
    tags: text('tags').array(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('questions_bank_idx').on(t.bankId)],
);

export const options = pgTable(
  'options',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    text: text('text').notNull(),
    isCorrect: boolean('is_correct').notNull().default(false),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('options_question_idx').on(t.questionId)],
);

export const exams = pgTable(  'exams',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    title: text('title').notNull(),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    kind: examKind('kind').notNull(),
    assessmentTypeId: uuid('assessment_type_id'),
    durationMinutes: integer('duration_minutes').notNull(),
    startAt: timestamp('start_at', { withTimezone: true }),
    endAt: timestamp('end_at', { withTimezone: true }),
    shuffleQuestions: boolean('shuffle_questions').notNull().default(false),
    shuffleOptions: boolean('shuffle_options').notNull().default(false),
    maxAttempts: integer('max_attempts').notNull().default(1),
    passMark: integer('pass_mark'),
    instructions: text('instructions'),
    status: examStatus('status').notNull().default('draft'),
    resultsReleased: boolean('results_released').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('exams_school_term_idx').on(t.schoolId, t.termId)],
);

export const examClasses = pgTable(  'exam_classes',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    examId: uuid('exam_id')
      .notNull()
      .references(() => exams.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [uniqueIndex('exam_classes_pair_idx').on(t.examId, t.classId)],
);

export const examQuestions = pgTable(
  'exam_questions',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    examId: uuid('exam_id')
      .notNull()
      .references(() => exams.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull().default(0),
    ...timestamps(),
  },
  (t) => [uniqueIndex('exam_questions_pair_idx').on(t.examId, t.questionId)],
);

export const examAttempts = pgTable(
  'exam_attempts',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    examId: uuid('exam_id')
      .notNull()
      .references(() => exams.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    attemptNumber: integer('attempt_number').notNull().default(1),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    status: attemptStatus('status').notNull().default('in_progress'),
    score: numeric('score', { precision: 6, scale: 2 }),
    maxScore: numeric('max_score', { precision: 6, scale: 2 }),
    tabSwitchCount: integer('tab_switch_count').notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('exam_attempts_exam_student_number_idx').on(
      t.examId,
      t.studentId,
      t.attemptNumber,
    ),
    index('exam_attempts_student_idx').on(t.studentId),
  ],
);

export const attemptAnswers = pgTable(
  'attempt_answers',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => examAttempts.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    selectedOptionIds: uuid('selected_option_ids').array(),
    answerText: text('answer_text'),
    isFlagged: boolean('is_flagged').notNull().default(false),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('attempt_answers_pair_idx').on(t.attemptId, t.questionId),
    index('attempt_answers_attempt_idx').on(t.attemptId),
  ],
);

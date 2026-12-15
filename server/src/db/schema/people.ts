import {
  boolean,
  date,
  index,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, softDelete, timestamps } from './columns.js';
import { gender, userStatus } from './enums.js';
import { classes, schoolIdColumn, subjects, terms } from './school.js';

export const students = pgTable(
  'students',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
    gender: gender('gender'),
    dateOfBirth: date('date_of_birth'),
    admissionDate: date('admission_date'),
    photoUrl: text('photo_url'),
    status: userStatus('status').notNull().default('active'),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    uniqueIndex('students_user_idx').on(t.userId),
    index('students_school_class_idx').on(t.schoolId, t.classId),
  ],
);

export const guardians = pgTable(
  'guardians',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone'),
    email: text('email'),
    relationship: text('relationship'),
    address: text('address'),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [index('guardians_school_idx').on(t.schoolId)],
);

export const studentGuardians = pgTable(
  'student_guardians',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianId: uuid('guardian_id')
      .notNull()
      .references(() => guardians.id, { onDelete: 'cascade' }),
    isPrimary: boolean('is_primary').notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('student_guardians_pair_idx').on(t.studentId, t.guardianId),
  ],
);

export const staff = pgTable(
  'staff',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    employeeNumber: text('employee_number'),
    phone: text('phone'),
    designation: text('designation'),
    dateHired: date('date_hired'),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    uniqueIndex('staff_user_idx').on(t.userId),
    index('staff_school_idx').on(t.schoolId),
  ],
);

export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    teacherId: uuid('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    termId: uuid('term_id')
      .notNull()
      .references(() => terms.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('teacher_assignments_unique_idx').on(
      t.teacherId,
      t.subjectId,
      t.classId,
      t.termId,
    ),
    index('teacher_assignments_school_idx').on(t.schoolId),
  ],
);

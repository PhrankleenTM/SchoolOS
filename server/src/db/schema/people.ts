import {
  boolean,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { idColumn, softDelete, timestamps } from './columns.js';
import { gender, userStatus } from './enums.js';
import { classes, classLevels, schoolIdColumn, subjects, terms } from './school.js';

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
    status: text('status').notNull().default('approved'),
    requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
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

export const applications = pgTable(
  'applications',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    applicationNumber: text('application_number').notNull(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    gender: gender('gender'),
    dateOfBirth: date('date_of_birth'),
    guardianFirstName: text('guardian_first_name'),
    guardianLastName: text('guardian_last_name'),
    guardianPhone: text('guardian_phone'),
    guardianEmail: text('guardian_email'),
    guardianRelationship: text('guardian_relationship'),
    classLevelId: uuid('class_level_id').references(() => classLevels.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('new'),
    source: text('source'),
    notes: text('notes'),
    studentId: uuid('student_id').references(() => students.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    ...timestamps(),
    ...softDelete(),
  },
  (t) => [
    uniqueIndex('applications_school_number_idx').on(t.schoolId, t.applicationNumber),
    index('applications_school_status_idx').on(t.schoolId, t.status),
  ],
);

export const studentDocuments = pgTable(
  'student_documents',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind').notNull().default('other'),
    url: text('url').notNull(),
    notes: text('notes'),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('student_documents_student_idx').on(t.studentId)],
);

export const studentTransfers = pgTable(
  'student_transfers',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    direction: text('direction').notNull(),
    otherSchool: text('other_school'),
    transferDate: date('transfer_date').notNull(),
    reason: text('reason'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index('student_transfers_student_idx').on(t.studentId)],
);

export const studentHealthProfiles = pgTable(
  'student_health_profiles',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    bloodGroup: text('blood_group'),
    allergies: text('allergies'),
    conditions: text('conditions'),
    medicalAlert: text('medical_alert'),
    emergencyContactName: text('emergency_contact_name'),
    emergencyContactPhone: text('emergency_contact_phone'),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('student_health_profiles_student_idx').on(t.studentId)],
);

export const studentImmunisations = pgTable(
  'student_immunisations',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    vaccine: text('vaccine').notNull(),
    dateGiven: date('date_given'),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('student_immunisations_student_idx').on(t.studentId)],
);

export const studentMedications = pgTable(
  'student_medications',
  {
    id: idColumn(),
    schoolId: schoolIdColumn(),
    studentId: uuid('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    dosage: text('dosage'),
    frequency: text('frequency'),
    startDate: date('start_date'),
    endDate: date('end_date'),
    active: boolean('active').notNull().default(true),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('student_medications_student_idx').on(t.studentId)],
);

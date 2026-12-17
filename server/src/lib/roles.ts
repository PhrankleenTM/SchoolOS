/** Every role that belongs to a school staff account. */
export const STAFF_ROLES = [
  'super_admin',
  'school_admin',
  'principal',
  'vice_principal',
  'dean_of_studies',
  'registrar',
  'bursar',
  'accountant',
  'exam_officer',
  'teacher',
  'librarian',
  'counselor',
  'nurse',
] as const;

/** Runs the school: settings, staff accounts, high-level decisions. */
export const ADMIN_ROLES = ['super_admin', 'school_admin', 'principal', 'vice_principal'];

/** Academic leadership: classes, subjects, results, exams. */
export const ACADEMIC_ROLES = [
  ...ADMIN_ROLES,
  'dean_of_studies',
  'registrar',
  'exam_officer',
];

/** Money: fees, invoices, payments, reports. */
export const FINANCE_ROLES = ['super_admin', 'school_admin', 'principal', 'bursar', 'accountant'];

/** Can author questions and exams. */
export const TEACHING_ROLES = [...ACADEMIC_ROLES, 'teacher'];

/** Can create or change student records. */
export const STUDENT_WRITE_ROLES = [...ADMIN_ROLES, 'registrar'];

export function hasRole(role: string | null | undefined, allowed: string[]): boolean {
  return Boolean(role && allowed.includes(role));
}

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super admin',
  school_admin: 'School admin',
  principal: 'Principal',
  vice_principal: 'Vice principal',
  dean_of_studies: 'Dean of studies',
  registrar: 'Registrar',
  bursar: 'Bursar',
  accountant: 'Accountant',
  exam_officer: 'Exam officer',
  teacher: 'Teacher',
  librarian: 'Librarian',
  counselor: 'Counselor',
  nurse: 'Nurse',
  student: 'Student',
  parent: 'Parent',
};

/** Roles that can be given to a staff member from the Staff page. */
export const STAFF_ROLE_OPTIONS = [
  'teacher',
  'exam_officer',
  'dean_of_studies',
  'registrar',
  'bursar',
  'accountant',
  'librarian',
  'counselor',
  'nurse',
  'vice_principal',
  'principal',
  'school_admin',
] as const;

/**
 * Mirrors server/src/lib/roles.ts. Keep the two lists in step: the server
 * enforces access, the menu just reflects it.
 */
export const ROLE_GROUPS = {
  all: [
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
  ],
  admin: ['super_admin', 'school_admin', 'principal', 'vice_principal'],
  academic: [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'dean_of_studies',
    'registrar',
    'exam_officer',
  ],
  finance: ['super_admin', 'school_admin', 'principal', 'bursar', 'accountant'],
  teaching: [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'dean_of_studies',
    'registrar',
    'exam_officer',
    'teacher',
  ],
  people: [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'dean_of_studies',
    'registrar',
    'exam_officer',
    'teacher',
    'counselor',
    'nurse',
    'bursar',
    'accountant',
  ],
  admissions: ['super_admin', 'school_admin', 'principal', 'vice_principal', 'registrar'],
  analytics: [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'dean_of_studies',
  ],
};

export function roleLabel(role?: string | null): string {
  if (!role) return 'Staff';
  return ROLE_LABELS[role] ?? role;
}

/** Roles that are not limited to their own class scope, mirroring the API. */
export const ACADEMIC_ROLES = [
  ...ROLE_GROUPS.admin,
  'dean_of_studies',
  'registrar',
  'exam_officer',
];

/** A teacher-only account is scoped to its assigned classes. */
export function isTeacherScoped(roles: string[]): boolean {
  return roles.includes('teacher') && !roles.some((role) => ACADEMIC_ROLES.includes(role));
}

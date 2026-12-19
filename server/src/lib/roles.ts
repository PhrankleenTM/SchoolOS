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

export type RoleInput = string | string[] | null | undefined;

/** Normalizes one role or a list of roles into a de-duplicated array. */
export function roleList(roles: RoleInput): string[] {
  if (!roles) return [];
  const list: (string | null | undefined)[] = Array.isArray(roles) ? roles : [roles];
  const unique = new Set<string>();
  for (const role of list) {
    if (role) unique.add(role);
  }
  return [...unique];
}

/** True when any of the account's roles is in the allowed list. */
export function hasRole(roles: RoleInput, allowed: readonly string[]): boolean {
  return roleList(roles).some((role) => allowed.includes(role));
}

export function isTeacherScoped(roles: RoleInput): boolean {
  return hasRole(roles, ['teacher']) && !hasRole(roles, ACADEMIC_ROLES);
}

/** The role used for tenant RLS: super_admin keeps its bypass, otherwise the primary role. */
export function rlsRole(roles: RoleInput, primary: string | null | undefined): string {
  const list = roleList(roles);
  if (list.includes('super_admin')) return 'super_admin';
  return primary ?? list[0] ?? '';
}

import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  classes,
  classLevels,
  guardians,
  studentGuardians,
  students,
  users,
} from '../db/schema/index.js';
import type { TenantDb } from './tenant.js';
import { hasFeature } from './features.js';

export type PortalChild = {
  studentId: string;
  name: string;
  regNumber: string | null;
  classId: string | null;
  className: string | null;
  levelName: string | null;
  isSelf: boolean;
};

/**
 * The students a portal account can see: a student sees themselves, a parent
 * sees every child linked through their guardian record.
 */
export async function listChildren(
  tx: TenantDb,
  user: { id: string; role?: string | null },
): Promise<PortalChild[]> {
  const role = user.role ?? '';

  const base = {
    studentId: students.id,
    name: users.name,
    regNumber: users.regNumber,
    classId: students.classId,
    className: classes.name,
    levelName: classLevels.name,
  };

  if (role === 'student') {
    const rows = await tx
      .select(base)
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
      .where(and(eq(students.userId, user.id), isNull(students.deletedAt)))
      .orderBy(asc(users.name));
    return rows.map((row) => ({ ...row, isSelf: true }));
  }

  if (role === 'parent') {
    const rows = await tx
      .select(base)
      .from(guardians)
      .innerJoin(studentGuardians, eq(studentGuardians.guardianId, guardians.id))
      .innerJoin(students, eq(studentGuardians.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(classLevels, eq(classes.classLevelId, classLevels.id))
      .where(and(eq(guardians.userId, user.id), isNull(students.deletedAt)))
      .orderBy(asc(users.name));
    const unique = new Map(rows.map((row) => [row.studentId, { ...row, isSelf: false }]));
    return [...unique.values()];
  }

  return [];
}

export async function resolveChild(
  tx: TenantDb,
  user: { id: string; role?: string | null },
  requestedId?: string,
): Promise<{ child: PortalChild } | { error: string }> {
  if (user.role === 'parent' && !(await hasFeature(tx, 'parent_portal'))) {
    return { error: 'The parent portal is disabled for this school' };
  }

  const children = await listChildren(tx, user);
  if (children.length === 0) {
    return { error: 'No student is linked to this account' };
  }
  const child = requestedId
    ? children.find((row) => row.studentId === requestedId)
    : children[0];
  if (!child) {
    return { error: 'You do not have access to that student' };
  }
  return { child };
}

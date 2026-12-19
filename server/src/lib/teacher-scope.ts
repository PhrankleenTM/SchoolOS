import { and, eq } from 'drizzle-orm';
import { classes, teacherAssignments } from '../db/schema/index.js';
import type { TenantDb } from './tenant.js';

/**
 * The classes a teacher is responsible for: every class with an approved
 * subject assignment, plus any class where they are the form teacher.
 */
export async function teacherClassIds(tx: TenantDb, teacherId: string): Promise<string[]> {
  const assigned = await tx
    .select({ classId: teacherAssignments.classId })
    .from(teacherAssignments)
    .where(
      and(
        eq(teacherAssignments.teacherId, teacherId),
        eq(teacherAssignments.status, 'approved'),
      ),
    );
  const homeroom = await tx
    .select({ id: classes.id })
    .from(classes)
    .where(eq(classes.classTeacherId, teacherId));

  return [
    ...new Set([...assigned.map((row) => row.classId), ...homeroom.map((row) => row.id)]),
  ];
}

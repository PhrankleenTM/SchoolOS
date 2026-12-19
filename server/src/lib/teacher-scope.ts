import { eq } from 'drizzle-orm';
import { classes, teacherAssignments } from '../db/schema/index.js';
import type { TenantDb } from './tenant.js';

/**
 * The classes a teacher is responsible for: every class they have a subject
 * assignment in, plus any class where they are the class teacher.
 */
export async function teacherClassIds(tx: TenantDb, teacherId: string): Promise<string[]> {
  const assigned = await tx
    .select({ classId: teacherAssignments.classId })
    .from(teacherAssignments)
    .where(eq(teacherAssignments.teacherId, teacherId));
  const homeroom = await tx
    .select({ id: classes.id })
    .from(classes)
    .where(eq(classes.classTeacherId, teacherId));

  return [
    ...new Set([...assigned.map((row) => row.classId), ...homeroom.map((row) => row.id)]),
  ];
}

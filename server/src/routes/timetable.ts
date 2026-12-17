import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  students,
  subjects,
  terms,
  timetableSlots,
  users,
} from '../db/schema/index.js';
import { loadSession } from '../middleware/session.js';
import { tenantDb } from '../middleware/tenant.js';
import { resolveChild } from '../lib/portal.js';
import type { AppEnv } from '../types.js';

export const timetableRoutes = new Hono<AppEnv>();

timetableRoutes.use('*', loadSession, tenantDb);

timetableRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;

  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student?.classId) {
    return c.json({ child: resolved.child, term: null, slots: [] });
  }

  const requestedTermId = c.req.query('termId');
  const [term] = requestedTermId
    ? await tx.select().from(terms).where(eq(terms.id, requestedTermId)).limit(1)
    : await tx.select().from(terms).where(eq(terms.isCurrent, true)).limit(1);
  if (!term) return c.json({ child: resolved.child, term: null, slots: [] });

  const slots = await tx
    .select({
      id: timetableSlots.id,
      dayOfWeek: timetableSlots.dayOfWeek,
      startTime: timetableSlots.startTime,
      endTime: timetableSlots.endTime,
      subjectName: subjects.name,
      teacherName: users.name,
    })
    .from(timetableSlots)
    .innerJoin(subjects, eq(timetableSlots.subjectId, subjects.id))
    .leftJoin(users, eq(timetableSlots.teacherId, users.id))
    .where(
      and(
        eq(timetableSlots.classId, student.classId),
        eq(timetableSlots.termId, term.id),
      ),
    )
    .orderBy(asc(timetableSlots.startTime));

  return c.json({
    child: resolved.child,
    term: { id: term.id, name: term.name },
    slots,
  });
});

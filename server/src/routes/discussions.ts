import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  classes,
  courseDiscussions,
  discussionReplies,
  students,
  subjects,
  terms,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES, hasRole, isTeacherScoped, TEACHING_ROLES } from '../lib/roles.js';
import { teacherClassIds } from '../lib/teacher-scope.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { TenantDb } from '../lib/tenant.js';
import type { AppEnv } from '../types.js';

export const discussionsRoutes = new Hono<AppEnv>();

discussionsRoutes.use('*', loadSession, tenantDb);

const discussionInput = z.object({
  classId: z.string().uuid(),
  subjectId: z.string().uuid(),
  termId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  body: z.string().max(5000).optional(),
  pinned: z.boolean().optional(),
});
const replyInput = z.object({ body: z.string().trim().min(1).max(5000) });

const discussionSelect = {
  id: courseDiscussions.id,
  classId: courseDiscussions.classId,
  className: classes.name,
  subjectId: courseDiscussions.subjectId,
  subjectName: subjects.name,
  termId: courseDiscussions.termId,
  termName: terms.name,
  title: courseDiscussions.title,
  body: courseDiscussions.body,
  pinned: courseDiscussions.pinned,
  createdBy: courseDiscussions.createdBy,
  creatorName: users.name,
  createdAt: courseDiscussions.createdAt,
};

async function replyCounts(db: TenantDb) {
  return db
    .select({ discussionId: discussionReplies.discussionId, value: count() })
    .from(discussionReplies)
    .groupBy(discussionReplies.discussionId);
}

discussionsRoutes.get('/', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const filters = [];
  const classId = c.req.query('classId');
  const subjectId = c.req.query('subjectId');
  const termId = c.req.query('termId');
  if (classId) filters.push(eq(courseDiscussions.classId, classId));
  if (subjectId) filters.push(eq(courseDiscussions.subjectId, subjectId));
  if (termId) filters.push(eq(courseDiscussions.termId, termId));
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    filters.push(
      inArray(courseDiscussions.classId, await teacherClassIds(tx, session.user.id)),
    );
  }

  const rows = await tx
    .select(discussionSelect)
    .from(courseDiscussions)
    .innerJoin(classes, eq(courseDiscussions.classId, classes.id))
    .innerJoin(subjects, eq(courseDiscussions.subjectId, subjects.id))
    .innerJoin(terms, eq(courseDiscussions.termId, terms.id))
    .leftJoin(users, eq(courseDiscussions.createdBy, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(courseDiscussions.pinned), desc(courseDiscussions.createdAt));

  const counts = await replyCounts(tx);
  return c.json(
    rows.map((row) => ({
      ...row,
      replies: counts.find((entry) => entry.discussionId === row.id)?.value ?? 0,
    })),
  );
});

discussionsRoutes.post('/', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = discussionInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const tx = c.get('db');
  const session = c.get('session')!;
  if (isTeacherScoped(c.get('roles') ?? session.user.role)) {
    const classIds = await teacherClassIds(tx, session.user.id);
    if (!classIds.includes(parsed.data.classId)) {
      return c.json({ error: 'Forbidden' }, 403);
    }
  }

  const [row] = await tx
    .insert(courseDiscussions)
    .values({
      schoolId: c.get('schoolId')!,
      ...parsed.data,
      createdBy: session.user.id,
    })
    .returning();
  return c.json(row, 201);
});

discussionsRoutes.get('/detail/:id', async (c) => {
  const tx = c.get('db');
  const [discussion] = await tx
    .select(discussionSelect)
    .from(courseDiscussions)
    .innerJoin(classes, eq(courseDiscussions.classId, classes.id))
    .innerJoin(subjects, eq(courseDiscussions.subjectId, subjects.id))
    .innerJoin(terms, eq(courseDiscussions.termId, terms.id))
    .leftJoin(users, eq(courseDiscussions.createdBy, users.id))
    .where(eq(courseDiscussions.id, c.req.param('id')))
    .limit(1);
  if (!discussion) return c.json({ error: 'Not found' }, 404);

  const replies = await tx
    .select({
      id: discussionReplies.id,
      body: discussionReplies.body,
      authorId: discussionReplies.authorId,
      authorName: users.name,
      createdAt: discussionReplies.createdAt,
    })
    .from(discussionReplies)
    .leftJoin(users, eq(discussionReplies.authorId, users.id))
    .where(eq(discussionReplies.discussionId, discussion.id))
    .orderBy(asc(discussionReplies.createdAt));

  return c.json({ discussion, replies });
});

discussionsRoutes.post('/:id/replies', requireRole(...TEACHING_ROLES), async (c) => {
  const parsed = replyInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [discussion] = await c
    .get('db')
    .select({ id: courseDiscussions.id })
    .from(courseDiscussions)
    .where(eq(courseDiscussions.id, c.req.param('id')))
    .limit(1);
  if (!discussion) return c.json({ error: 'Not found' }, 404);

  const [row] = await c
    .get('db')
    .insert(discussionReplies)
    .values({
      schoolId: c.get('schoolId')!,
      discussionId: discussion.id,
      body: parsed.data.body,
      authorId: c.get('session')!.user.id,
    })
    .returning();
  return c.json(row, 201);
});

discussionsRoutes.delete('/replies/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const tx = c.get('db');
  const [reply] = await tx
    .select()
    .from(discussionReplies)
    .where(eq(discussionReplies.id, c.req.param('id')))
    .limit(1);
  if (!reply) return c.json({ error: 'Not found' }, 404);
  if (reply.authorId !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  await tx.delete(discussionReplies).where(eq(discussionReplies.id, reply.id));
  return c.json({ ok: true });
});

discussionsRoutes.delete('/:id', requireRole(...TEACHING_ROLES), async (c) => {
  const session = c.get('session')!;
  const roles = c.get('roles') ?? session.user.role ?? '';
  const tx = c.get('db');
  const [discussion] = await tx
    .select()
    .from(courseDiscussions)
    .where(eq(courseDiscussions.id, c.req.param('id')))
    .limit(1);
  if (!discussion) return c.json({ error: 'Not found' }, 404);
  if (discussion.createdBy !== session.user.id && !hasRole(roles, ADMIN_ROLES)) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  await tx.delete(courseDiscussions).where(eq(courseDiscussions.id, discussion.id));
  return c.json({ ok: true });
});

discussionsRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  if (!student?.classId) return c.json({ child: resolved.child, discussions: [] });

  const rows = await tx
    .select(discussionSelect)
    .from(courseDiscussions)
    .innerJoin(classes, eq(courseDiscussions.classId, classes.id))
    .innerJoin(subjects, eq(courseDiscussions.subjectId, subjects.id))
    .innerJoin(terms, eq(courseDiscussions.termId, terms.id))
    .leftJoin(users, eq(courseDiscussions.createdBy, users.id))
    .where(eq(courseDiscussions.classId, student.classId))
    .orderBy(desc(courseDiscussions.pinned), desc(courseDiscussions.createdAt));

  const counts = await replyCounts(tx);
  return c.json({
    child: resolved.child,
    discussions: rows.map((row) => ({
      ...row,
      replies: counts.find((entry) => entry.discussionId === row.id)?.value ?? 0,
    })),
  });
});

discussionsRoutes.get('/me/:id', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  const [discussion] = await tx
    .select()
    .from(courseDiscussions)
    .where(eq(courseDiscussions.id, c.req.param('id')))
    .limit(1);
  if (!discussion || !student?.classId || discussion.classId !== student.classId) {
    return c.json({ error: 'Not found' }, 404);
  }

  const replies = await tx
    .select({
      id: discussionReplies.id,
      body: discussionReplies.body,
      authorName: users.name,
      createdAt: discussionReplies.createdAt,
    })
    .from(discussionReplies)
    .leftJoin(users, eq(discussionReplies.authorId, users.id))
    .where(eq(discussionReplies.discussionId, discussion.id))
    .orderBy(asc(discussionReplies.createdAt));

  return c.json({ discussion, replies });
});

discussionsRoutes.post('/me/:id/replies', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = replyInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [student] = await tx
    .select({ classId: students.classId })
    .from(students)
    .where(eq(students.id, resolved.child.studentId))
    .limit(1);
  const [discussion] = await tx
    .select()
    .from(courseDiscussions)
    .where(eq(courseDiscussions.id, c.req.param('id')))
    .limit(1);
  if (!discussion || !student?.classId || discussion.classId !== student.classId) {
    return c.json({ error: 'Not found' }, 404);
  }

  const [row] = await tx
    .insert(discussionReplies)
    .values({
      schoolId: c.get('schoolId')!,
      discussionId: discussion.id,
      body: parsed.data.body,
      authorId: session.user.id,
    })
    .returning();
  return c.json(row, 201);
});

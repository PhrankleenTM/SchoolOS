import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  surveyQuestions,
  surveyResponses,
  surveys,
  users,
} from '../db/schema/index.js';
import { resolveChild } from '../lib/portal.js';
import { ADMIN_ROLES } from '../lib/roles.js';
import { loadSession } from '../middleware/session.js';
import { requireRole, tenantDb } from '../middleware/tenant.js';
import type { AppEnv } from '../types.js';

export const surveysRoutes = new Hono<AppEnv>();

surveysRoutes.use('*', loadSession, tenantDb);

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const questionInput = z.object({
  prompt: z.string().trim().min(2).max(300),
  type: z.enum(['text', 'rating', 'choice']).default('text'),
  options: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
});

const surveyInput = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().max(2000).optional(),
  audience: z.enum(['all', 'parents', 'students', 'staff']).default('parents'),
  dueDate: z.string().regex(datePattern).optional(),
  questions: z.array(questionInput).min(1).max(30),
});

const answerInput = z.object({
  answers: z
    .array(z.object({ questionId: z.string().uuid(), value: z.string().max(2000) }))
    .max(30),
});

surveysRoutes.get('/', requireRole(...ADMIN_ROLES), async (c) => {
  const tx = c.get('db');
  const rows = await tx.select().from(surveys).orderBy(desc(surveys.createdAt));
  const questions = await tx.select({ surveyId: surveyQuestions.surveyId }).from(surveyQuestions);
  const responses = await tx.select({ surveyId: surveyResponses.surveyId }).from(surveyResponses);

  return c.json(
    rows.map((row) => ({
      ...row,
      questions: questions.filter((entry) => entry.surveyId === row.id).length,
      responses: responses.filter((entry) => entry.surveyId === row.id).length,
    })),
  );
});

surveysRoutes.post('/', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = surveyInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const schoolId = c.get('schoolId')!;
  const result = await c.get('db').transaction(async (tx) => {
    const [survey] = await tx
      .insert(surveys)
      .values({
        schoolId,
        title: parsed.data.title,
        description: parsed.data.description,
        audience: parsed.data.audience,
        dueDate: parsed.data.dueDate,
        createdBy: c.get('session')!.user.id,
      })
      .returning();

    const questions = await tx
      .insert(surveyQuestions)
      .values(
        parsed.data.questions.map((question, index) => ({
          schoolId,
          surveyId: survey.id,
          prompt: question.prompt,
          type: question.type,
          options: question.options ?? [],
          orderIndex: index + 1,
        })),
      )
      .returning();

    return { ...survey, questions };
  });

  return c.json(result, 201);
});

surveysRoutes.patch('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const parsed = z
    .object({
      active: z.boolean().optional(),
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().max(2000).optional(),
      dueDate: z.string().regex(datePattern).optional(),
    })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [row] = await c
    .get('db')
    .update(surveys)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(surveys.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json(row);
});

surveysRoutes.delete('/:id', requireRole(...ADMIN_ROLES), async (c) => {
  const [row] = await c
    .get('db')
    .delete(surveys)
    .where(eq(surveys.id, c.req.param('id')))
    .returning();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

surveysRoutes.get('/:id/responses', requireRole(...ADMIN_ROLES), async (c) => {
  const rows = await c
    .get('db')
    .select({
      id: surveyResponses.id,
      respondentName: users.name,
      answers: surveyResponses.answers,
      submittedAt: surveyResponses.submittedAt,
    })
    .from(surveyResponses)
    .leftJoin(users, eq(surveyResponses.respondentUserId, users.id))
    .where(eq(surveyResponses.surveyId, c.req.param('id')))
    .orderBy(desc(surveyResponses.submittedAt));
  return c.json(rows);
});

surveysRoutes.get('/me', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, c.req.query('studentId'));
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const audience = resolved.child.isSelf
    ? ['all', 'students']
    : ['all', 'parents'];

  const rows = await tx
    .select({
      id: surveys.id,
      title: surveys.title,
      description: surveys.description,
      audience: surveys.audience,
      dueDate: surveys.dueDate,
      answers: surveyResponses.answers,
      submittedAt: surveyResponses.submittedAt,
    })
    .from(surveys)
    .leftJoin(
      surveyResponses,
      and(
        eq(surveyResponses.surveyId, surveys.id),
        eq(surveyResponses.respondentUserId, session.user.id),
      ),
    )
    .where(and(eq(surveys.active, true), inArray(surveys.audience, audience)))
    .orderBy(desc(surveys.createdAt));

  const ids = rows.map((row) => row.id);
  const questions =
    ids.length > 0
      ? await tx
          .select()
          .from(surveyQuestions)
          .where(inArray(surveyQuestions.surveyId, ids))
          .orderBy(asc(surveyQuestions.orderIndex))
      : [];

  return c.json({
    child: resolved.child,
    surveys: rows.map((row) => ({
      ...row,
      questions: questions.filter((question) => question.surveyId === row.id),
    })),
  });
});

surveysRoutes.post('/:id/respond', async (c) => {
  const tx = c.get('db');
  const session = c.get('session')!;
  const resolved = await resolveChild(tx, session.user, undefined);
  if ('error' in resolved) return c.json({ error: resolved.error }, 403);

  const parsed = answerInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid input' }, 400);

  const [survey] = await tx
    .select()
    .from(surveys)
    .where(eq(surveys.id, c.req.param('id')))
    .limit(1);
  if (!survey) return c.json({ error: 'Not found' }, 404);
  if (!survey.active) return c.json({ error: 'This survey is closed' }, 400);

  const allowedAudience = resolved.child.isSelf
    ? ['all', 'students']
    : ['all', 'parents'];
  if (!allowedAudience.includes(survey.audience)) {
    return c.json({ error: 'This survey is not for you' }, 403);
  }

  const questions = await tx
    .select({ id: surveyQuestions.id })
    .from(surveyQuestions)
    .where(eq(surveyQuestions.surveyId, survey.id));
  const validIds = new Set(questions.map((question) => question.id));
  if (parsed.data.answers.some((answer) => !validIds.has(answer.questionId))) {
    return c.json({ error: 'One or more answers do not belong to this survey' }, 400);
  }

  const [row] = await tx
    .insert(surveyResponses)
    .values({
      schoolId: c.get('schoolId')!,
      surveyId: survey.id,
      respondentUserId: session.user.id,
      studentId: resolved.child.studentId,
      answers: parsed.data.answers,
      submittedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [surveyResponses.surveyId, surveyResponses.respondentUserId],
      set: {
        answers: parsed.data.answers,
        studentId: resolved.child.studentId,
        submittedAt: new Date(),
        updatedAt: new Date(),
      },
    })
    .returning();
  return c.json(row);
});

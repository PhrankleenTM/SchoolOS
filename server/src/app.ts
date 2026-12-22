import { Hono } from 'hono';
import { eq, sql } from 'drizzle-orm';
import { deploymentMode } from './config.js';
import { db } from './db/client.js';
import { payments, webhookEvents } from './db/schema/index.js';
import { applyPaymentResult } from './payments/apply.js';
import { getProvider } from './payments/registry.js';
import { accountRoutes } from './routes/account.js';
import { academicsRoutes } from './routes/academics.js';
import { analyticsRoutes } from './routes/analytics.js';
import { apiKeysRoutes } from './routes/api-keys.js';
import { announcementsRoutes } from './routes/announcements.js';
import { alumniRoutes } from './routes/alumni.js';
import { applicationsRoutes } from './routes/applications.js';
import { assessmentsRoutes } from './routes/assessments.js';
import { assignmentsRoutes } from './routes/assignments.js';
import { attendanceRoutes } from './routes/attendance.js';
import { auditRoutes } from './routes/audit.js';
import { authRoutes } from './routes/auth.js';
import { configRoutes } from './routes/config.js';
import { cbtRoutes } from './routes/cbt.js';
import { discussionsRoutes } from './routes/discussions.js';
import { curriculumRoutes } from './routes/curriculum.js';
import { communicationsRoutes } from './routes/communications.js';
import { conferencesRoutes } from './routes/conferences.js';
import { consentRoutes } from './routes/consent.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { feesRoutes } from './routes/fees.js';
import { ledgerRoutes } from './routes/ledger.js';
import { exportRoutes } from './routes/export.js';
import { extRoutes } from './routes/ext.js';
import { lessonsRoutes } from './routes/lessons.js';
import { materialsRoutes } from './routes/materials.js';
import { meRoutes } from './routes/me.js';
import { notificationsRoutes } from './routes/notifications.js';
import { operationsRoutes } from './routes/operations.js';
import { hrRoutes } from './routes/hr.js';
import { platformRoutes } from './routes/platform.js';
import { publicRoutes } from './routes/public.js';
import { quizzesRoutes } from './routes/quizzes.js';
import { remarksRoutes } from './routes/remarks.js';
import { resultsRoutes } from './routes/results.js';
import { settingsRoutes } from './routes/settings.js';
import { setupRoutes } from './routes/setup.js';
import { staffRoutes } from './routes/staff.js';
import { studentsRoutes } from './routes/students.js';
import { surveysRoutes } from './routes/surveys.js';
import { supportRoutes } from './routes/support.js';
import { timetableRoutes } from './routes/timetable.js';
import { usersRoutes } from './routes/users.js';
import { resolveSchool } from './middleware/school.js';

export function createApp() {
  const app = new Hono();

  app.use('*', resolveSchool);

  app.get('/api/health', (c) => c.json({ ok: true, mode: deploymentMode }));

  app.post('/webhooks/payments/:provider', async (c) => {
    const providerKey = c.req.param('provider');
    const provider = getProvider(providerKey);
    if (!provider) return c.json({ error: 'Unknown provider' }, 404);

    const rawBody = await c.req.text();
    const headers: Record<string, string | undefined> = {};
    c.req.raw.headers.forEach((value, key) => {
      headers[key] = value;
    });

    let event;
    try {
      event = await provider.parseWebhook(rawBody, headers);
    } catch (cause) {
      return c.json(
        { error: cause instanceof Error ? cause.message : 'Invalid webhook' },
        401,
      );
    }

    const outcome = await db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.role', 'service', true)`);

      const [stored] = await tx
        .insert(webhookEvents)
        .values({
          provider: providerKey,
          eventId: event.eventId,
          payload: (event.raw ?? {}) as Record<string, unknown>,
        })
        .onConflictDoNothing()
        .returning({ id: webhookEvents.id });

      if (!stored) return { received: true, duplicate: true };

      await tx.execute(sql`select set_config('app.role', 'super_admin', true)`);

      const [payment] = await tx
        .select({ schoolId: payments.schoolId })
        .from(payments)
        .where(eq(payments.internalReference, event.result.internalReference))
        .limit(1);

      if (!payment) {
        await tx
          .update(webhookEvents)
          .set({ processed: true })
          .where(eq(webhookEvents.id, stored.id));
        return { received: true, applied: false, reason: 'payment_not_found' };
      }

      await tx.execute(sql`select set_config('app.school_id', ${payment.schoolId}, true)`);
      const applied = await applyPaymentResult(tx, providerKey, event.result);

      await tx
        .update(webhookEvents)
        .set({ schoolId: payment.schoolId, processed: true })
        .where(eq(webhookEvents.id, stored.id));

      return { received: true, ...applied };
    });

    return c.json(outcome);
  });

  app.route('/api/config', configRoutes);
  app.route('/api/setup', setupRoutes);
  app.route('/api/auth', authRoutes);
  app.route('/api/account', accountRoutes);
  app.route('/api/academics', academicsRoutes);
  app.route('/api/analytics', analyticsRoutes);
  app.route('/api/api-keys', apiKeysRoutes);
  app.route('/api/ext', extRoutes);
  app.route('/api/assessments', assessmentsRoutes);
  app.route('/api/assignments', assignmentsRoutes);
  app.route('/api/attendance', attendanceRoutes);
  app.route('/api/audit-logs', auditRoutes);
  app.route('/api/cbt', cbtRoutes);
  app.route('/api/discussions', discussionsRoutes);
  app.route('/api/curriculum', curriculumRoutes);
  app.route('/api/communications', communicationsRoutes);
  app.route('/api/conferences', conferencesRoutes);
  app.route('/api/consent', consentRoutes);
  app.route('/api/dashboard', dashboardRoutes);
  app.route('/api/fees', feesRoutes);
  app.route('/api/ledger', ledgerRoutes);
  app.route('/api/export', exportRoutes);
  app.route('/api/lessons', lessonsRoutes);
  app.route('/api/materials', materialsRoutes);
  app.route('/api/announcements', announcementsRoutes);
  app.route('/api/alumni', alumniRoutes);
  app.route('/api/applications', applicationsRoutes);
  app.route('/api/notifications', notificationsRoutes);
  app.route('/api/operations', operationsRoutes);
  app.route('/api/hr', hrRoutes);
  app.route('/api/platform', platformRoutes);
  app.route('/api/public', publicRoutes);
  app.route('/api/quizzes', quizzesRoutes);
  app.route('/api/remarks', remarksRoutes);
  app.route('/api/settings', settingsRoutes);
  app.route('/api/results', resultsRoutes);
  app.route('/api/students', studentsRoutes);
  app.route('/api/surveys', surveysRoutes);
  app.route('/api/staff', staffRoutes);
  app.route('/api/support', supportRoutes);
  app.route('/api/timetable', timetableRoutes);
  app.route('/api/users', usersRoutes);
  app.route('/api/me', meRoutes);

  app.notFound((c) => c.json({ error: 'Not found' }, 404));
  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return app;
}

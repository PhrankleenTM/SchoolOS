import { Hono } from 'hono';
import { APP_NAME, deploymentMode } from '../config.js';
import { schoolFeatures } from '../db/schema/index.js';
import { env } from '../env.js';
import { withTenant } from '../lib/tenant.js';
import type { AppEnv } from '../types.js';

export const configRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const school = c.get('school');

  const features = school
    ? await withTenant({ schoolId: school.id, role: 'service' }, async (tx) => {
        const rows = await tx
          .select({ feature: schoolFeatures.feature, enabled: schoolFeatures.enabled })
          .from(schoolFeatures);
        return Object.fromEntries(rows.map((row) => [row.feature, row.enabled]));
      })
    : {};

  return c.json({
    mode: deploymentMode,
    appName: APP_NAME,
    school: school
      ? { id: school.id, name: school.name, slug: school.slug, logoUrl: school.logoUrl }
      : null,
    features,
    sso: {
      google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      microsoft: Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET),
    },
  });
});

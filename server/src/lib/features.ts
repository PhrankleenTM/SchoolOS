import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { schoolFeatures } from '../db/schema/index.js';
import type { TenantDb } from './tenant.js';
import type { AppEnv } from '../types.js';

export const FEATURES = [
  'cbt',
  'assignments',
  'communications',
  'operations',
  'fees',
  'parent_portal',
  'report_cards',
  'sms_notifications',
  'custom_branding',
] as const;
export type Feature = (typeof FEATURES)[number];

/** A missing row means the feature is on, so existing schools keep working. */
export async function hasFeature(tx: TenantDb, feature: string): Promise<boolean> {
  const [row] = await tx
    .select({ enabled: schoolFeatures.enabled })
    .from(schoolFeatures)
    .where(eq(schoolFeatures.feature, feature))
    .limit(1);
  return row?.enabled ?? true;
}

export function requireFeature(feature: Feature) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!(await hasFeature(c.get('db'), feature))) {
      return c.json({ error: `The ${feature} module is disabled for this school` }, 403);
    }
    await next();
  });
}

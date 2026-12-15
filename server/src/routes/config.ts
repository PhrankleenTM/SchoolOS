import { Hono } from 'hono';
import { APP_NAME, deploymentMode } from '../config.js';
import type { AppEnv } from '../types.js';

export const configRoutes = new Hono<AppEnv>().get('/', (c) => {
  const school = c.get('school');

  return c.json({
    mode: deploymentMode,
    appName: APP_NAME,
    school: school
      ? { id: school.id, name: school.name, slug: school.slug, logoUrl: school.logoUrl }
      : null,
  });
});

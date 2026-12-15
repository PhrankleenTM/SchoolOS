import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { isSingle } from '../config.js';
import { db } from '../db/client.js';
import { schools } from '../db/schema/index.js';
import type { AppEnv } from '../types.js';

export const resolveSchool = createMiddleware<AppEnv>(async (c, next) => {
  if (isSingle) {
    const [school] = await db
      .select()
      .from(schools)
      .where(eq(schools.status, 'active'))
      .limit(1);
    if (school) {
      c.set('school', school);
      c.set('schoolId', school.id);
    }
  } else {
    const slug = c.req.header('x-school-slug') ?? c.req.query('school');
    if (slug) {
      const [school] = await db.select().from(schools).where(eq(schools.slug, slug)).limit(1);
      if (school) {
        c.set('school', school);
        c.set('schoolId', school.id);
      }
    }
  }

  await next();
});

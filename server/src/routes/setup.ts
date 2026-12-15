import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { deploymentMode, isSingle } from '../config.js';
import { db } from '../db/client.js';
import { schools } from '../db/schema/index.js';
import { runSetup, setupSchema } from '../modules/setup.js';

export const setupRoutes = new Hono();

async function hasActiveSchool(): Promise<boolean> {
  const [row] = await db
    .select({ id: schools.id })
    .from(schools)
    .where(eq(schools.status, 'active'))
    .limit(1);
  return Boolean(row);
}

setupRoutes.get('/status', async (c) => {
  return c.json({ needsSetup: !(await hasActiveSchool()), mode: deploymentMode });
});

setupRoutes.post('/', async (c) => {
  if (!isSingle) {
    return c.json({ error: 'Tenant creation is handled by the platform admin in SaaS mode' }, 403);
  }
  if (await hasActiveSchool()) {
    return c.json({ error: 'Setup is already complete' }, 409);
  }

  const parsed = setupSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', details: parsed.error.flatten() }, 400);
  }

  const result = await runSetup(parsed.data);
  return c.json(result, 201);
});

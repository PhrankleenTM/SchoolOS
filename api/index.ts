import { getRequestListener } from '@hono/node-server';
import { createApp } from '../server/dist/app.js';

// Vercel runs this as a Node function. The Hono app serves /api and /webhooks;
// vercel.json rewrites those paths here.
const app = createApp();

export default getRequestListener(app.fetch);

# Deployment

## Requirements

- Node.js 22 or newer, npm.
- A Neon Postgres project.

## Environment variables

Copy `.env.example` to `.env` and fill it in.

| Name | Purpose |
|---|---|
| `DEPLOYMENT_MODE` | `saas` or `single` |
| `PORT` | API port, 3001 locally |
| `DATABASE_URL` | pooled connection for the API, `schoolos_app` role |
| `DIRECT_DATABASE_URL` | direct connection for migrations and auth, owner role |
| `BETTER_AUTH_SECRET` | random 32+ byte secret |
| `APP_URL` | API origin |
| `WEB_URL` | web origin, used for trusted origins |

## Database setup

```
npm install
npm --workspace server run db:migrate
npm --workspace server run db:seed
```

`db:migrate` applies the schema, RLS policies and the `schoolos_app` role grants.
The app role must have a password set once (`ALTER ROLE schoolos_app PASSWORD ...`)
and its connection string goes into `DATABASE_URL`.

In `single` mode the app binds to the one active school. In `saas` mode the school is
resolved per request from `x-school-slug`, `?school=slug` or the subdomain.

## Run locally

```
npm run dev      # web on 5173, API on 3001
```

## Production

### Vercel (web + API in one project)

The repo is set up for a single Vercel project:

- `vercel.json` builds the Vite app into `dist/` and the API into `server/dist/`.
- `api/index.ts` exposes the Hono app as a Node function. `/api/*` and `/webhooks/*`
  are rewritten to it, and every other path falls back to the SPA.
- Import the GitHub repo in Vercel. The framework preset is Vite and the build command
  lives in `vercel.json`.

Set these environment variables for Production (and Preview if you use it):

| Name | Value |
|---|---|
| `DEPLOYMENT_MODE` | `saas` or `single` |
| `DATABASE_URL` | pooled Neon connection (`schoolos_app`) |
| `DIRECT_DATABASE_URL` | direct Neon connection (auth + migrations) |
| `BETTER_AUTH_SECRET` | 32+ random characters |
| `APP_URL` | the deployed origin, e.g. `https://your-app.vercel.app` |
| `WEB_URL` | the same origin (trusted cookies/origins) |
| `PAYSTACK_SECRET_KEY` | when online payments go live |
| `TERMII_API_KEY`, `TERMII_SENDER_ID` | optional SMS |
| `SENDGRID_API_KEY`, `MAIL_FROM` | optional email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional Google SSO |
| `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` | optional Microsoft SSO (tenant defaults to `common`) |

SSO callback URLs to register with the provider:
`https://<your-domain>/api/auth/callback/google` and
`https://<your-domain>/api/auth/callback/microsoft`. The login page shows a provider
button only when its credentials are set.

Before the first deploy, run migrations from a machine with the direct URL:

```
npm --workspace server run db:migrate
```

Point payment webhooks at `https://<your-domain>/webhooks/payments/<provider>`.

### Long-running Node host

```
npm run build    # static web assets in dist/
npm --workspace server run start
```

- Web: serve `dist/` from any static host or CDN.
- API: run the Hono server on any Node host (Render, Railway, Fly, VPS).
- Set all environment variables on the host.
- Use the pooled connection for the API and the direct one only for migrations.
- Keep `.env` out of version control. Rotate `BETTER_AUTH_SECRET` only with a plan for
  invalidating sessions.

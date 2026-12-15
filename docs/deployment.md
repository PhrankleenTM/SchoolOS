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

# SchoolOS

School management system MVP. One login for every school function: students, staff,
attendance, assessments, exams (including computer based tests), results and report
cards, fees and payments. Runs as a SaaS (many schools) or a single school deployment,
switched with `DEPLOYMENT_MODE`.

## Stack

- Web: React, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS, Lucide, Recharts
- API: Hono on Node, Better Auth, Zod
- Database: Neon Postgres with Drizzle ORM and Row Level Security
- Payments: pluggable providers (Paystack implemented, Monnify and Flutterwave stubs)
- Tests: Vitest

## Setup

Requires Node 22 or newer.

```
npm install
copy .env.example .env
```

Fill `.env` with the Neon pooled and direct connection strings, a `BETTER_AUTH_SECRET`
of at least 32 characters, and `DEPLOYMENT_MODE`.

```
npm --workspace server run db:migrate
npm --workspace server run db:seed
```

## Run

```
npm run dev
```

Web at http://localhost:5173, API at http://localhost:3001.

## Scripts

```
npm run dev          # web and API together
npm run build        # typecheck and production build
npm run lint
npm run typecheck
npm test             # RLS, setup and payment unit tests
```

Database scripts live in `server/package.json`: `db:generate`, `db:migrate`, `db:seed`,
`db:studio`.

## Demo logins

After seeding:

- School admin: `principal@greenfield.test`
- Teacher: `ada@greenfield.test`
- Student: `GRE/2026/0001`

Demo passwords are defined in `server/src/db/seed.ts`.

## Structure

```
src/        React app (app, features, components, lib)
server/     Hono API (routes, db schema and migrations, payments)
docs/       design system, permissions, ERD, deployment, SaaS vs single
```

## Docs

- `docs/design-system.md`
- `docs/permissions.md`
- `docs/erd.md`
- `docs/deployment.md`
- `docs/saas-vs-single.md`
- `docs/adding-a-payment-provider.md`
- `PROJECT.md` for current status and history

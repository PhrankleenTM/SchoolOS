# SaaS vs Single Tenant

The same codebase runs in both modes. `DEPLOYMENT_MODE=saas | single` is validated at
startup and exposed through `isSaas()` / `isSingle()` in `server/src/config.ts`.

## Principle

One codebase, one schema, one build. The mode is configuration, not a fork. Every table
already carries `school_id`, so the database shape never changes.

## Data

- `single`: exactly one active school exists. It is the default school for every request.
- `saas`: many schools, each with a slug, plan and feature flags.
- Switching never deletes schools. Extra schools are marked inactive.

## Auth and session

- One `users` table with registration number, email and phone identifiers.
- `single`: the school is resolved automatically. The login form is identifier plus
  password.
- `saas`: the school is resolved first (subdomain, `?school=slug`, or school code), then
  the identifier lookup is scoped to that school.
- The session carries `user_id`, `school_id` and role. `super_admin` only exists in
  `saas`.

## Isolation

The same RLS policies in both modes. Each request runs in a transaction with
`app.school_id`, `app.user_id` and `app.role` from the verified session. The client never
sends `school_id`.

## Feature flags

`school_features` drives modules (`cbt`, `fees`, `parent_portal`, `report_cards`,
`sms_notifications`, `custom_branding`). `single`: all on. `saas`: driven by the plan.

## UI

One app shell with role based routing. Super admin routes are registered only in `saas`.
The setup wizard is first-run setup in `single` and tenant creation in `saas`. Branding
uses the school logo in `single`, and platform brand plus school brand in `saas`.

## Switching modes

- `single` to `saas`: set the env var, create a super admin, keep the existing school as
  tenant 1, optionally assign a plan. Restart. No schema change.
- `saas` to `single`: choose the owning school, set the env var and the default school,
  mark the others inactive. Restart.

Startup guardrails (planned): `single` must have exactly one active default school;
`saas` must have at least one super admin. The RLS test suite runs against the same
database in both modes.

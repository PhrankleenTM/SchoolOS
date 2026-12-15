create schema if not exists app;

create or replace function app.current_school_id() returns uuid
language sql stable
as $$ select nullif(current_setting('app.school_id', true), '')::uuid $$;

create or replace function app.current_role() returns text
language sql stable
as $$ select nullif(current_setting('app.role', true), '') $$;

-- schools: public read for login resolution, tenant or operator writes
alter table schools enable row level security;
alter table schools force row level security;

drop policy if exists schools_read on schools;
create policy schools_read on schools for select
  using (
    status = 'active'
    or id = app.current_school_id()
    or app.current_role() = 'super_admin'
  );

drop policy if exists schools_write on schools;
create policy schools_write on schools for all
  using (id = app.current_school_id() or app.current_role() = 'super_admin')
  with check (id = app.current_school_id() or app.current_role() = 'super_admin');

-- users: platform accounts have a null school_id
alter table users enable row level security;
alter table users force row level security;

drop policy if exists users_tenant on users;
create policy users_tenant on users for all
  using (
    school_id = app.current_school_id()
    or app.current_role() in ('super_admin', 'service')
  )
  with check (
    school_id = app.current_school_id()
    or app.current_role() in ('super_admin', 'service')
  );

-- webhook events: written by the payment service, read per tenant
alter table webhook_events enable row level security;
alter table webhook_events force row level security;

drop policy if exists webhook_events_service on webhook_events;
create policy webhook_events_service on webhook_events for all
  using (app.current_role() = 'service')
  with check (app.current_role() = 'service');

drop policy if exists webhook_events_read on webhook_events;
create policy webhook_events_read on webhook_events for select
  using (school_id = app.current_school_id() or app.current_role() = 'super_admin');

-- every other table with school_id gets the same tenant policy
do $$
declare t record;
begin
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb
      on tb.table_schema = c.table_schema and tb.table_name = c.table_name
    where c.table_schema = 'public'
      and c.column_name = 'school_id'
      and tb.table_type = 'BASE TABLE'
      and c.table_name not in ('users', 'webhook_events')
  loop
    execute format('alter table %I enable row level security', t.table_name);
    execute format('alter table %I force row level security', t.table_name);
    execute format('drop policy if exists tenant_isolation on %I', t.table_name);
    execute format(
      'create policy tenant_isolation on %I for all '
      'using (school_id = app.current_school_id() or app.current_role() = ''super_admin'') '
      'with check (school_id = app.current_school_id() or app.current_role() = ''super_admin'')',
      t.table_name
    );
  end loop;
end $$;

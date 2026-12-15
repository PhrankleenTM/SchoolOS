do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'schoolos_app') then
    create role schoolos_app login nosuperuser nobypassrls;
  end if;
end $$;

grant usage on schema public to schoolos_app;
grant usage on schema app to schoolos_app;
grant select, insert, update, delete on all tables in schema public to schoolos_app;
grant usage, select on all sequences in schema public to schoolos_app;
grant execute on all functions in schema app to schoolos_app;

alter default privileges in schema public
  grant select, insert, update, delete on tables to schoolos_app;
alter default privileges in schema public
  grant usage, select on sequences to schoolos_app;

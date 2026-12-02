-- Teste da 0003 (CI). Simula a função da plataforma e prova que o event trigger
-- continua funcionando depois que o EXECUTE é revogado.
create role h3_tester nologin;
grant usage, create on schema public to h3_tester;

create function public.rls_auto_enable() returns event_trigger
language plpgsql security definer set search_path = pg_catalog as $f$
declare cmd record;
begin
  for cmd in select * from pg_event_trigger_ddl_commands() where command_tag = 'CREATE TABLE' and schema_name = 'public' loop
    execute format('alter table %s enable row level security', cmd.object_identity);
  end loop;
end $f$;
-- Reproduz o ACL da função da plataforma (executável por PUBLIC, anon e authenticated).
grant execute on function public.rls_auto_enable() to public, anon, authenticated;
create event trigger h3_rls_auto on ddl_command_end when tag in ('CREATE TABLE') execute function public.rls_auto_enable();

do $$
begin
  if has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')
     and has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute') then
    raise notice 'PASS H19a: antes da 0003 a função é executável (reproduz o achado)';
  else raise exception 'FAIL H19a: premissa do teste não reproduzida'; end if;
end $$;

\i supabase/migrations/0003_rls_auto_enable.sql
\i supabase/migrations/0003_rls_auto_enable.sql

do $$
begin
  if has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')
     or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute')
     or exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                where p.oid = 'public.rls_auto_enable()'::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') then
    raise exception 'FAIL H19b: ainda executável por anon, authenticated ou PUBLIC';
  end if;
  raise notice 'PASS H19b: EXECUTE revogado de PUBLIC, anon e authenticated (migração idempotente)';
end $$;

set role h3_tester;
create table public.h3_probe (id int);
reset role;
do $$
begin
  if (select relrowsecurity from pg_class where oid = 'public.h3_probe'::regclass) then
    raise notice 'PASS H19c: o event trigger continua ativando RLS sem o EXECUTE';
  else raise exception 'FAIL H19c: event trigger deixou de funcionar'; end if;
end $$;
drop table public.h3_probe;
drop event trigger h3_rls_auto;
drop function public.rls_auto_enable();
drop owned by h3_tester;
drop role h3_tester;
do $$ begin raise notice 'PASS H19: fim do teste 0003'; end $$;

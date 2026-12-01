-- =====================================================================
-- TESTES DA MIGRAÇÃO 0002 (privilégios, RLS e escalada de privilégio).
-- Diferente de regras_criticas.sql, aqui as consultas rodam COM role
-- (authenticated/anon), então grants e RLS realmente valem.
-- Rodar depois de 0001, 0002, seed_usuarios_ci.sql e regras_criticas.sql.
-- Imprime PASS/FAIL; termina com "PASS H12".
-- =====================================================================
begin;

-- Executa um comando DML como uma role e devolve 'OK:<linhas>' ou 'ERR:<sqlstate>'.
create function pg_temp.try(p_role text, p_sub uuid, p_sql text) returns text
language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claims',
    case when p_sub is null then '' else json_build_object('sub', p_sub::text)::text end, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
    get diagnostics n = row_count;
    execute 'reset role';
    return 'OK:' || n;
  exception when others then
    execute 'reset role';
    return 'ERR:' || sqlstate;
  end;
end $$;

-- Executa uma consulta de 1 valor como uma role.
create function pg_temp.val(p_role text, p_sub uuid, p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claims',
    case when p_sub is null then '' else json_build_object('sub', p_sub::text)::text end, true);
  execute format('set local role %I', p_role);
  execute p_sql into v;
  execute 'reset role';
  return v;
end $$;

do $$
declare
  v_admin uuid; v_org uuid; v_part uuid; v_event uuid; v_idea uuid;
  v_mail text; r text; rec record; bad int;
begin
  select id into v_admin from auth.users where email like 'admin@%' limit 1;
  select id into v_org   from auth.users where email like 'org@%'   limit 1;
  select id into v_part  from auth.users where email like 'part@%'  limit 1;
  if v_admin is null or v_org is null or v_part is null then
    raise exception 'FAIL: rode seed_usuarios_ci.sql antes.';
  end if;
  select email into v_mail from auth.users where id = v_admin;

  -- Estado base (como dono): admin, organizador e participante.
  update public.profiles set role = 'admin' where id = v_admin;
  update public.profiles set role = 'organizador' where id = v_org;
  update public.profiles set role = 'participante' where id = v_part;

  -- H1: nenhuma função SECURITY DEFINER é executável por anon.
  bad := 0;
  for rec in select p.oid, p.oid::regprocedure::text as sig
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.prosecdef loop
    if has_function_privilege('anon', rec.oid, 'execute') then
      bad := bad + 1; raise notice 'FAIL H1: anon executa %', rec.sig;
    end if;
  end loop;
  if bad = 0 then raise notice 'PASS H1: anon sem EXECUTE em funções privilegiadas'; end if;

  -- H2: authenticated não executa as funções internas.
  bad := 0;
  for rec in select unnest(array[
      'public.promote_initial_admin(text)', 'public.log_action(text,text,uuid,jsonb)', 'public.handle_new_user()']) as sig loop
    if has_function_privilege('authenticated', rec.sig, 'execute') then
      bad := bad + 1; raise notice 'FAIL H2: authenticated executa %', rec.sig;
    end if;
  end loop;
  if bad = 0 then raise notice 'PASS H2: funções internas fechadas para authenticated'; end if;

  -- H3: anon sem privilégio em nenhuma tabela do schema public.
  bad := 0;
  for rec in select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relkind in ('r','v','m','p') loop
    if has_table_privilege('anon', rec.oid, 'select,insert,update,delete,truncate,references,trigger') then
      bad := bad + 1; raise notice 'FAIL H3: anon tem privilégio em %', rec.relname;
    end if;
    if has_table_privilege('authenticated', rec.oid, 'truncate,references,trigger') then
      bad := bad + 1; raise notice 'FAIL H3: authenticated tem truncate/references/trigger em %', rec.relname;
    end if;
  end loop;
  if bad = 0 then raise notice 'PASS H3: privilégios de tabela mínimos'; end if;

  -- H4: anon e participante não chamam promote_initial_admin.
  r := pg_temp.try('anon', null, format('select public.promote_initial_admin(%L)', v_mail));
  if r = 'ERR:42501' then raise notice 'PASS H4a: anon bloqueado'; else raise notice 'FAIL H4a: %', r; end if;
  r := pg_temp.try('authenticated', v_part, format('select public.promote_initial_admin(%L)', 'part@t'));
  if r = 'ERR:42501' then raise notice 'PASS H4b: participante bloqueado'; else raise notice 'FAIL H4b: %', r; end if;

  -- H5: promote_initial_admin se recusa quando já existe admin (mesmo como dono).
  begin
    perform public.promote_initial_admin('part@t');
    raise notice 'FAIL H5: promoveu com admin existente';
  exception when others then
    if sqlerrm like 'Já existe um administrador%' then raise notice 'PASS H5: bloqueada com admin existente';
    else raise notice 'FAIL H5: erro inesperado (%)', sqlerrm; end if;
  end;

  -- H6 (DB-02): participante NÃO consegue virar admin editando o próprio perfil.
  r := pg_temp.try('authenticated', v_part, format('update public.profiles set role = %L where id = %L', 'admin', v_part));
  if r = 'ERR:42501' then raise notice 'PASS H6: elevação de papel bloqueada';
  else raise notice 'FAIL H6: %', r; end if;
  if (select role::text from public.profiles where id = v_part) = 'participante' then
    raise notice 'PASS H6b: papel do participante intacto';
  else raise notice 'FAIL H6b: papel mudou'; end if;
  r := pg_temp.try('authenticated', v_part, format('update public.profiles set display_name = %L where id = %L', 'Novo nome', v_part));
  if r = 'OK:1' then raise notice 'PASS H7: participante edita o próprio nome (sem recursão de RLS)';
  else raise notice 'FAIL H7: %', r; end if;

  -- H8 (MIG-C): autor cria ideia, edita título, mas NÃO muda a etapa direto.
  r := pg_temp.try('authenticated', v_part, format('insert into public.ideas (title, author_id) values (%L, %L)', 'Ideia', v_part));
  if r = 'OK:1' then raise notice 'PASS H8a: autor cria ideia'; else raise notice 'FAIL H8a: %', r; end if;
  select id into v_idea from public.ideas where author_id = v_part limit 1;
  r := pg_temp.try('authenticated', v_part, format('update public.ideas set stage = %L where id = %L', 'execucao', v_idea));
  if r = 'ERR:42501' then raise notice 'PASS H8b: etapa direta bloqueada'; else raise notice 'FAIL H8b: %', r; end if;
  r := pg_temp.try('authenticated', v_part, format('update public.ideas set title = %L where id = %L', 'Ideia 2', v_idea));
  if r = 'OK:1' then raise notice 'PASS H8c: autor edita título'; else raise notice 'FAIL H8c: %', r; end if;

  -- H9: visibilidade de perfis: participante vê 1; organizador e admin veem todos.
  if pg_temp.val('authenticated', v_part, 'select count(*)::text from public.profiles') = '1' then
    raise notice 'PASS H9a: participante vê só o próprio perfil'; else raise notice 'FAIL H9a'; end if;
  if pg_temp.val('authenticated', v_org, 'select count(*)::text from public.profiles')::int >= 3 then
    raise notice 'PASS H9b: organizador vê todos'; else raise notice 'FAIL H9b'; end if;
  if pg_temp.val('authenticated', v_admin, 'select count(*)::text from public.profiles')::int >= 3 then
    raise notice 'PASS H9c: admin vê todos'; else raise notice 'FAIL H9c'; end if;

  -- H10 (MIG-D): organizador não reatribui o evento a outra pessoa.
  insert into public.events (title, starts_at, capacity, organizer_id, status)
  values ('Evento H', now() + interval '2 day', 5, v_org, 'aberto') returning id into v_event;
  r := pg_temp.try('authenticated', v_org, format('update public.events set organizer_id = %L where id = %L', v_part, v_event));
  if r = 'ERR:42501' then raise notice 'PASS H10: reatribuição bloqueada'; else raise notice 'FAIL H10: %', r; end if;
  r := pg_temp.try('authenticated', v_org, format('update public.events set title = %L where id = %L', 'Evento H2', v_event));
  if r = 'OK:1' then raise notice 'PASS H10b: organizador edita o próprio evento'; else raise notice 'FAIL H10b: %', r; end if;

  -- H11: escrita direta em tabelas protegidas por RPC segue bloqueada.
  r := pg_temp.try('authenticated', v_part, format('insert into public.stamps (user_id, type, granted_by) values (%L, %L, %L)', v_part, 'executor', v_part));
  if r = 'ERR:42501' then raise notice 'PASS H11a: carimbo direto bloqueado'; else raise notice 'FAIL H11a: %', r; end if;
  r := pg_temp.try('authenticated', v_part, format('insert into public.audit_log (action, entity) values (%L, %L)', 'x', 'y'));
  if r = 'ERR:42501' then raise notice 'PASS H11b: auditoria direta bloqueada'; else raise notice 'FAIL H11b: %', r; end if;
  r := pg_temp.try('authenticated', v_part, 'select public.log_action(''x'',''y'',null)');
  if r = 'ERR:42501' then raise notice 'PASS H11c: log_action fechado'; else raise notice 'FAIL H11c: %', r; end if;

  raise notice 'PASS H12: fim da suíte de hardening';
end $$;

rollback;

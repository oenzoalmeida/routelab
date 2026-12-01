-- =====================================================================
-- PASSAPORTE ÁREA 51 — Migração 0002 (corretiva, hardening)
-- Não altera tabelas nem dados. Só privilégios, políticas e 2 funções.
-- Reversão: supabase/rollback/0002_down.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. FUNÇÕES: quem pode executar (PUBLIC, anon, authenticated)
-- No Supabase, anon e authenticated recebem EXECUTE direto por padrão;
-- revogar só de PUBLIC não basta.
-- ---------------------------------------------------------------------

-- Funções internas: nenhuma role de cliente executa (os RPCs abaixo as
-- chamam como dono; service_role e o SQL Editor continuam podendo).
revoke all on function public.log_action(text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.promote_initial_admin(text) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- RPCs de usuário: só usuários autenticados (cada uma ainda valida papel).
revoke all on function public.register_for_event(uuid) from public, anon;
revoke all on function public.cancel_registration(uuid) from public, anon;
revoke all on function public.confirm_attendance(uuid, uuid) from public, anon;
revoke all on function public.grant_stamp(uuid, stamp_type, text, uuid) from public, anon;
revoke all on function public.revoke_stamp(uuid, text) from public, anon;
revoke all on function public.set_user_role(uuid, user_role) from public, anon;
revoke all on function public.move_idea(uuid, text) from public, anon;
grant execute on function public.register_for_event(uuid) to authenticated;
grant execute on function public.cancel_registration(uuid) to authenticated;
grant execute on function public.confirm_attendance(uuid, uuid) to authenticated;
grant execute on function public.grant_stamp(uuid, stamp_type, text, uuid) to authenticated;
grant execute on function public.revoke_stamp(uuid, text) to authenticated;
grant execute on function public.set_user_role(uuid, user_role) to authenticated;
grant execute on function public.move_idea(uuid, text) to authenticated;

-- Auxiliares usados pelas políticas RLS: só authenticated (anon não tem
-- acesso às tabelas, então não avalia políticas).
revoke all on function public.my_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_organizer() from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_organizer() to authenticated;

-- Funções futuras não nascem executáveis por clientes. Cobre o padrão global
-- (PUBLIC recebe EXECUTE em toda função nova) e o do schema public, para os
-- donos que criam objetos no Supabase (postgres e, se existir, supabase_admin).
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    begin
      execute 'alter default privileges for role supabase_admin revoke execute on functions from public';
      execute 'alter default privileges for role supabase_admin in schema public revoke execute on functions from public, anon, authenticated';
      execute 'alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated';
      execute 'alter default privileges for role supabase_admin in schema public revoke all on sequences from anon, authenticated';
    exception when insufficient_privilege then
      raise notice 'sem permissão para ajustar default privileges de supabase_admin; confira pg_default_acl';
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. TABELAS: privilégios mínimos (RLS continua valendo por cima)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles, public.events, public.registrations, public.stamps,
  public.ideas, public.idea_history, public.app_settings, public.audit_log to authenticated;
-- O próprio usuário só altera o nome: papel nunca é atualizável pela API.
grant update (display_name) on public.profiles to authenticated;
grant insert, update, delete on public.events to authenticated;
-- Ideias: criar; editar só título e descrição (etapa só via move_idea).
-- Criação: só título, descrição e autor; a etapa nasce 'ideacao' pelo default.
grant insert (title, description, author_id) on public.ideas to authenticated;
grant update (title, description) on public.ideas to authenticated;
-- Configurações: a política já limita a admin.
grant insert, update, delete on public.app_settings to authenticated;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. POLÍTICAS RLS
-- ---------------------------------------------------------------------

-- Eventos: organizador não pode reatribuir o evento a outra pessoa.
drop policy if exists "organizador edita seus eventos; admin edita todos" on public.events;
create policy "organizador edita seus eventos; admin edita todos"
  on public.events for update
  using (organizer_id = auth.uid() or public.is_admin())
  with check (organizer_id = auth.uid() or public.is_admin());

-- Ideias: WITH CHECK explícito (a etapa já não é atualizável por coluna).
drop policy if exists "ideias: autor edita título/descrição" on public.ideas;
create policy "ideias: autor edita título/descrição"
  on public.ideas for update
  using (author_id = auth.uid() or public.is_organizer())
  with check (author_id = auth.uid() or public.is_organizer());

-- Ideias: criar só como o próprio autor e só na etapa inicial.
drop policy if exists "ideias: participante cria a sua" on public.ideas;
create policy "ideias: participante cria a sua"
  on public.ideas for insert
  with check (author_id = auth.uid() and stage = 'ideacao');

-- DB-02 (comprovado pelo CI): a política de UPDATE de profiles consultava a
-- própria tabela (subselect em profiles) e o Postgres aborta com 42P17
-- "infinite recursion detected in policy". Troca pelo auxiliar SECURITY
-- DEFINER my_role(), que não passa por RLS. Papel continua não editável
-- (o grant de UPDATE é só da coluna display_name).
drop policy if exists "perfil próprio: atualizar nome" on public.profiles;
create policy "perfil próprio: atualizar nome"
  on public.profiles for update
  using (auth.uid() = id)
  with check (id = auth.uid() and role = public.my_role());

-- Perfis (menor privilégio): o admin lê todos (painel de papéis); o
-- organizador lê SÓ os perfis de quem tem inscrição em evento dele (lista
-- de presença). Participante continua vendo só o próprio perfil.
drop policy if exists "perfil: organizador e admin leem todos" on public.profiles;
drop policy if exists "perfil: admin lê todos; organizador lê seus inscritos" on public.profiles;
create policy "perfil: admin lê todos; organizador lê seus inscritos"
  on public.profiles for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.registrations r
      join public.events e on e.id = r.event_id
      where r.user_id = profiles.id and e.organizer_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------
-- 4. FUNÇÕES CORRIGIDAS
-- ---------------------------------------------------------------------

-- Nome do perfil: limita tamanho e nunca grava NULL.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80)
  );
  return new;
end;
$$;

-- Admin inicial: só funciona enquanto NÃO existe nenhum admin, e só pelo
-- SQL Editor / service_role (sem EXECUTE para anon e authenticated).
create or replace function public.promote_initial_admin(p_email text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare v_id uuid; v_rows int;
begin
  -- Serializa chamadas simultâneas: só uma passa por vez.
  perform pg_advisory_xact_lock(hashtext('promote_initial_admin'));
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'Já existe um administrador. Use set_user_role.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'Usuário ainda não se cadastrou'; end if;
  update public.profiles set role = 'admin', updated_at = now() where id = v_id;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Perfil do usuário não existe'; end if;
  perform public.log_action('promote_initial_admin', 'profile', v_id, jsonb_build_object('email', p_email));
end;
$$;
revoke all on function public.promote_initial_admin(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. NOMES DE ORGANIZADORES E AUTORES (sem ampliar acesso a profiles)
-- View só com id e display_name, só de quem organiza evento ou autora
-- ideia. Sem papel, sem datas. Só authenticated lê.
-- ---------------------------------------------------------------------
create or replace view public.public_names as
  select p.id, p.display_name
  from public.profiles p
  where p.id in (select organizer_id from public.events)
     or p.id in (select author_id from public.ideas);
revoke all on public.public_names from public, anon, authenticated;
grant select on public.public_names to authenticated;

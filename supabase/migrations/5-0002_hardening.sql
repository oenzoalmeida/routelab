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

-- Funções futuras no schema public não nascem executáveis por clientes.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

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
grant insert on public.ideas to authenticated;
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

-- Perfis: organizador e admin enxergam todos (lista de presença, painel
-- admin e métricas). Participante continua vendo só o próprio perfil.
create policy "perfil: organizador e admin leem todos"
  on public.profiles for select
  using (public.is_organizer());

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
declare v_id uuid;
begin
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'Já existe um administrador. Use set_user_role.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(p_email);
  if v_id is null then raise exception 'Usuário ainda não se cadastrou'; end if;
  update public.profiles set role = 'admin', updated_at = now() where id = v_id;
  perform public.log_action('promote_initial_admin', 'profile', v_id, jsonb_build_object('email', p_email));
end;
$$;
revoke all on function public.promote_initial_admin(text) from public, anon, authenticated;

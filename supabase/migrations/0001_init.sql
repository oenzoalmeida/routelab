-- =====================================================================
-- PASSAPORTE ÁREA 51 — Migração inicial
-- Schema, perfis, RLS, funções seguras (RPC) e auditoria.
-- Executar no SQL Editor do Supabase ou via `supabase db push`.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. PERFIS DE USUÁRIO
-- ---------------------------------------------------------------------
create type user_role as enum ('participante', 'organizador', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role user_role not null default 'participante',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "perfil próprio: leitura"
  on public.profiles for select
  using (auth.uid() = id);

create policy "perfil próprio: atualizar nome"
  on public.profiles for update
  using (auth.uid() = id)
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));

-- Perfis são criados por trigger no signup. Ninguém insere/edita papéis
-- por RLS: somente admin via RPC auditorada (set_user_role).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Funções auxiliares de papel (SECURITY DEFINER, leitura de confiança)
create or replace function public.my_role()
returns user_role
language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false) $$;

create or replace function public.is_organizer()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select role in ('organizador','admin') from public.profiles where id = auth.uid()), false) $$;

-- ---------------------------------------------------------------------
-- 2. EVENTOS
-- ---------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  starts_at timestamptz not null,
  location text not null default '',
  organizer_id uuid not null references public.profiles(id),
  capacity int not null check (capacity > 0),
  status text not null default 'aberto' check (status in ('rascunho','aberto','encerrado','cancelado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.events enable row level security;

create policy "eventos: leitura pública dos abertos"
  on public.events for select
  using (status in ('aberto','encerrado','cancelado') or organizer_id = auth.uid() or public.is_admin());

create policy "organizador cria seus eventos"
  on public.events for insert
  with check (organizer_id = auth.uid() and public.is_organizer());

create policy "organizador edita seus eventos; admin edita todos"
  on public.events for update
  using (organizer_id = auth.uid() or public.is_admin());

create policy "admin exclui eventos"
  on public.events for delete
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3. INSCRIÇÕES
-- ---------------------------------------------------------------------
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'confirmada' check (status in ('confirmada','cancelada')),
  registered_at timestamptz not null default now(),
  cancelled_at timestamptz,
  attendance_confirmed_by uuid references public.profiles(id),
  attendance_confirmed_at timestamptz,
  unique (event_id, user_id)
);

alter table public.registrations enable row level security;

create policy "inscrições: participante vê as suas"
  on public.registrations for select
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.events e where e.id = event_id and e.organizer_id = auth.uid())
  );

-- Inserção/cancelamento SOMENTE via RPC (register_for_event /
-- cancel_registration), que controla capacidade e duplicidade de forma
-- atômica. Sem policy de insert/update/delete.

-- ---------------------------------------------------------------------
-- 4. CARIMBOS
-- ---------------------------------------------------------------------
create type stamp_type as enum ('inscrito','presenca','ideador','colaborador','executor');

create table public.stamps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type stamp_type not null,
  origin text not null default '',           -- ex.: título do evento / ideia
  origin_id uuid,                            -- id do evento/ideia de origem
  status text not null default 'ativo' check (status in ('ativo','revogado')),
  granted_by uuid not null references public.profiles(id),
  granted_at timestamptz not null default now(),
  revoked_by uuid references public.profiles(id),
  revoked_at timestamptz,
  unique (user_id, type, origin_id)
);

alter table public.stamps enable row level security;

create policy "carimbos: dono vê os seus; organizadores e admin veem todos"
  on public.stamps for select
  using (user_id = auth.uid() or public.is_organizer());

-- Concessão/revogação SOMENTE via RPC auditorada (grant_stamp/revoke_stamp).

-- ---------------------------------------------------------------------
-- 5. IDEIAS (Kanban)
-- ---------------------------------------------------------------------
create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  author_id uuid not null references public.profiles(id),
  stage text not null default 'ideacao' check (stage in ('ideacao','planejamento','agendamento','execucao')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ideas enable row level security;

create policy "ideias: leitura autenticada"
  on public.ideas for select using (auth.uid() is not null);

create policy "ideias: participante cria a sua"
  on public.ideas for insert
  with check (author_id = auth.uid());

create policy "ideias: autor edita título/descrição"
  on public.ideas for update
  using (author_id = auth.uid() or public.is_organizer());

-- Movimentação de etapa SOMENTE via RPC (move_idea), com auditoria.

create table public.idea_history (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  changed_by uuid not null references public.profiles(id),
  from_stage text,
  to_stage text not null,
  changed_at timestamptz not null default now()
);

alter table public.idea_history enable row level security;
create policy "histórico de ideias: leitura autenticada"
  on public.idea_history for select using (auth.uid() is not null);

-- ---------------------------------------------------------------------
-- 6. CONFIGURAÇÕES (regras experimentais)
-- ---------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

create policy "configurações: admin gerencia"
  on public.app_settings for all
  using (public.is_admin()) with check (public.is_admin());

insert into public.app_settings (key, value) values
  ('auto_stamp_inscrito', 'false'::jsonb),
  ('stamp_presenca_por_evento', 'true'::jsonb);

-- Leitura pública das regras (não são dados sensíveis):
create policy "configurações: leitura autenticada"
  on public.app_settings for select using (auth.uid() is not null);

-- ---------------------------------------------------------------------
-- 7. AUDITORIA
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigserial primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.audit_log enable row level security;
-- Escrita apenas por funções SECURITY DEFINER (sem policy de insert).
create policy "auditoria: leitura por admin"
  on public.audit_log for select using (public.is_admin());

create or replace function public.log_action(p_action text, p_entity text, p_entity_id uuid, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_details);
end;
$$;

-- ---------------------------------------------------------------------
-- 8. RPCs SEGURAS — inscrição, presença, carimbos, papéis, ideias
-- ---------------------------------------------------------------------

-- Inscrição com controle atômico de capacidade e duplicidade.
create or replace function public.register_for_event(p_event_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_count int; v_status text; v_auto bool;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado';
  end if;

  select status into v_status from public.events where id = p_event_id for update;
  if v_status is null then raise exception 'Evento inexistente'; end if;
  if v_status <> 'aberto' then raise exception 'Inscrições encerradas para este evento'; end if;

  if exists (select 1 from public.registrations where event_id = p_event_id and user_id = auth.uid() and status = 'confirmada') then
    raise exception 'Inscrição duplicada';
  end if;

  select count(*) into v_count
  from public.registrations
  where event_id = p_event_id and status = 'confirmada';

  if v_count >= (select capacity from public.events where id = p_event_id) then
    raise exception 'Capacidade esgotada';
  end if;

  insert into public.registrations (event_id, user_id, status)
  values (p_event_id, auth.uid(), 'confirmada')
  on conflict (event_id, user_id)
  do update set status = 'confirmada', cancelled_at = null, registered_at = now();

  select coalesce((value #>> '{}')::boolean, false) into v_auto
  from public.app_settings where key = 'auto_stamp_inscrito';

  if v_auto then
    insert into public.stamps (user_id, type, origin, origin_id, granted_by)
    values (auth.uid(), 'inscrito',
            (select title from public.events where id = p_event_id),
            p_event_id, auth.uid())
    on conflict (user_id, type, origin_id) do nothing;
  end if;

  perform public.log_action('register', 'event', p_event_id, jsonb_build_object('user', auth.uid()));
end;
$$;

-- Cancelamento de inscrição (próprio usuário).
create or replace function public.cancel_registration(p_event_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  update public.registrations
     set status = 'cancelada', cancelled_at = now()
   where event_id = p_event_id and user_id = auth.uid() and status = 'confirmada';
  if not found then raise exception 'Inscrição não encontrada'; end if;
  perform public.log_action('cancel_registration', 'event', p_event_id, jsonb_build_object('user', auth.uid()));
end;
$$;

-- Confirmação de presença: organizador do evento ou admin. Um único
-- carimbo de Presença por evento/participante.
create or replace function public.confirm_attendance(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_organizer uuid; v_count int;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;

  select organizer_id into v_organizer from public.events where id = p_event_id;
  if v_organizer is null then raise exception 'Evento inexistente'; end if;
  if not public.is_admin() and v_organizer <> auth.uid() then
    raise exception 'Somente o organizador ou um administrador pode confirmar presença';
  end if;

  select count(*) into v_count from public.registrations
  where event_id = p_event_id and user_id = p_user_id and status = 'confirmada';
  if v_count = 0 then raise exception 'Participante não está inscrito neste evento'; end if;

  update public.registrations
     set attendance_confirmed_by = auth.uid(),
         attendance_confirmed_at = now()
   where event_id = p_event_id and user_id = p_user_id
     and attendance_confirmed_at is null;

  if not found then raise exception 'Presença já confirmada'; end if;

  insert into public.stamps (user_id, type, origin, origin_id, granted_by)
  values (p_user_id, 'presenca',
          (select title from public.events where id = p_event_id),
          p_event_id, auth.uid())
  on conflict (user_id, type, origin_id)
  do update set status = 'ativo', revoked_by = null, revoked_at = null;

  perform public.log_action('confirm_attendance', 'event', p_event_id,
                            jsonb_build_object('target_user', p_user_id));
end;
$$;

-- Concessão de carimbo: organizador/admin não pode carimbar a si mesmo.
create or replace function public.grant_stamp(p_user_id uuid, p_type stamp_type, p_origin text, p_origin_id uuid default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if not public.is_organizer() then raise exception 'Sem permissão para conceder carimbos'; end if;
  if p_user_id = auth.uid() and not public.is_admin() then
    raise exception 'Não é possível conceder carimbo a si mesmo';
  end if;

  insert into public.stamps (user_id, type, origin, origin_id, granted_by)
  values (p_user_id, p_type, p_origin, p_origin_id, auth.uid())
  on conflict (user_id, type, origin_id)
  do update set status = 'ativo', revoked_by = null, revoked_at = null;

  perform public.log_action('grant_stamp', 'stamp', p_user_id,
    jsonb_build_object('type', p_type, 'origin', p_origin));
end;
$$;

-- Revogação de carimbo: apenas admin.
create or replace function public.revoke_stamp(p_stamp_id uuid, p_reason text default '')
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Somente administradores revogam carimbos'; end if;
  update public.stamps
     set status = 'revogado', revoked_by = auth.uid(), revoked_at = now()
   where id = p_stamp_id and status = 'ativo';
  if not found then raise exception 'Carimbo não encontrado ou já revogado'; end if;
  perform public.log_action('revoke_stamp', 'stamp', p_stamp_id, jsonb_build_object('reason', p_reason));
end;
$$;

-- Alteração de papel: apenas admin, auditorada. Nada automático por nome/e-mail.
create or replace function public.set_user_role(p_user_id uuid, p_role user_role)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Somente administradores alteram papéis'; end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  if not found then raise exception 'Usuário não encontrado'; end if;
  perform public.log_action('set_user_role', 'profile', p_user_id, jsonb_build_object('new_role', p_role));
end;
$$;

-- Movimentação de ideia no Kanban: autor pode retirar; organizadores movem.
create or replace function public.move_idea(p_idea_id uuid, p_stage text)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_from text; v_author uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  if p_stage not in ('ideacao','planejamento','agendamento','execucao') then
    raise exception 'Etapa inválida';
  end if;

  select stage, author_id into v_from, v_author from public.ideas where id = p_idea_id;
  if v_from is null then raise exception 'Ideia não encontrada'; end if;

  if not public.is_organizer() and v_author <> auth.uid() then
    raise exception 'Sem permissão para mover esta ideia';
  end if;
  if v_author = auth.uid() and not public.is_organizer() and p_stage <> 'ideacao' then
    raise exception 'Autores podem apenas devolver a ideia à Ideação';
  end if;

  update public.ideas set stage = p_stage, updated_at = now() where id = p_idea_id;
  insert into public.idea_history (idea_id, changed_by, from_stage, to_stage)
  values (p_idea_id, auth.uid(), v_from, p_stage);
  perform public.log_action('move_idea', 'idea', p_idea_id,
    jsonb_build_object('from', v_from, 'to', p_stage));
end;
$$;

-- ---------------------------------------------------------------------
-- 9. BOOTSTRAP DO ADMIN PRINCIPAL (executar manualmente, uma única vez)
-- ---------------------------------------------------------------------
-- Ricardo Agostinho NÃO recebe privilégios automaticamente. Após ele
-- criar a conta normalmente (signup), execute UMA VEZ no SQL Editor,
-- logado com a service_role ou dentro do Studio:
--
--   select public.promote_initial_admin('email-de-ricardo@exemplo.com');
--
create or replace function public.promote_initial_admin(p_email text)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(p_email);
  if v_id is null then raise exception 'Usuário ainda não se cadastrou'; end if;
  update public.profiles set role = 'admin', updated_at = now() where id = v_id;
  perform public.log_action('promote_initial_admin', 'profile', v_id, jsonb_build_object('email', p_email));
end;
$$;
revoke all on function public.promote_initial_admin(text) from public, authenticated;

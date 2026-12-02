-- 0005 (#242): carimbos automáticos controlados pelo banco.
--
-- Regras documentadas (docs/ARQUITETURA.md): o carimbo Inscrito automático é
-- uma regra experimental em app_settings (auto_stamp_inscrito), concedida pela
-- própria RPC de inscrição, idempotente por (usuário, tipo, origem).
-- Decisão do usuário (02/12): ligar essa regra e conceder Ideador na primeira
-- ideia válida. Presença continua só por confirmação do organizador.
--
-- Garantias:
--  * Só funções SECURITY DEFINER inserem carimbos (stamps segue sem INSERT
--    direto para authenticated).
--  * Inscrito: um por (usuário, evento). Cancelar a inscrição revoga o carimbo
--    (quem cancela é o revogador); reinscrever reativa só esse caso. Um carimbo
--    revogado por admin nunca é reativado por reinscrição.
--  * Ideador: um por usuário (índice único parcial), concedido por trigger no
--    INSERT em ideas. Ideia com título em branco não conta. Excluir a ideia ou
--    criar outras não gera novo carimbo; revogação por admin também não volta.

insert into public.app_settings (key, value) values
  ('auto_stamp_ideador', 'true'::jsonb)
on conflict (key) do nothing;

update public.app_settings set value = 'true'::jsonb where key = 'auto_stamp_inscrito';

create unique index if not exists stamps_ideador_unico
  on public.stamps (user_id) where type = 'ideador';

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
    on conflict (user_id, type, origin_id) do update
      set status = 'ativo', revoked_by = null, revoked_at = null
      where public.stamps.status = 'revogado'
        and public.stamps.revoked_by = public.stamps.user_id;
  end if;

  perform public.log_action('register', 'event', p_event_id, jsonb_build_object('user', auth.uid()));
end;
$$;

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

  -- Inscrição cancelada não sustenta o carimbo Inscrito (evita farm por
  -- inscrever/cancelar). Presença, se já confirmada, não é tocada.
  update public.stamps
     set status = 'revogado', revoked_by = auth.uid(), revoked_at = now()
   where user_id = auth.uid() and type = 'inscrito'
     and origin_id = p_event_id and status = 'ativo';

  perform public.log_action('cancel_registration', 'event', p_event_id, jsonb_build_object('user', auth.uid()));
end;
$$;

create or replace function public.grant_ideador_on_first_idea()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_auto bool; v_rows int;
begin
  select coalesce((value #>> '{}')::boolean, false) into v_auto
  from public.app_settings where key = 'auto_stamp_ideador';
  if not v_auto then return new; end if;
  if btrim(new.title) = '' then return new; end if;

  insert into public.stamps (user_id, type, origin, origin_id, granted_by)
  values (new.author_id, 'ideador', left(new.title, 120), new.id, new.author_id)
  on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then
    perform public.log_action('auto_stamp', 'stamp', new.author_id, jsonb_build_object('type', 'ideador', 'idea', new.id));
  end if;
  return new;
end;
$$;

revoke all on function public.grant_ideador_on_first_idea() from public, anon, authenticated;

drop trigger if exists trg_ideador_primeira_ideia on public.ideas;
create trigger trg_ideador_primeira_ideia
  after insert on public.ideas
  for each row execute function public.grant_ideador_on_first_idea();

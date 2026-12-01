-- =====================================================================
-- TESTES DAS REGRAS CRÍTICAS NO BANCO — executar no SQL Editor do
-- Supabase DEPOIS de aplicar a migração 0001_init.sql e criar ao menos
-- 3 usuários de teste (admin@t, org@t, part@t — senha comum, ex.: teste123).
-- O bloco é autocontido: promove o admin@ (service_role no SQL Editor)
-- e alterna o usuário autenticado (request.jwt.claims) por cenário.
-- Cada bloco imprime PASS/FAIL. Todos devem terminar em PASS.
-- Requer pgTAP? Não — usa apenas DO + RAISE.
-- =====================================================================

begin;

do $$
declare
  v_admin uuid; v_org uuid; v_part uuid; v_event uuid; v_admin_email text;
begin
  select id into v_admin from auth.users where email like 'admin@%' limit 1;
  select id into v_org   from auth.users where email like 'org@%'   limit 1;
  select id into v_part  from auth.users where email like 'part@%'  limit 1;
  if v_admin is null or v_org is null or v_part is null then
    raise exception 'FAIL: crie usuários admin@…, org@… e part@… antes de rodar.';
  end if;
  select email into v_admin_email from auth.users where id = v_admin;

  -- Bootstrap: promoção inicial do admin (só roda como service_role/owner)
  -- e sessão autenticada como admin para as operações de setup.
  perform public.promote_initial_admin(v_admin_email);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  perform public.set_user_role(v_org, 'organizador');

  insert into public.events (title, starts_at, capacity, organizer_id, status)
  values ('Evento Teste', now() + interval '1 day', 1, v_org, 'aberto')
  returning id into v_event;

  -- Inscrição válida do participante (ocupa a única vaga).
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  perform public.register_for_event(p_event_id := v_event);

  -- T1: capacidade 1 — inscrição de outro usuário deve falhar por lotação
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  begin
    perform public.register_for_event(p_event_id := v_event);
    raise exception 'FAIL T1: capacidade não respeitada';
  exception when others then
    if sqlerrm = 'Capacidade esgotada' then
      raise notice 'PASS T1: capacidade respeitada (%)', sqlerrm;
    else
      raise exception 'FAIL T1: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T2: inscrição duplicada falha (mesmo usuário, vaga existente)
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  begin
    perform public.register_for_event(p_event_id := v_event);
    raise exception 'FAIL T2: duplicidade aceita';
  exception when others then
    if sqlerrm = 'Inscrição duplicada' then
      raise notice 'PASS T2: duplicidade bloqueada (%)', sqlerrm;
    else
      raise exception 'FAIL T2: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T3: presença dupla falha; carimbo único
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  perform public.confirm_attendance(v_event, v_part);
  begin
    perform public.confirm_attendance(v_event, v_part);
    raise exception 'FAIL T3: presença dupla aceita';
  exception when others then
    if sqlerrm = 'Presença já confirmada' then
      raise notice 'PASS T3: presença única garantida (%)', sqlerrm;
    else
      raise exception 'FAIL T3: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T4: participante não confirma presença de ninguém
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  begin
    perform public.confirm_attendance(v_event, v_part);
    raise exception 'FAIL T4: participante confirmou a própria presença';
  exception when others then
    if sqlerrm = 'Somente o organizador ou um administrador pode confirmar presença' then
      raise notice 'PASS T4: participante bloqueado (%)', sqlerrm;
    else
      raise exception 'FAIL T4: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T5: participante não concede carimbo
  begin
    perform public.grant_stamp(v_part, 'executor', 'teste');
    raise exception 'FAIL T5: participante concedeu carimbo';
  exception when others then
    if sqlerrm = 'Sem permissão para conceder carimbos' then
      raise notice 'PASS T5: carimbo bloqueado (%)', sqlerrm;
    else
      raise exception 'FAIL T5: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T6: organizador não carimba a si mesmo
  perform set_config('request.jwt.claims', json_build_object('sub', v_org::text)::text, true);
  begin
    perform public.grant_stamp(v_org, 'colaborador', 'teste');
    raise exception 'FAIL T6: organizador carimbou a si mesmo';
  exception when others then
    if sqlerrm = 'Não é possível conceder carimbo a si mesmo' then
      raise notice 'PASS T6: auto-carimbo bloqueado (%)', sqlerrm;
    else
      raise exception 'FAIL T6: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T7: apenas admin revoga
  begin
    perform public.revoke_stamp('00000000-0000-0000-0000-000000000001');
    raise exception 'FAIL T7: não-admin revogou carimbo';
  exception when others then
    if sqlerrm = 'Somente administradores revogam carimbos' then
      raise notice 'PASS T7: revogação restrita (%)', sqlerrm;
    else
      raise exception 'FAIL T7: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T8: apenas admin muda papéis
  begin
    perform public.set_user_role(v_part, 'admin');
    raise exception 'FAIL T8: não-admin promoveu usuário';
  exception when others then
    if sqlerrm = 'Somente administradores alteram papéis' then
      raise notice 'PASS T8: promoção bloqueada (%)', sqlerrm;
    else
      raise exception 'FAIL T8: erro inesperado (%)', sqlerrm;
    end if;
  end;

  -- T9: auditoria registrou as ações
  if (select count(*) from public.audit_log) > 0 then
    raise notice 'PASS T9: auditoria populada';
  else
    raise exception 'FAIL T9: auditoria vazia';
  end if;

  raise notice '=== FIM DOS TESTES DE BANCO ===';
end $$;

-- Dados, papéis e logs criados nos testes não persistem.
rollback;

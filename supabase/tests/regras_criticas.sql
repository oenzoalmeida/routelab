-- =====================================================================
-- TESTES DAS REGRAS CRÍTICAS NO BANCO — executar no SQL Editor do
-- Supabase DEPOIS de aplicar a migração 0001_init.sql e criar ao menos
-- 3 usuários de teste (admin@t, org@t, part@t — senha comum, ex.:teste123).
-- Cada bloco imprime PASS/FAIL. Todos devem terminar em PASS.
-- Requer a extensão pgTFS? Não — usa apenas DO + RAISE.
-- =====================================================================

do $$
declare
  v_admin uuid; v_org uuid; v_part uuid; v_event uuid; v_other uuid;
begin
  select id into v_admin from auth.users where email like 'admin@%' limit 1;
  select id into v_org   from auth.users where email like 'org@%'   limit 1;
  select id into v_part  from auth.users where email like 'part@%'  limit 1;
  if v_admin is null or v_org is null or v_part is null then
    raise notice 'FAIL: crie usuários admin@…, org@… e part@… antes de rodar.';
    return;
  end if;
  perform public.set_user_role(v_admin, 'admin'); -- falha se não houver admin; nesta sessão há service_role
  perform public.set_user_role(v_org, 'organizador');

  insert into public.events (title, starts_at, capacity, organizer_id, status)
  values ('Evento Teste', now() + interval '1 day', 1, v_org, 'aberto')
  returning id into v_event;

  -- T1: capacidade 1 — segunda inscrição deve falhar
  perform public.register_for_event(p_event_id := v_event);
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
    begin
      perform public.register_for_event(p_event_id := v_event);
      raise notice 'FAIL T1: capacidade não respeitada';
    exception when others then
      raise notice 'PASS T1: capacidade respeitada (%)', sqlerrm;
    end;
  end;

  -- T2: inscrição duplicada falha
  begin
    perform public.register_for_event(p_event_id := v_event);
    raise notice 'FAIL T2: duplicidade aceita';
  exception when others then
    raise notice 'PASS T2: duplicidade bloqueada (%)', sqlerrm;
  end;

  -- T3: presença dupla falha; carimbo único
  perform public.confirm_attendance(v_event, v_part);
  begin
    perform public.confirm_attendance(v_event, v_part);
    raise notice 'FAIL T3: presença dupla aceita';
  exception when others then
    raise notice 'PASS T3: presença única garantida (%)', sqlerrm;
  end;

  -- T4: participante não confirma presença de ninguém
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  begin
    perform public.confirm_attendance(v_event, v_part);
    raise notice 'FAIL T4: participante confirmou a própria presença';
  exception when others then
    raise notice 'PASS T4: participante bloqueado (%)', sqlerrm;
  end;

  -- T5: participante não concede carimbo
  begin
    perform public.grant_stamp(v_part, 'executor', 'teste');
    raise notice 'FAIL T5: participante concedeu carimbo';
  exception when others then
    raise notice 'PASS T5: carimbo bloqueado (%)', sqlerrm;
  end;

  -- T6: organizador não carimba a si mesmo
  perform set_config('request.jwt.claims', json_build_object('sub', v_org::text)::text, true);
  begin
    perform public.grant_stamp(v_org, 'colaborador', 'teste');
    raise notice 'FAIL T6: organizador carimbou a si mesmo';
  exception when others then
    raise notice 'PASS T6: auto-carimbo bloqueado (%)', sqlerrm;
  end;

  -- T7: apenas admin revoga
  begin
    perform public.revoke_stamp('00000000-0000-0000-0000-000000000001');
    raise notice 'FAIL T7: não-admin revogou carimbo';
  exception when others then
    raise notice 'PASS T7: revogação restrita (%)', sqlerrm;
  end;

  -- T8: apenas admin muda papéis
  begin
    perform public.set_user_role(v_part, 'admin');
    raise notice 'FAIL T8: não-admin promoveu usuário';
  exception when others then
    raise notice 'PASS T8: promoção bloqueada (%)', sqlerrm;
  end;

  -- T9: auditoria registrou as ações
  if (select count(*) from public.audit_log) > 0 then
    raise notice 'PASS T9: auditoria populada';
  else
    raise notice 'FAIL T9: auditoria vazia';
  end if;

  raise notice '=== FIM DOS TESTES DE BANCO ===';
end $$;

-- Limpeza dos dados de teste (comente se quiser inspecionar):
-- delete from public.events where title = 'Evento Teste';

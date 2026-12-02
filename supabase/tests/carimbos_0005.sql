-- Testes da 0005 (#242): carimbos automáticos e escopo do organizador.
-- Roda no CI após as migrações 0001-0005 e a seed (admin@t, org@t, part@t).
-- Cada bloco imprime PASS ou aborta com FAIL. Tudo é revertido no final.
begin;

do $$
declare
  v_admin uuid; v_org uuid; v_part uuid; v_org2 uuid; v_part2 uuid;
  v_ev uuid; v_ev2 uuid; v_n int; v_st text; v_idea uuid;
begin
  select id into v_admin from auth.users where email = 'admin@t';
  select id into v_org   from auth.users where email = 'org@t';
  select id into v_part  from auth.users where email = 'part@t';
  insert into auth.users (email) values ('org2@t'), ('part2@t');
  select id into v_org2  from auth.users where email = 'org2@t';
  select id into v_part2 from auth.users where email = 'part2@t';

  perform public.promote_initial_admin('admin@t');
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  perform public.set_user_role(v_org, 'organizador');
  perform public.set_user_role(v_org2, 'organizador');

  perform set_config('request.jwt.claims', json_build_object('sub', v_org::text)::text, true);
  insert into public.events (title, starts_at, capacity, organizer_id, status)
    values ('Evento A', now() + interval '1 day', 5, v_org, 'aberto') returning id into v_ev;
  perform set_config('request.jwt.claims', json_build_object('sub', v_org2::text)::text, true);
  insert into public.events (title, starts_at, capacity, organizer_id, status)
    values ('Evento B', now() + interval '1 day', 5, v_org2, 'aberto') returning id into v_ev2;

  -- C0: regras ligadas
  select count(*) into v_n from public.app_settings
   where key in ('auto_stamp_inscrito','auto_stamp_ideador') and value = 'true'::jsonb;
  if v_n <> 2 then raise exception 'FAIL C0: regras automáticas não estão ligadas'; end if;
  raise notice 'PASS C0: auto_stamp_inscrito e auto_stamp_ideador ligados';

  -- C1: inscrição confirmada concede INSCRITO (uma linha, ativa)
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  perform public.register_for_event(v_ev);
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev and status = 'ativo';
  if v_n <> 1 then raise exception 'FAIL C1: INSCRITO não concedido (%)', v_n; end if;
  raise notice 'PASS C1: INSCRITO concedido na inscrição confirmada';

  -- C2: operação repetida não duplica nem concede de novo
  begin
    perform public.register_for_event(v_ev);
    raise exception 'FAIL C2: duplicidade aceita';
  exception when others then
    if sqlerrm <> 'Inscrição duplicada' then raise exception 'FAIL C2: erro inesperado (%)', sqlerrm; end if;
  end;
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev;
  if v_n <> 1 then raise exception 'FAIL C2: carimbo duplicado (%)', v_n; end if;
  raise notice 'PASS C2: repetição não duplica carimbo';

  -- C3: cancelar revoga o INSCRITO (sem concessão indevida)
  perform public.cancel_registration(v_ev);
  select status into v_st from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev;
  if v_st <> 'revogado' then raise exception 'FAIL C3: carimbo seguiu ativo após cancelar (%)', v_st; end if;
  raise notice 'PASS C3: cancelamento revoga INSCRITO';

  -- C4: reinscrição reativa a MESMA linha (sem duplicar)
  perform public.register_for_event(v_ev);
  select count(*), min(status) into v_n, v_st from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev;
  if v_n <> 1 or v_st <> 'ativo' then raise exception 'FAIL C4: reinscrição (% linhas, %)', v_n, v_st; end if;
  raise notice 'PASS C4: reinscrição reativa a mesma linha';

  -- C5: carimbo revogado por admin não volta com cancelar/reinscrever
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  perform public.revoke_stamp((select id from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev), 'teste');
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  perform public.cancel_registration(v_ev);
  perform public.register_for_event(v_ev);
  select status into v_st from public.stamps where user_id = v_part and type = 'inscrito' and origin_id = v_ev;
  if v_st <> 'revogado' then raise exception 'FAIL C5: revogação do admin foi desfeita (%)', v_st; end if;
  raise notice 'PASS C5: revogação por admin não é desfeita pelo usuário';

  -- C6: IDEADOR na primeira ideia; ideias seguintes não geram novo
  insert into public.ideas (title, description, author_id) values ('Primeira', 'x', v_part) returning id into v_idea;
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'ideador' and status = 'ativo';
  if v_n <> 1 then raise exception 'FAIL C6: IDEADOR não concedido (%)', v_n; end if;
  insert into public.ideas (title, description, author_id) values ('Segunda', 'y', v_part);
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'ideador';
  if v_n <> 1 then raise exception 'FAIL C6: IDEADOR duplicado (%)', v_n; end if;
  raise notice 'PASS C6: IDEADOR único por usuário';

  -- C7: ideia com título em branco não conta; a primeira válida conta
  perform set_config('request.jwt.claims', json_build_object('sub', v_part2::text)::text, true);
  insert into public.ideas (title, description, author_id) values ('   ', 'z', v_part2);
  select count(*) into v_n from public.stamps where user_id = v_part2 and type = 'ideador';
  if v_n <> 0 then raise exception 'FAIL C7: ideia em branco concedeu carimbo'; end if;
  insert into public.ideas (title, description, author_id) values ('Valida', 'z', v_part2);
  select count(*) into v_n from public.stamps where user_id = v_part2 and type = 'ideador' and status = 'ativo';
  if v_n <> 1 then raise exception 'FAIL C7: primeira ideia válida não concedeu'; end if;
  raise notice 'PASS C7: ideia em branco não conta; primeira válida conta';

  -- C8: excluir a ideia não reabre a concessão (nem concede de novo)
  reset role;
  delete from public.ideas where author_id = v_part2;
  perform set_config('request.jwt.claims', json_build_object('sub', v_part2::text)::text, true);
  insert into public.ideas (title, description, author_id) values ('Outra', 'z', v_part2);
  select count(*) into v_n from public.stamps where user_id = v_part2 and type = 'ideador';
  if v_n <> 1 then raise exception 'FAIL C8: exclusão/recriação alterou carimbos (%)', v_n; end if;
  raise notice 'PASS C8: exclusão e recriação não duplicam IDEADOR';

  -- C9: usuário comum não insere carimbo direto nem chama a função do trigger
  set local role authenticated;
  begin
    insert into public.stamps (user_id, type, origin, granted_by) values (v_part, 'executor', 'x', v_part);
    raise exception 'FAIL C9: INSERT direto em stamps permitido';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.grant_ideador_on_first_idea();
    raise exception 'FAIL C9: função de trigger executável por authenticated';
  exception when insufficient_privilege then null;
  end;
  reset role;
  raise notice 'PASS C9: sem INSERT direto e sem EXECUTE da função do trigger';

  -- C10: PRESENÇA continua dependendo do organizador do evento
  perform set_config('request.jwt.claims', json_build_object('sub', v_part::text)::text, true);
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'presenca';
  if v_n <> 0 then raise exception 'FAIL C10: presença concedida sem confirmação'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_org2::text)::text, true);
  begin
    perform public.confirm_attendance(v_ev, v_part);
    raise exception 'FAIL C10: organizador de outro evento confirmou presença';
  exception when others then
    if sqlerrm not like 'Somente o organizador%' then raise exception 'FAIL C10: erro inesperado (%)', sqlerrm; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_org::text)::text, true);
  perform public.confirm_attendance(v_ev, v_part);
  select count(*) into v_n from public.stamps where user_id = v_part and type = 'presenca' and status = 'ativo';
  if v_n <> 1 then raise exception 'FAIL C10: presença do organizador correto não concedeu'; end if;
  raise notice 'PASS C10: presença só pelo organizador do evento (ou admin)';

  -- C11: escopo do organizador no banco (RLS): org2 não vê inscritos do evento A
  perform set_config('request.jwt.claims', json_build_object('sub', v_org2::text)::text, true);
  set local role authenticated;
  select count(*) into v_n from public.registrations where event_id = v_ev;
  if v_n <> 0 then raise exception 'FAIL C11: organizador viu inscritos de evento alheio (%)', v_n; end if;
  update public.events set title = 'invadido' where id = v_ev;
  get diagnostics v_n = row_count;
  if v_n <> 0 then raise exception 'FAIL C11: organizador editou evento alheio'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_org::text)::text, true);
  set local role authenticated;
  select count(*) into v_n from public.registrations where event_id = v_ev;
  if v_n < 1 then raise exception 'FAIL C11: organizador não vê os próprios inscritos'; end if;
  reset role;
  raise notice 'PASS C11: organizador só vê/edita o que é seu; admin mantém visão geral';

  -- C12: admin vê todos os eventos e inscritos
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text)::text, true);
  set local role authenticated;
  select count(*) into v_n from public.registrations where event_id = v_ev;
  if v_n < 1 then raise exception 'FAIL C12: admin sem visão geral'; end if;
  reset role;
  raise notice 'PASS C12: visão geral do admin preservada';
end $$;

rollback;

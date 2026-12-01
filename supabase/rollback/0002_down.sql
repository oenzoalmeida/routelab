-- Reversão SEGURA da 0002.
-- Não devolve nenhum privilégio a PUBLIC, anon ou authenticated: os privilégios
-- endurecidos ficam como estão (reverter privilégios reabriria promote_initial_admin
-- e log_action). Só remove as políticas novas e restaura as originais da 0001.
-- Não altera tabelas nem dados.
drop policy if exists "perfil: admin lê todos; organizador lê inscritos dos seus eventos" on public.profiles;
drop policy if exists "perfil: organizador e admin leem todos" on public.profiles;
drop policy if exists "ideias: participante cria a sua" on public.ideas;
create policy "ideias: participante cria a sua"
  on public.ideas for insert with check (author_id = auth.uid());
drop policy if exists "organizador edita seus eventos; admin edita todos" on public.events;
create policy "organizador edita seus eventos; admin edita todos"
  on public.events for update
  using (organizer_id = auth.uid() or public.is_admin());
drop policy if exists "ideias: autor edita título/descrição" on public.ideas;
create policy "ideias: autor edita título/descrição"
  on public.ideas for update
  using (author_id = auth.uid() or public.is_organizer());
drop view if exists public.public_names;
-- Política de atualização de nome volta à forma da 0001 (a original tem recursão: use só se necessário).
drop policy if exists "perfil próprio: atualizar nome" on public.profiles;
create policy "perfil próprio: atualizar nome"
  on public.profiles for update
  using (auth.uid() = id)
  with check (id = auth.uid() and role = public.my_role());

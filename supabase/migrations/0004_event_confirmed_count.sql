-- #242: contagem de inscrições confirmadas visível a qualquer participante.
-- A RLS de registrations só deixa o participante ver a própria linha, então a
-- tela mostrava "0/N" para quem não estava inscrito. Função só de leitura,
-- devolve apenas o número (nenhum dado de outros usuários).
create or replace function public.event_confirmed_count(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int from public.registrations
  where event_id = p_event_id and status = 'confirmada';
$$;

revoke all on function public.event_confirmed_count(uuid) from public, anon;
grant execute on function public.event_confirmed_count(uuid) to authenticated;

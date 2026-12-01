-- Reversão da 0002 (volta aos privilégios padrão do Supabase).
-- ATENÇÃO: isto também devolve o EXECUTE inseguro de promote_initial_admin e log_action
-- a anon/authenticated. Se reverter, revogue de novo logo em seguida.
-- Não restaura as versões antigas das funções (as novas são compatíveis).
alter default privileges for role postgres in schema public grant execute on functions to public, anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;
drop policy if exists "perfil: organizador e admin leem todos" on public.profiles;

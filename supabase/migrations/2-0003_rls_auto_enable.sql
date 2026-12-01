-- =====================================================================
-- PASSAPORTE ÁREA 51 — Migração 0003 (corretiva)
-- Achado do Security Advisor do Supabase: public.rls_auto_enable() é uma função
-- criada pela própria plataforma (opção "Enable RLS automatically") e fica
-- executável por PUBLIC, anon e authenticated. É um helper de event trigger,
-- não precisa ser chamável pela API. Esta migração só revoga o EXECUTE.
-- Idempotente; não altera tabelas, dados nem o event trigger.
-- Se a função não existir (ex.: Postgres fora do Supabase), não faz nada.
-- Reversão: não é necessária (revogar EXECUTE não afeta o event trigger).
-- =====================================================================
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

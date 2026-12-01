# Testes de banco do #242: o que provam e o que não provam

## Provado no PostgreSQL descartável do CI (simulação)
- Papéis `anon`, `authenticated`, `service_role` criados como no Supabase (sem superuser e sem bypassrls; teste H0).
- `auth.uid()` simulado lendo `request.jwt.claims` (stub em `stub_auth_ci.sql`).
- Privilégios de função e tabela, RLS e escalada de papel, executando as consultas COM `set local role`.
- Falha de execução (`ON_ERROR_STOP`) ou de asserção (`raise exception 'FAIL...'`) reprova o CI.

## Só o Supabase real prova (não simulado)
- PostgREST/JWT reais, schema `auth` real e a trigger em `auth.users`.
- `default privileges` do dono `supabase_admin` (no CI só existe `postgres`).
- Extensões e roles internas do Supabase, e-mail de confirmação (SMTP) e sessão do navegador.
- Homologação funcional no app com usuários de teste: depende de autorização do Enzo.

CI verde não substitui a verificação dos privilégios efetivos no projeto Supabase criado.

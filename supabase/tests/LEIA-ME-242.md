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
- Homologação funcional no app com usuários de teste: autorizada pelo Enzo em 01/12 (somente contas fictícias, e-mails sob controle dele).

CI verde não substitui a verificação dos privilégios efetivos no projeto Supabase criado.

## Ambiente de homologação (preview)

O preview da branch `fix/242-manutencao-corretiva` usa o Supabase gratuito do projeto
(variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, somente URL e chave pública,
configuradas apenas para esta branch). Produção e domínio principal não foram alterados.

## Migrações 0004 e 0005 no CI
O job `db-rules` aplica 0001 a 0005 e roda `carimbos_0005.sql` (casos C0-C12, exige o marcador `PASS C12` e nenhum `FAIL`). Regra: migração só é aplicada ao Supabase depois do CI verde. Veja `docs/HOMOLOGACAO-242.md`.

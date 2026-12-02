# Arquitetura — Passaporte Área 51

## Visão geral

```
┌──────────────┐     HTTPS (anon key + JWT do usuário)
│ React/Vite   │ ───────────────────────────────────▶ Supabase
│ (Vercel)     │                                      ├─ Auth (e-mail/senha)
└──────────────┘                                      ├─ PostgreSQL + RLS
                                                      └─ RPCs SECURITY DEFINER
```

O frontend é somente uma camada de apresentação: **toda regra de negócio e
permissão é enforce no banco**. Mesmo que alguém manipule requisições, as
funções RPC revalidam `auth.uid()` e o papel do usuário antes de gravar.

## Modelo de dados (tabelas)

| Tabela | Papel |
|---|---|
| `profiles` | 1:1 com `auth.users`; guarda `display_name` e `role` |
| `events` | Título, descrição, data, local, responsável, capacidade, status |
| `registrations` | Inscrição por evento/usuário (única); guarda quem/quando confirmou presença |
| `stamps` | Carimbo por (usuário, tipo, origem) — único; status ativo/revogado |
| `ideas` / `idea_history` | Kanban e histórico de movimentações |
| `app_settings` | Regras experimentais (ex.: `auto_stamp_inscrito`) |
| `audit_log` | Trilha de auditoria de ações sensíveis |

## RPCs seguras (SECURITY DEFINER, com revalidação de papel)

| Função | Quem chama | Garantias |
|---|---|---|
| `register_for_event` | participante logado | status aberto, sem duplicidade, capacidade com `FOR UPDATE` (segura sob concorrência) |
| `cancel_registration` | próprio usuário | só a própria inscrição |
| `confirm_attendance` | organizador do evento ou admin | inscrição confirmada existente, presença única, carimbo `presenca` único |
| `grant_stamp` | organizador/admin | impede auto-carimbo (exceto admin), idempotente por origem |
| `revoke_stamp` | apenas admin | auditoria com motivo |
| `set_user_role` | apenas admin | auditoria |
| `move_idea` | organizador/admin (autor só devolve à Ideação) | histórico + auditoria |
| `promote_initial_admin` | service_role (uma vez) | bootstrap explícito do primeiro admin |

## Fluxo principal

Login → Evento → `register_for_event` → organizador vê inscritos →
`confirm_attendance` → carimbo Presença → Passaporte/Histórico.

## Decisões

- **Carimbo Inscrito automático** ligado pela migração 0005 (`app_settings.auto_stamp_inscrito = true`, concedido por `register_for_event`, revogado por `cancel_registration`);
  quando habilitado, a própria RPC de inscrição o concede (idempotente).
- **Sem pontuação/ranking** nesta versão, conforme regra do produto.
- **QR Code**: a origem do carimbo já referencia o evento (`origin_id`), o que
  permite futura validação por QR sem mudança de modelo.
- **Google Agenda**: link público `render?action=TEMPLATE` — sem OAuth, sem custo.

## Edição por outras IAs

Projeto padrão Vite/TS, sem abstrações proprietárias. Migrações SQL são
idempotentes o suficiente para leitura sequencial; novas regras devem entrar
como novas migrações (`0002_...`) e novas RPCs seguindo o mesmo padrão de
revalidação de papel + `log_action`.

## Carimbos automáticos (migração 0005, #242)
- INSCRITO: concedido pelo banco na inscrição confirmada. Cancelar revoga o carimbo do evento; reinscrever reativa o mesmo registro, exceto se um admin o revogou. Único por (usuário, tipo, origem).
- IDEADOR: um por usuário, na primeira ideia com título não vazio (trigger `grant_ideador_on_first_idea` e índice único parcial `stamps_ideador_unico`). Flag `app_settings.auto_stamp_ideador`.
- PRESENÇA: só via `confirm_attendance` (organizador do evento ou admin).
- COLABORADOR e EXECUTOR: sem alteração.
- Nenhum carimbo é concedido pelo frontend; usuários não têm INSERT em `stamps`.
- Meus eventos: a interface filtra por `organizer_id` para não-admin; inscrições, edição de evento e presença são limitadas ao organizador do evento (ou admin) por RLS/RPC.
- Nome exibido: `handle_new_user` usa `display_name` do cadastro (metadata), com prefixo do e-mail só como fallback.
- Evidências e incidente da aplicação antecipada da 0005: `docs/HOMOLOGACAO-242.md`.

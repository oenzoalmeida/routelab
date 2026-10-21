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

- **Carimbo Inscrito automático** desligado por padrão (`app_settings.auto_stamp_inscrito = false`);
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

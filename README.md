# 🛸 Passaporte Área 51

Aplicativo web de gamificação para registrar, reconhecer e incentivar a participação
em eventos, reuniões, projetos e iniciativas da comunidade Área 51.

## Stack

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS v4
- **Backend/DB/Auth:** Firebase (Authentication + Cloud Firestore + Security Rules) — plano Spark gratuito
- **Testes:** Vitest
- **Hospedagem:** Vercel (plano gratuito) — **https://passaporte-area-51.vercel.app**
- **Repositório:** GitHub (privado) — https://github.com/oenzoalmeida/passaporte-area-51

> Histórico: a primeira versão usava Supabase; a migração para Firebase foi concluída
> (integração Supabase totalmente removida).

## Funcionalidades

| Módulo | Descrição |
|---|---|
| Autenticação | Cadastro/login/logout por e-mail + recuperação de senha; novo usuário nasce **Participante** |
| Perfis | Participante, Organizador e Admin — papéis concedidos manualmente, com auditoria |
| Eventos | CRUD pelo organizador, capacidade, status, link "Adicionar ao Google Agenda" |
| Inscrições | Transação atômica com contador de capacidade; bloqueia duplicidade e respeita limite sob concorrência |
| Presença | Confirmação manual pelo organizador (ou admin); **QR Code de check-in** que só direciona à validação — nunca concede carimbo sozinho |
| Carimbos | Inscrito, Presença, Ideador, Colaborador, Executor — ID determinístico impede duplicados; concessão/revogação auditadas |
| Passaporte | Página individual com galeria de carimbos e histórico de conquistas |
| Ideias | Kanban (Ideação → Planejamento → Agendamento → Execução) com histórico de movimentações |
| Admin | Indicadores reais, gestão de papéis, revogação de carimbos, regra experimental |

## Modelo de dados (Firestore)

```
users/{uid}                          → displayName, role
events/{id}                          → título, data, local, capacity, status, checkInCode
events/{id}/registrations/{uid}      → status, registeredAt, presença (quem/quando)
events/{id}/counters/registrations   → confirmedCount (controle atômico de capacidade)
stamps/{userId_type_originId}        → carimbo único por origem, status, auditoria
ideas/{id} + ideaHistory/{id}        → Kanban + histórico
appSettings/rules                    → regra experimental autoStampInscrito
auditLog/{id}                        → trilha de auditoria
```

## Segurança

- **Security Rules** com acesso mínimo (`firestore.rules`): toda operação exige autenticação.
- Papel em `users/{uid}.role`; **nenhum usuário pode alterar o próprio papel** (regra
  bloqueia mudança de `role` em self-update; promoções exigem autor já admin).
- Participante não pode: autoconfirmar presença (campos de presença só podem ser
  escritos pelo organizador do evento/admin), conceder carimbos (exceto o automático
  "Inscrito" controlado por `appSettings`), revogar, mover ideias além do permitido.
- Carimbos têm ID determinístico (`{userId}_{type}_{originId}`) — duplicidade é
  impossível por construção.
- Inscrições usam ID = uid — duplicidade impossível por construção.
- Apenas configuração pública do Web SDK vai ao frontend; service account nunca é versionada.
- Auditoria de concessões, revogações, promoções e presenças.

## Execução local

```bash
npm install
cp .env.example .env   # preencha com a configuração do seu app Firebase
npm run dev
```

## Configuração do Firebase

1. Crie um projeto em https://console.firebase.google.com (plano Spark, gratuito).
2. Adicione um **app Web** e copie a configuração para o `.env`.
3. Ative **Authentication → E-mail/senha**.
4. Crie o **Cloud Firestore** (modo production/bloqueado).
5. Publique as regras e índices:

```bash
npx firebase deploy --only firestore:rules,firestore:indexes
```

6. Promova o primeiro admin: crie a conta no app e depois, no Console do Firebase
   → Firestore → `users/{uid}`, altere `role` para `admin` (console ignora rules —
   é o bootstrap explícito, equivalente ao `promote_initial_admin` da versão SQL).

## Testes

```bash
npm run test        # Vitest — lógica de domínio
npm run typecheck   # verificação de tipos (incluída no build)
npm run build       # build de produção
```

## Custos

Tudo no plano **Firebase Spark** (gratuito): Authentication, Firestore e Hosting de
regras. Sem Cloud Functions, sem Blaze, sem cartão de crédito. Vercel no plano Hobby.

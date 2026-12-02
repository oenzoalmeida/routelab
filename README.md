# 🛸 Passaporte Área 51

Aplicativo web de gamificação para registrar, reconhecer e incentivar a participação
em eventos, reuniões, projetos e iniciativas da comunidade Área 51.

## Stack

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS v4
- **Backend/DB/Auth:** Supabase (PostgreSQL + Auth + Row Level Security + RPCs seguras)
- **Testes:** Vitest (lógica) + suíte SQL de regras críticas no banco
- **Hospedagem prevista:** Vercel (plano gratuito)

## Funcionalidades

| Módulo | Descrição |
|---|---|
| Autenticação | Cadastro/login por e-mail; novo usuário nasce como **Participante** |
| Perfis | Participante, Organizador e Admin — papéis concedidos manualmente, com auditoria |
| Eventos | CRUD pelo organizador, capacidade, status, link "Adicionar ao Google Agenda" |
| Inscrições | RPC atômica: bloqueia duplicidade e respeita capacidade mesmo com acessos simultâneos |
| Presença | Confirmação manual pelo organizador do evento (ou admin); um único carimbo por evento |
| Carimbos | Inscrito, Presença, Ideador, Colaborador, Executor — concessão/revogação auditadas |
| Passaporte | Página individual com galeria de carimbos e histórico de inscrições |
| Ideias | Kanban (Ideação → Planejamento → Agendamento → Execução) com histórico de mudanças |
| Admin | Indicadores reais, gestão de papéis, revogação de carimbos |

## Execução local

```bash
npm install
cp .env.example .env   # preencha com as chaves do seu projeto Supabase
npm run dev
```

## Configuração do banco (Supabase)

1. Crie um projeto gratuito em https://supabase.com.
2. No **SQL Editor**, execute `supabase/migrations/0001_init.sql` (schema, RLS, RPCs, auditoria).
3. Crie sua conta normalmente na tela de login do app.
4. Promova o administrador principal **uma única vez**, no SQL Editor:

```sql
select public.promote_initial_admin('email-do-admin@exemplo.com');
```

> Nenhum privilégio é concedido automaticamente por nome ou e-mail.

5. (Opcional, recomendado) Execute `supabase/tests/regras_criticas.sql` com três
   usuários de teste (`admin@…`, `org@…`, `part@…`) para validar as regras de
   segurança diretamente no banco.

## Testes

```bash
npm run test        # Vitest — lógica de domínio (executado localmente)
npm run typecheck   # verificação de tipos (executado localmente)
npm run build       # build de produção (executado localmente)
npm run lint        # ESLint
```

A suite SQL (`supabase/tests/regras_criticas.sql`) valida no banco: duplicidade de
inscrição, capacidade, presença única, auto-carimbo, revogação restrita a admin,
elevação de privilégios e auditoria.

## Segurança

- Row Level Security em todas as tabelas.
- Operações críticas (inscrição, presença, carimbos, papéis, etapas de ideias)
  acontecem **apenas** via funções `SECURITY DEFINER` que revalidam o papel do
  chamador — o frontend nunca é confiado.
- Auditoria (`audit_log`) de concessões, revogações, promoções e movimentações.
- Apenas a **anon key** vai para o frontend; a service_role nunca é versionada.

## Publicação na Vercel

1. Suba o repositório para o GitHub (privado recomendado).
2 Em https://vercel.com, importe o repositório (framework: Vite — detectado
   automaticamente).
3. Adicione as variáveis de ambiente `VITE_SUPABASE_URL` e
   `VITE_SUPABASE_ANON_KEY` em Project → Settings → Environment Variables.
4. Faça o deploy. No Supabase, em Authentication → URL Configuration, configure o
   Site URL para a URL final da Vercel.

## Documentação

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — decisões e modelo de dados
- [docs/DEPLOY.md](docs/DEPLOY.md) — passo a passo de publicação

## Manutenção corretiva #242
Carimbos INSCRITO e IDEADOR automáticos pelo banco (migração 0005), "Meus eventos" restrito ao organizador (admin vê tudo) e nome exibido vindo do cadastro. Detalhes e evidências em `docs/HOMOLOGACAO-242.md` e `docs/ARQUITETURA.md`. A suíte `supabase/tests/carimbos_0005.sql` roda no CI.

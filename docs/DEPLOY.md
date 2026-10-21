# Publicação (gratuita)

## 1. Supabase (banco + auth)

1. Crie conta/projeto em https://supabase.com (plano free).
2. SQL Editor → cole e execute `supabase/migrations/0001_init.sql`.
3. Settings → API: copie **Project URL** e **anon public key**.
4. Authentication → Providers: mantenha E-mail ativo (desligue "Confirm email"
   em teste, se preferir).
5. Após o primeiro login do administrador principal, execute uma vez:
   `select public.promote_initial_admin('email@exemplo.com');`

## 2. GitHub

```bash
git init && git add . && git commit -m "Passaporte Área 51 — versão inicial"
# crie um repositório privado em github.com e:
git remote add origin git@github.com:SEU_USUARIO/passaporte-area-51.git
git push -u origin main
```

## 3. Vercel

1. https://vercel.com → Add New Project → importe o repositório.
2. Framework Preset: **Vite** (build `npm run build`, output `dist`).
3. Environment Variables (Production e Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. Depois, no Supabase → Authentication → URL Configuration →
   Site URL = `https://seu-projeto.vercel.app`.

## Limites dos planos gratuitos (referência)

- Supabase free: pausa do projeto após ~1 semana inativo, 500 MB de banco,
  50 MAU de auth — mais que suficiente para o uso previsto.
- Vercel Hobby: 100 GB de banda/mês para sites não comerciais.
- Nenhum cartão é necessário em nenhum dos dois.

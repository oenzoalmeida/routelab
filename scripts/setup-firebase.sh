#!/usr/bin/env bash
# =============================================================
# Passaporte Área 51 — provisionamento Firebase (plano Spark)
# Executar APÓS a criação do projeto (quota liberada).
# Uso: bash scripts/setup-firebase.sh
# =============================================================
set -euo pipefail
PROJECT_ID="passaporte-area-51"

echo "==> 1/6 Associando o projeto local ao Firebase..."
npx firebase use "$PROJECT_ID" --add

echo "==> 2/6 Criando o app Web (config pública do SDK)..."
npx firebase apps:create web "Passaporte Area 51 Web" || echo "(app já existe)"
APP_CONFIG=$(npx firebase apps:sdkconfig web --project "$PROJECT_ID")

echo "==> 3/6 Exibindo a configuração do Web SDK (copie para o .env):"
echo "$APP_CONFIG"

echo "==> 4/6 Publicando Security Rules e índices..."
npx firebase deploy --only firestore:rules,firestore:indexes

echo "==> 5/6 Lembrete manual (console):"
echo "   - Authentication > Sign-in method > ativar E-mail/senha"
echo "   - Firestore Database > Create database (modo production)"
echo "   - Authentication > Settings > Authorized domains > adicionar"
echo "     passaporte-area-51.vercel.app"

echo "==> 6/6 Concluído. Preencha o .env com os valores acima e:"
echo "   npx vercel env add ... && npx vercel deploy --prod"

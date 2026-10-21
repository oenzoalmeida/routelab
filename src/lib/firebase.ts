import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isConfigured = Boolean(config.apiKey && config.projectId && config.appId);

if (!isConfigured) {
  console.warn(
    'Firebase não configurado. Defina as variáveis VITE_FIREBASE_* (ver .env.example).'
  );
}

// Placeholder de desenvolvimento: evita exceção no import quando as
// variáveis ainda não existem (ex.: testes unitários). Com o placeholder,
// qualquer chamada real de auth/firestore falha controladamente.
export const app = initializeApp({
  ...config,
  apiKey: config.apiKey ?? 'demo-passaporte-area-51',
});
export const auth = getAuth(app);
export const db = getFirestore(app);

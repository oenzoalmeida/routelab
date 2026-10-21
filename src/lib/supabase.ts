import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  // Não derruba a app: as páginas mostram um aviso claro de configuração.
  console.warn(
    'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (ver .env.example).'
  );
}

export const supabase = createClient(
  url ?? 'http://localhost:54321',
  anonKey ?? 'indefinido',
  { auth: { persistSession: true } }
);

export const isConfigured = Boolean(url && anonKey);

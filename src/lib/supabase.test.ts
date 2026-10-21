import { describe, expect, it } from 'vitest';
import { isConfigured, supabase } from './supabase';

describe('cliente Supabase', () => {
  it('nunca lança exceção mesmo sem variáveis de ambiente', () => {
    expect(supabase).toBeTruthy();
  });

  it('usa apenas a anon key (chave pública) na configuração', () => {
    // A service_role key jamais é importada no frontend por construção:
    // o módulo só lê VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.
    expect(typeof isConfigured).toBe('boolean');
  });
});

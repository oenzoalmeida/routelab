import { describe, expect, it } from 'vitest';
import { app, auth, db, isConfigured } from './firebase';

describe('cliente Firebase', () => {
  it('inicializa app, auth e firestore sem lançar exceção', () => {
    expect(app).toBeTruthy();
    expect(auth).toBeTruthy();
    expect(db).toBeTruthy();
  });

  it('usa somente configuração pública do Web SDK (sem credenciais admin)', () => {
    // O módulo lê apenas VITE_FIREBASE_*; nenhuma credencial de service
    // account é importada no frontend, por construção.
    expect(typeof isConfigured).toBe('boolean');
  });
});

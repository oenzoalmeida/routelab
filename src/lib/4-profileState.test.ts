import { describe, expect, it } from 'vitest';
import { classifyProfileResult } from './profileState';

const profile = { id: 'u1', display_name: 'Ana', role: 'participante' as const };

describe('classifyProfileResult', () => {
  it('retorna ready quando há perfil', () => {
    expect(classifyProfileResult(profile, null)).toEqual({ status: 'ready', profile });
  });
  it('retorna no_profile quando não há erro e não há linha', () => {
    expect(classifyProfileResult(null, null)).toEqual({ status: 'no_profile' });
  });
  it('classifica erro de permissão', () => {
    const r = classifyProfileResult(null, { code: '42501', message: 'permission denied for table profiles' });
    expect(r.status).toBe('error');
    expect(r.status === 'error' && r.message).toContain('permissão');
  });
  it('classifica falha de conexão', () => {
    const r = classifyProfileResult(null, { message: 'TypeError: Failed to fetch' });
    expect(r.status === 'error' && r.message).toContain('conexão');
  });
  it('erro desconhecido nunca vira perfil ausente', () => {
    const r = classifyProfileResult(profile, { message: 'boom' });
    expect(r.status).toBe('error');
  });
});

import { describe, expect, it } from 'vitest';
import { pickName } from './names';

describe('pickName', () => {
  it('prefere o nome do embed', () => {
    expect(pickName({ display_name: 'Ana' }, 'u1', { u1: 'Outro' })).toEqual({ display_name: 'Ana' });
  });
  it('completa com a view quando o embed vem vazio (RLS)', () => {
    expect(pickName(null, 'u1', { u1: 'Bia' })).toEqual({ display_name: 'Bia' });
  });
  it('sem nome em lugar nenhum: undefined (a tela mostra o padrão)', () => {
    expect(pickName(null, 'u2', {})).toBeUndefined();
    expect(pickName(undefined, null, {})).toBeUndefined();
  });
});

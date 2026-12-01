import { describe, expect, it } from 'vitest';
import {
  canLeaveLogin, classifySignUp, createRequestGate, protectedAction, signInErrorMessage,
} from './authFlow';

describe('createRequestGate (corrida de carregamentos / troca de usuário / logout)', () => {
  it('só a resposta mais recente vale', () => {
    const g = createRequestGate();
    const a = g.next();
    const b = g.next();
    expect(g.isCurrent(a)).toBe(false);
    expect(g.isCurrent(b)).toBe(true);
  });
  it('logout invalida respostas em andamento', () => {
    const g = createRequestGate();
    const a = g.next();
    g.invalidate();
    expect(g.isCurrent(a)).toBe(false);
  });
  it('snapshot detecta que algo mudou depois (getSession tardio)', () => {
    const g = createRequestGate();
    const s = g.snapshot();
    g.next();
    expect(g.snapshot()).not.toBe(s);
  });
});

describe('classifySignUp (cadastro)', () => {
  it('sessão ativa: confirmação desligada', () => {
    expect(classifySignUp({ session: {}, user: { identities: [{}] } }, null)).toEqual({ kind: 'session' });
  });
  it('sem sessão: confirmação pendente', () => {
    expect(classifySignUp({ session: null, user: { identities: [{}] } }, null)).toEqual({ kind: 'confirmation' });
  });
  it('e-mail já cadastrado (identities vazio) não é revelado', () => {
    const dup = classifySignUp({ session: null, user: { identities: [] } }, null);
    const novo = classifySignUp({ session: null, user: { identities: [{}] } }, null);
    expect(dup).toEqual(novo);
  });
  it('erro "already registered" não é revelado', () => {
    expect(classifySignUp(null, { message: 'User already registered' })).toEqual({ kind: 'confirmation' });
  });
  it('erros genéricos não vazam detalhes', () => {
    const r = classifySignUp(null, { message: 'boom internal' });
    expect(r.kind).toBe('error');
    expect(r.kind === 'error' && r.message).not.toContain('boom');
  });
  it('senha fraca e limite de envio têm mensagens próprias', () => {
    expect(classifySignUp(null, { message: 'Password should be at least 6 characters' }).kind).toBe('error');
    expect(classifySignUp(null, { message: 'email rate limit exceeded' }).kind).toBe('error');
  });
});

describe('login e logout', () => {
  it('mensagens de login', () => {
    expect(signInErrorMessage({ message: 'Invalid login credentials' })).toBe('E-mail ou senha incorretos.');
    expect(signInErrorMessage({ message: 'Email not confirmed' })).toContain('Confirme');
    expect(signInErrorMessage({ message: 'x' })).toContain('Tente novamente');
    expect(signInErrorMessage(null)).toContain('Tente novamente');
  });
  it('só sai do login com perfil pronto', () => {
    expect(canLeaveLogin('ready', true)).toBe(true);
    expect(canLeaveLogin('ready', false)).toBe(false);
    expect(canLeaveLogin('error', false)).toBe(false);
    expect(canLeaveLogin('no_profile', false)).toBe(false);
    expect(canLeaveLogin('loading', false)).toBe(false);
  });
  it('rota protegida: redirecionamentos por estado', () => {
    expect(protectedAction('loading')).toBe('wait');
    expect(protectedAction('signed_out')).toBe('login');
    expect(protectedAction('error')).toBe('retry');
    expect(protectedAction('no_profile')).toBe('retry');
    expect(protectedAction('ready')).toBe('render');
  });
});

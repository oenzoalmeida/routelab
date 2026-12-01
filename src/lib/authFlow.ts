// Regras puras do fluxo de autenticação (testáveis sem navegador).

/** Porta de requisições: só a resposta mais recente de cada geração vale. */
export function createRequestGate() {
  let current = 0;
  return {
    next(): number { current += 1; return current; },
    isCurrent(id: number): boolean { return id === current; },
    invalidate(): void { current += 1; },
    snapshot(): number { return current; },
  };
}

export type SignUpOutcome =
  | { kind: 'session' }
  | { kind: 'confirmation' }
  | { kind: 'error'; message: string };

interface SignUpData {
  session?: unknown;
  user?: { identities?: unknown[] | null } | null;
}
interface SignUpError { message?: string }

/**
 * Resultado do cadastro SEM revelar se o e-mail já existe: e-mail já
 * cadastrado cai no mesmo desfecho "confirmação" de um cadastro novo.
 */
export function classifySignUp(data: SignUpData | null, error: SignUpError | null): SignUpOutcome {
  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (msg.includes('already registered') || msg.includes('already been registered') || msg.includes('user_already_exists')) {
      return { kind: 'confirmation' };
    }
    if (msg.includes('password')) return { kind: 'error', message: 'A senha não atende aos requisitos (mínimo de 6 caracteres).' };
    if (msg.includes('rate limit') || msg.includes('too many')) return { kind: 'error', message: 'Muitas tentativas. Aguarde um pouco e tente de novo.' };
    if (msg.includes('not authorized')) return { kind: 'error', message: 'Não foi possível enviar o e-mail de confirmação agora. Tente mais tarde.' };
    return { kind: 'error', message: 'Não foi possível criar a conta. Tente novamente.' };
  }
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { kind: 'confirmation' };
  }
  return data?.session ? { kind: 'session' } : { kind: 'confirmation' };
}

export const SIGNUP_CONFIRMATION_MESSAGE =
  'Cadastro recebido. Se o e-mail puder ser usado, enviamos uma mensagem para confirmar. Depois, entre.';

export function signInErrorMessage(err: { message?: string } | null | undefined): string {
  const m = err?.message ?? '';
  if (m.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  return 'Não foi possível entrar. Tente novamente.';
}

/** A tela de login só pode ser deixada quando o perfil está carregado. */
export function canLeaveLogin(status: string, hasProfile: boolean): boolean {
  return status === 'ready' && hasProfile;
}

/** Rota protegida: o que mostrar para cada estado. */
export function protectedAction(status: string): 'wait' | 'login' | 'retry' | 'render' {
  if (status === 'loading') return 'wait';
  if (status === 'signed_out') return 'login';
  if (status === 'error' || status === 'no_profile') return 'retry';
  return 'render';
}

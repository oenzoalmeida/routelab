import type { Profile } from './types';

export type ProfileLoad =
  | { status: 'ready'; profile: Profile }
  | { status: 'no_profile' }
  | { status: 'error'; message: string };

interface QueryError {
  message?: string;
  code?: string;
}

/**
 * Converte o retorno bruto da consulta a `profiles` em um estado claro.
 * Diferencia erro de permissão, falha de conexão, perfil ausente e sucesso.
 */
export function classifyProfileResult(data: Profile | null, error: QueryError | null): ProfileLoad {
  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (error.code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
      return { status: 'error', message: 'Sem permissão para ler o seu perfil. Fale com o administrador.' };
    }
    if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed')) {
      return { status: 'error', message: 'Falha de conexão ao carregar o seu perfil. Tente novamente.' };
    }
    return { status: 'error', message: 'Não foi possível carregar o seu perfil. Tente novamente.' };
  }
  if (!data) return { status: 'no_profile' };
  return { status: 'ready', profile: data };
}

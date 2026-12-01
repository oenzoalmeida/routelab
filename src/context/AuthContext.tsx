import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { isConfigured, supabase } from '../lib/supabase';
import { classifyProfileResult } from '../lib/profileState';
import { classifySignUp, createRequestGate, signInErrorMessage } from '../lib/authFlow';
import type { Profile, UserRole } from '../lib/types';

export type AuthStatus = 'loading' | 'signed_out' | 'ready' | 'no_profile' | 'error';

interface AuthState {
  profile: Profile | null;
  loading: boolean;
  role: UserRole | null;
  status: AuthStatus;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  reloadProfile: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profileError, setProfileError] = useState<string | null>(null);
  // Identifica a consulta mais recente: respostas antigas são descartadas.
  const gate = useRef(createRequestGate()).current;
  const userIdRef = useRef<string | null>(null);
  // Numera os eventos de auth: um evento adiado que ficou velho é ignorado.
  const eventSeq = useRef(0);

  const clear = useCallback(() => {
    gate.invalidate();
    eventSeq.current += 1;
    userIdRef.current = null;
    setProfile(null);
    setProfileError(null);
    setStatus('signed_out');
  }, [gate]);

  const loadProfile = useCallback(async (userId: string) => {
    const mine = gate.next();
    // Troca de usuário: nunca mostrar o perfil do usuário anterior enquanto carrega.
    if (userIdRef.current !== userId) {
      setProfile(null);
      setProfileError(null);
      setStatus('loading');
    }
    userIdRef.current = userId;
    let result;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, role')
        .eq('id', userId)
        .maybeSingle();
      result = classifyProfileResult(data as Profile | null, error);
    } catch (err) {
      result = classifyProfileResult(null, err as { message?: string });
    }
    if (!gate.isCurrent(mine)) return; // resposta obsoleta
    if (result.status === 'ready') {
      setProfile(result.profile);
      setProfileError(null);
      setStatus('ready');
    } else if (result.status === 'no_profile') {
      setProfile(null);
      setProfileError('Seu perfil ainda não foi criado. Tente novamente em instantes ou fale com o administrador.');
      setStatus('no_profile');
    } else {
      setProfile(null);
      setProfileError(result.message);
      setStatus('error');
    }
  }, [gate]);

  useEffect(() => {
    if (!isConfigured) {
      setStatus('signed_out');
      return;
    }
    let active = true;
    const started = gate.snapshot();
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        // Se um evento de auth já mudou o estado, esta resposta tardia é velha.
        if (!active || gate.snapshot() !== started) return;
        if (error || !data.session) clear();
        else void loadProfile(data.session.user.id);
      })
      .catch(() => { if (active) clear(); });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      const seq = ++eventSeq.current;
      // Não chamar o Supabase de dentro do callback: adia para fora dele.
      setTimeout(() => {
        if (!active || seq !== eventSeq.current) return;
        if (session) void loadProfile(session.user.id);
        else clear();
      }, 0);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [clear, loadProfile, gate]);

  const reloadProfile = useCallback(() => {
    if (userIdRef.current) {
      setStatus('loading');
      void loadProfile(userIdRef.current);
    }
  }, [loadProfile]);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(signInErrorMessage(error));
  }

  async function signUp(email: string, password: string, displayName: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    const outcome = classifySignUp(data, error);
    if (outcome.kind === 'error') throw new Error(outcome.message);
    // Mesmo desfecho para e-mail novo e já cadastrado (não revela cadastros).
    return { needsEmailConfirmation: outcome.kind === 'confirmation' };
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error('Não foi possível sair. Tente novamente.');
    clear();
  }

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading: status === 'loading',
        role: profile?.role ?? null,
        status,
        profileError,
        signIn,
        signUp,
        signOut,
        reloadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}

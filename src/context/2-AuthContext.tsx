import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { isConfigured, supabase } from '../lib/supabase';
import { classifyProfileResult } from '../lib/profileState';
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

function errorMessage(err: unknown): string {
  const e = err as { message?: string };
  if (e?.message?.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (e?.message?.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  return e?.message ?? 'Erro inesperado.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profileError, setProfileError] = useState<string | null>(null);
  // Identifica a consulta mais recente: respostas antigas são descartadas.
  const requestId = useRef(0);
  const userIdRef = useRef<string | null>(null);

  const clear = useCallback(() => {
    requestId.current += 1;
    userIdRef.current = null;
    setProfile(null);
    setProfileError(null);
    setStatus('signed_out');
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    const mine = ++requestId.current;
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
    if (mine !== requestId.current) return; // resposta obsoleta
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
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setStatus('signed_out');
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data.session) clear();
        else void loadProfile(data.session.user.id);
      })
      .catch(() => { if (active) clear(); });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      // Não chamar o Supabase de dentro do callback: adia para fora dele.
      setTimeout(() => {
        if (!active) return;
        if (session) void loadProfile(session.user.id);
        else clear();
      }, 0);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, [clear, loadProfile]);

  const reloadProfile = useCallback(() => {
    if (userIdRef.current) {
      setStatus('loading');
      void loadProfile(userIdRef.current);
    }
  }, [loadProfile]);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(errorMessage(error));
  }

  async function signUp(email: string, password: string, displayName: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) throw new Error(errorMessage(error));
    // Com confirmação ligada, e-mail já cadastrado volta sem identidades.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Este e-mail já está cadastrado. Tente entrar.');
    }
    return { needsEmailConfirmation: !data.session };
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

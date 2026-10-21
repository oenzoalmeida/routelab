import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as fbSignOut, updateProfile,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { ensureUserDoc, getUserProfile } from '../lib/db';
import type { UserProfile, UserRole } from '../lib/types';

interface AuthState {
  profile: UserProfile | null;
  loading: boolean;
  role: UserRole | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

function toMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Este e-mail já possui conta.',
    'auth/weak-password': 'A senha deve ter pelo menos 6 caracteres.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um momento.',
  };
  return map[code] ?? (err as Error).message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) { setProfile(null); setLoading(false); return; }
      let p = await getUserProfile(user.uid);
      if (!p) {
        // Primeiro acesso: cria o perfil como Participante (regra força role).
        const name = user.displayName || (user.email ? user.email.split('@')[0] : 'Participante');
        await ensureUserDoc(user.uid, name);
        p = { id: user.uid, displayName: name, role: 'participante' };
      }
      setProfile(p);
      setLoading(false);
    });
  }, []);

  async function signIn(email: string, password: string) {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) { throw new Error(toMessage(err)); }
  }

  async function signUp(email: string, password: string, displayName: string) {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName });
      await ensureUserDoc(cred.user.uid, displayName);
    } catch (err) { throw new Error(toMessage(err)); }
  }

  async function signOut() {
    await fbSignOut(auth);
  }

  async function resetPassword(email: string) {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) { throw new Error(toMessage(err)); }
  }

  return (
    <AuthContext.Provider
      value={{ profile, loading, role: profile?.role ?? null, signIn, signUp, signOut, resetPassword }}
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

import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isConfigured } from '../lib/supabase';

const link = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center rounded-lg px-3 py-1.5 text-sm transition ${isActive ? 'bg-accent/15 text-accent' : 'text-ink/70 hover:text-ink'}`;

export default function Layout() {
  const { profile, role, signOut } = useAuth();
  const nav = useNavigate();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    setSignOutError(null);
    try {
      await signOut();
      nav('/entrar');
    } catch (err) {
      setSignOutError((err as Error).message);
    }
  }

  return (
    <div className="min-h-screen">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:m-2 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-bg">
        Pular para o conteúdo
      </a>
      {!isConfigured && (
        <div className="bg-yellow-500/15 px-4 py-2 text-center text-xs text-yellow-200">
          Supabase não configurado — defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env
        </div>
      )}
      <header className="sticky top-0 z-10 border-b border-white/10 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="text-lg">🛸</span>
            <span>Passaporte <span className="text-accent">Área 51</span></span>
          </NavLink>
          {profile && (
            <nav aria-label="Navegação principal" className="flex flex-1 flex-wrap items-center gap-1">
              <NavLink to="/eventos" className={link}>Eventos</NavLink>
              <NavLink to="/passaporte" className={link}>Passaporte</NavLink>
              <NavLink to="/ideias" className={link}>Ideias</NavLink>
              {(role === 'organizador' || role === 'admin') && (
                <NavLink to="/organizacao" className={link}>Organização</NavLink>
              )}
              {role === 'admin' && <NavLink to="/admin" className={link}>Admin</NavLink>}
            </nav>
          )}
          {profile ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-ink/70">{profile.display_name}</span>
              <button
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-3 py-1.5 text-ink/70 transition duration-150 hover:text-ink active:scale-[0.97] motion-reduce:transform-none"
              >
                Sair
              </button>
            </div>
          ) : null}
        </div>
      </header>
      {signOutError && (
        <div role="alert" className="bg-red-500/15 px-4 py-2 text-center text-xs text-red-200">{signOutError}</div>
      )}
      <main id="conteudo" className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isConfigured } from '../lib/supabase';

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm transition ${isActive ? 'bg-accent/15 text-accent' : 'text-ink/70 hover:text-ink'}`;

export default function Layout() {
  const { profile, role, signOut } = useAuth();
  const nav = useNavigate();

  return (
    <div className="min-h-screen">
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
            <nav aria-label="Navegação principal" className="order-3 flex w-full flex-wrap items-center gap-1 sm:order-none sm:w-auto sm:flex-1">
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
            <div className="ml-auto flex items-center gap-3 text-sm">
              <span className="text-ink/70">{profile.display_name}</span>
              <button
                onClick={async () => { await signOut(); nav('/entrar'); }}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-ink/70 hover:text-ink"
              >
                Sair
              </button>
            </div>
          ) : null}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}

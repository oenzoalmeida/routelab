import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, Input } from '../components/ui';
import { SIGNUP_CONFIRMATION_MESSAGE, canLeaveLogin } from '../lib/authFlow';
import { usePageTitle } from '../hooks/usePageTitle';

export default function LoginPage() {
  usePageTitle('Entrar');
  const { signIn, signUp, profile, status, profileError, reloadProfile } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Só sai da tela de login quando o perfil estiver realmente carregado.
  useEffect(() => {
    if (canLeaveLogin(status, !!profile)) nav('/eventos', { replace: true });
  }, [status, profile, nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null); setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
        // A navegação acontece no efeito acima, após o perfil carregar.
      } else {
        const { needsEmailConfirmation } = await signUp(email, password, name);
        if (needsEmailConfirmation) {
          setInfo(SIGNUP_CONFIRMATION_MESSAGE);
          setMode('entrar');
        } else {
          setInfo('Conta criada! Carregando seu perfil…');
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="mb-6 text-center">
        <p className="a51-eyebrow">Acesso restrito // Nível 5</p>
        <div className="a51-ufo mt-4 text-6xl" aria-hidden>🛸</div>
        <h1 className="mt-4 text-3xl font-bold">
          Passaporte <span className="text-accent">Área 51</span>
        </h1>
        <p className="mt-2 text-sm text-ink/60">
          Registre sua participação em eventos e iniciativas da comunidade.
        </p>
      </div>
      <div className="a51-marquee mb-6 rounded-full border border-accent/25 bg-surface/70 py-2" aria-hidden>
        <div className="a51-marquee-track a51-eyebrow">
          <span>Transmissão interceptada</span><span>✦</span><span>Sigilo máximo</span><span>✦</span><span>Comunidade Área 51</span><span>✦</span>
          <span>Transmissão interceptada</span><span>✦</span><span>Sigilo máximo</span><span>✦</span><span>Comunidade Área 51</span><span>✦</span>
        </div>
      </div>
      <div className="relative">
        <span className="a51-stamp absolute -top-3 right-4 z-10 text-[0.6rem]">Sigilo</span>
      <Card>
        <div className="mb-4 flex gap-2 text-sm">
          <button
            onClick={() => setMode('entrar')}
            className={`flex-1 rounded-lg py-2 ${mode === 'entrar' ? 'bg-accent/15 text-accent' : 'text-ink/60'}`}
          >
            Entrar
          </button>
          <button
            onClick={() => setMode('criar')}
            className={`flex-1 rounded-lg py-2 ${mode === 'criar' ? 'bg-accent/15 text-accent' : 'text-ink/60'}`}
          >
            Criar conta
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'criar' && (
            <Input placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
          )}
          <Input type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input type="password" placeholder="Senha (mín. 6 caracteres)" value={password}
            onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          {error && <Alert kind="error">{error}</Alert>}
          {!error && (status === 'error' || status === 'no_profile') && profileError && (
            <Alert kind="error">
              {profileError}{' '}
              <button type="button" className="underline" onClick={reloadProfile}>Tentar novamente</button>
            </Alert>
          )}
          {info && <Alert kind="success">{info}</Alert>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-ink/50">
          Novas contas entram como <b>Participante</b>. Papéis de organizador e
          administrador são concedidos manualmente por um administrador.
        </p>
      </Card>
      </div>
    </div>
  );
}

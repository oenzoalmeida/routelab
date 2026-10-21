import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, Input } from '../components/ui';

type Mode = 'entrar' | 'criar' | 'recuperar';

export default function LoginPage() {
  const { signIn, signUp, resetPassword } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setInfo(null); setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
        nav('/eventos');
      } else if (mode === 'criar') {
        await signUp(email, password, name);
        nav('/eventos');
      } else {
        await resetPassword(email);
        setInfo('Enviamos um link de redefinição para o seu e-mail.');
        setMode('entrar');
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
        <div className="text-5xl">🛸</div>
        <h1 className="mt-3 text-2xl font-bold">Passaporte Área 51</h1>
        <p className="mt-1 text-sm text-ink/60">
          Registre sua participação em eventos e iniciativas da comunidade.
        </p>
      </div>
      <Card>
        <div className="mb-4 flex gap-2 text-sm">
          <button onClick={() => setMode('entrar')}
            className={`flex-1 rounded-lg py-2 ${mode === 'entrar' ? 'bg-accent/15 text-accent' : 'text-ink/60'}`}>
            Entrar
          </button>
          <button onClick={() => setMode('criar')}
            className={`flex-1 rounded-lg py-2 ${mode === 'criar' ? 'bg-accent/15 text-accent' : 'text-ink/60'}`}>
            Criar conta
          </button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === 'criar' && (
            <Input placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
          )}
          <Input type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {mode !== 'recuperar' && (
            <Input type="password" placeholder="Senha (mín. 6 caracteres)" value={password}
              onChange={(e) => setPassword(e.target.value)} minLength={6} required />
          )}
          {error && <Alert kind="error">{error}</Alert>}
          {info && <Alert kind="success">{info}</Alert>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link de redefinição'}
          </Button>
          {mode === 'entrar' && (
            <button type="button" onClick={() => { setMode('recuperar'); setError(null); }}
              className="w-full text-center text-xs text-accent/70 hover:underline">
              Esqueci minha senha
            </button>
          )}
        </form>
        <p className="mt-4 text-center text-xs text-ink/50">
          Novas contas entram como <b>Participante</b>. Papéis de organizador e
          administrador são concedidos manualmente por um administrador.
        </p>
      </Card>
    </div>
  );
}

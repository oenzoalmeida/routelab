import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { Registration, Stamp } from '../lib/types';
import { formatDateTime, registrationStatusLabel } from '../lib/utils';
import { Alert, Button, Card, Spinner, StampIcon } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function PassportPage() {
  usePageTitle('Meu passaporte');
  const { profile } = useAuth();
  const profileId = profile?.id;
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const [history, setHistory] = useState<Registration[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    setError(null);
    setStamps(null);
    setHistory(null);

    Promise.all([
      supabase.from('stamps').select('*').eq('user_id', profileId).order('granted_at', { ascending: false }),
      supabase
        .from('registrations')
        .select('id, status, registered_at, attendance_confirmed_at, event:events(title, starts_at)')
        .eq('user_id', profileId)
        .order('registered_at', { ascending: false }),
    ]).then(([s, r]) => {
      if (cancelled) return;
      if (s.error || r.error) {
        setError('Não conseguimos carregar seu passaporte agora. Seus registros não foram apagados.');
        return;
      }
      setStamps((s.data as Stamp[]) ?? []);
      setHistory((r.data as unknown as Registration[]) ?? []);
    }).catch(() => {
      if (!cancelled) setError('Não conseguimos carregar seu passaporte agora. Verifique a conexão e tente novamente.');
    });
    return () => { cancelled = true; };
  }, [profileId, retry]);

  if (!profile) return null;
  if (error) return (
    <div className="space-y-3">
      <Alert kind="error">{error}</Alert>
      <Button onClick={() => setRetry((value) => value + 1)}>Tentar novamente</Button>
    </div>
  );
  if (!stamps || !history) return <Spinner label="Carregando seu passaporte…" />;

  const active = stamps.filter((s) => s.status === 'ativo');
  const byType = (t: string) => active.filter((s) => s.type === t);

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-accent/10 blur-2xl" />
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-accent/50 bg-accent/10 text-3xl">
            🛸
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-ink/50">Passaporte Digital</p>
            <h1 className="text-xl font-bold">{profile.display_name}</h1>
            <p className="text-sm text-accent">{active.length} carimbo{active.length === 1 ? '' : 's'} ativo{active.length === 1 ? '' : 's'}</p>
          </div>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Meus carimbos</h2>
        <p className="mb-3 text-sm text-ink/60">Cada carimbo mostra uma participação ou contribuição que você recebeu.</p>
        {active.length === 0 && (
          <Alert kind="info">
            Você ainda não recebeu carimbos. <Link className="underline" to="/eventos">Veja os eventos disponíveis</Link> para começar.
          </Alert>
        )}
        {['inscrito', 'presenca', 'ideador', 'colaborador', 'executor'].map((type) => {
          const items = byType(type);
          return (
            <div key={type} className="mb-4">
              <div className="mb-2 flex flex-wrap gap-2">
                {items.length === 0 ? (
                  <StampIcon type={type} active={false} />
                ) : (
                  items.map((s) => (
                    <div key={s.id} className="text-center">
                      <StampIcon type={s.type} />
                      <p className="mt-1 max-w-28 break-words text-xs leading-snug text-ink/70">{s.origin || 'Origem não informada'}</p>
                      <p className="mt-1 text-xs text-ink/60">{formatDateTime(s.granted_at)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Minhas inscrições</h2>
        {history.length === 0 ? (
          <Alert kind="info">Nenhuma inscrição ainda. Explore os <Link className="underline" to="/eventos">eventos</Link>.</Alert>
        ) : (
          <div className="space-y-2">
            {history.map((r) => (
              <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{r.event?.title ?? 'Evento'}</p>
                  <p className="text-xs text-ink/50">{r.event ? formatDateTime(r.event.starts_at) : ''}</p>
                </div>
                <div className="flex gap-2 text-xs">
                  <span className={`rounded-full border px-2.5 py-0.5 ${r.status === 'confirmada' ? 'border-accent/50 text-accent' : 'border-white/10 text-ink/40'}`}>
                    {registrationStatusLabel(r.status)}
                  </span>
                  {r.attendance_confirmed_at && (
                    <span className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-0.5 text-accent">Presença confirmada</span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

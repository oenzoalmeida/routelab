import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { subscribeMyStamps } from '../lib/db';
import type { Stamp } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { Alert, Card, Spinner, StampIcon } from '../components/ui';

export default function PassportPage() {
  const { profile } = useAuth();
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    const unsub = subscribeMyStamps(profile.id, (s) => { setStamps(s); setError(null); });
    return unsub;
  }, [profile?.id]);

  if (!profile) return null;
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!stamps) return <Spinner />;

  const active = stamps.filter((s) => s.status === 'ativo');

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
            <h1 className="text-xl font-bold">{profile.displayName}</h1>
            <p className="text-sm text-accent">
              {active.length} carimbo{active.length === 1 ? '' : 's'} ativo{active.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>
      </Card>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Galeria de carimbos</h2>
        {['inscrito', 'presenca', 'ideador', 'colaborador', 'executor'].map((type) => {
          const items = active.filter((s) => s.type === type);
          return (
            <div key={type} className="mb-4 flex flex-wrap gap-2">
              {items.length === 0 ? (
                <StampIcon type={type} active={false} />
              ) : (
                items.map((s) => (
                  <div key={s.id} className="text-center">
                    <StampIcon type={s.type} />
                    <p className="mt-1 w-16 truncate text-[10px] text-ink/50" title={s.origin}>{s.origin || '—'}</p>
                    <p className="text-[10px] text-ink/40">{formatDateTime(s.grantedAt)}</p>
                  </div>
                ))
              )}
            </div>
          );
        })}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Histórico de conquistas</h2>
        {stamps.length === 0 ? (
          <Alert kind="info">
            Nenhuma conquista ainda. Explore os <a className="underline" href="/eventos">eventos</a>.
          </Alert>
        ) : (
          <div className="space-y-2">
            {stamps.map((s) => (
              <Card key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium">{s.origin || 'Conquista'}</p>
                  <p className="text-xs text-ink/50">Concedido em {formatDateTime(s.grantedAt)}</p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs ${s.status === 'ativo' ? 'border-accent/50 text-accent' : 'border-white/10 text-ink/40'}`}>
                  {s.status === 'ativo' ? 'ativo' : 'revogado'}
                </span>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

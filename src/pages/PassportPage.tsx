import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { Registration, Stamp } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { Alert, Card, Spinner, StampIcon } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function PassportPage() {
  usePageTitle('Meu passaporte');
  const { profile } = useAuth();
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const [history, setHistory] = useState<Registration[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    // Limpa dados anteriores (outro usuário ou nova tentativa) antes de carregar.
    setStamps(null); setHistory(null); setError(null); setHistoryError(null);
    Promise.all([
      supabase.from('stamps').select('*').eq('user_id', profile.id).order('granted_at', { ascending: false }),
      supabase
        .from('registrations')
        .select('id, status, registered_at, attendance_confirmed_at, event:events(title, starts_at)')
        .eq('user_id', profile.id)
        .order('registered_at', { ascending: false }),
    ]).then(([s, r]) => {
      if (!active) return;
      if (s.error) setError('Não foi possível carregar seus carimbos. Tente novamente.');
      else setStamps(s.data as Stamp[]);
      if (r.error) {
        // Erro não pode virar "nenhuma inscrição": mostra falha e não lista vazia.
        setHistoryError('Não foi possível carregar seu histórico de inscrições. Tente novamente.');
        setHistory(null);
      } else {
        setHistoryError(null);
        setHistory((r.data as unknown as Registration[]) ?? []);
      }
    }).catch(() => {
      if (!active) return;
      setError('Não foi possível carregar seus carimbos. Tente novamente.');
      setHistoryError('Não foi possível carregar seu histórico de inscrições. Tente novamente.');
    });
    return () => { active = false; };
  }, [profile]);

  if (!profile) return null;
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!stamps) return <Spinner />;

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
        <h2 className="mb-3 text-lg font-semibold">Galeria de carimbos</h2>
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
                      <p className="mt-1 w-16 truncate text-[10px] text-ink/50" title={s.origin}>{s.origin || '—'}</p>
                      <p className="text-[10px] text-ink/40">{formatDateTime(s.granted_at)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Histórico de inscrições</h2>
        {historyError ? (
          <Alert kind="error">{historyError}</Alert>
        ) : !history ? (
          <Spinner />
        ) : history.length === 0 ? (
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
                    {r.status}
                  </span>
                  {r.attendance_confirmed_at && (
                    <span className="rounded-full border border-accent/50 bg-accent/10 px-2.5 py-0.5 text-accent">presença ✓</span>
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

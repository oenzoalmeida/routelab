import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Profile, Stamp, UserRole } from '../lib/types';
import { formatDateTime, STAMP_LABELS } from '../lib/utils';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

interface Metrics {
  participants: number;
  events: number;
  registrations: number;
  attendances: number;
  ideas: number;
  ideasExecuted: number;
  stampsActive: number;
}

async function count(table: string, filters: Record<string, string> = {}): Promise<number> {
  let q = supabase.from(table).select('id', { count: 'exact', head: true });
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const { count } = await q;
  return count ?? 0;
}

export default function AdminPage() {
  usePageTitle('Administração');
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [participants, events, registrations, attendances, ideas, ideasExecuted, stampsActive] =
        await Promise.all([
          count('profiles'),
          count('events'),
          count('registrations', { status: 'confirmada' }),
          supabase.from('registrations').select('id', { count: 'exact', head: true }).not('attendance_confirmed_at', 'is', null)
            .then(({ count }) => count ?? 0),
          count('ideas'),
          count('ideas', { stage: 'execucao' }),
          count('stamps', { status: 'ativo' }),
        ]);
      setMetrics({ participants, events, registrations, attendances, ideas, ideasExecuted, stampsActive });
      const [{ data: p }, { data: s }] = await Promise.all([
        supabase.from('profiles').select('id, display_name, role').order('display_name'),
        supabase.from('stamps').select('*').order('granted_at', { ascending: false }).limit(50),
      ]);
      setProfiles(p as Profile[]);
      setStamps(s as Stamp[]);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function setRole(userId: string, role: UserRole) {
    if (busy) return;
    setBusy(true); setNotice(null); setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('set_user_role', { p_user_id: userId, p_role: role });
      if (rpcError) throw rpcError;
      await load();
      setNotice('Papel atualizado.');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function revoke(stamp: Stamp) {
    if (busy) return;
    setBusy(true); setNotice(null); setError(null);
    try {
      const { error: rpcError } = await supabase.rpc('revoke_stamp', { p_stamp_id: stamp.id, p_reason: 'Revogado pelo admin' });
      if (rpcError) throw rpcError;
      await load();
      setNotice(`Carimbo ${STAMP_LABELS[stamp.type]} revogado.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  if (!metrics || !profiles || !stamps) return error ? <Alert kind="error">{error}</Alert> : <Spinner />;

  const attendanceRate = metrics.registrations > 0
    ? Math.round((metrics.attendances / metrics.registrations) * 100)
    : 0;

  const cards: [string, string | number][] = [
    ['Participantes', metrics.participants],
    ['Eventos', metrics.events],
    ['Inscrições confirmadas', metrics.registrations],
    ['Presenças', metrics.attendances],
    ['Taxa de comparecimento', `${attendanceRate}%`],
    ['Ideias cadastradas', metrics.ideas],
    ['Ideias executadas', metrics.ideasExecuted],
    ['Carimbos ativos', metrics.stampsActive],
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Painel administrativo</h1>
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {cards.map(([label, value]) => (
          <Card key={label} className="py-4 text-center">
            <p className="text-2xl font-bold tabular-nums text-accent">{value}</p>
            <p className="mt-1 text-xs text-ink/60">{label}</p>
          </Card>
        ))}
      </div>

      <section>
        <h2 className="mb-3 font-semibold">Usuários e papéis</h2>
        <div className="space-y-2">
          {profiles.map((p) => (
            <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{p.display_name}</p>
                <p className="text-xs text-ink/50">{p.role}</p>
              </div>
              <div className="flex gap-2">
                {(['participante', 'organizador', 'admin'] as UserRole[]).map((r) => (
                  <Button
                    key={r}
                    variant={p.role === r ? 'primary' : 'ghost'}
                    disabled={busy || p.role === r}
                    onClick={() => void setRole(p.id, r)}
                    className="!px-3 !py-1 !text-xs"
                  >
                    {r}
                  </Button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Carimbos recentes</h2>
        {stamps.length === 0 ? (
          <Alert kind="info">Nenhum carimbo concedido ainda.</Alert>
        ) : (
          <div className="space-y-2">
            {stamps.map((s) => (
              <Card key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{STAMP_LABELS[s.type]} — {s.origin || 'sem origem'}</p>
                  <p className="text-xs text-ink/50">
                    {formatDateTime(s.granted_at)} · status: {s.status}
                  </p>
                </div>
                {s.status === 'ativo' && (
                  <Button variant="danger" disabled={busy} onClick={() => void revoke(s)} className="!px-3 !py-1 !text-xs">
                    Revogar
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

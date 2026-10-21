import { useCallback, useEffect, useState } from 'react';
import { getAutoStampInscrito, getMetrics, listStamps, listUsers, revokeStamp, setAutoStampInscrito, setUserRole } from '../lib/db';
import type { Stamp, UserProfile, UserRole } from '../lib/types';
import { formatDateTime, STAMP_LABELS } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Alert, Button, Card, Spinner } from '../components/ui';

interface Metrics {
  participants: number; events: number; registrations: number; attendances: number;
  ideas: number; ideasExecuted: number; stampsActive: number;
}

export default function AdminPage() {
  const { profile } = useAuth();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [profiles, setProfiles] = useState<UserProfile[] | null>(null);
  const [stamps, setStamps] = useState<Stamp[] | null>(null);
  const [autoStamp, setAutoStamp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [m, p, s, auto] = await Promise.all([
        getMetrics(), listUsers(), listStamps(), getAutoStampInscrito(),
      ]);
      setMetrics(m); setProfiles(p); setStamps(s); setAutoStamp(auto);
    } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function changeRole(userId: string, role: UserRole) {
    setNotice(null); setError(null);
    try {
      await setUserRole(userId, role);
      setNotice('Papel atualizado.');
      await load();
    } catch (e) { setError((e as Error).message); }
  }

  async function revoke(stamp: Stamp) {
    setNotice(null); setError(null);
    try {
      await revokeStamp(stamp.id, 'Revogado pelo admin');
      setNotice(`Carimbo ${STAMP_LABELS[stamp.type]} revogado.`);
      await load();
    } catch (e) { setError((e as Error).message); }
  }

  if (!metrics || !profiles || !stamps) return error ? <Alert kind="error">{error}</Alert> : <Spinner />;

  const attendanceRate = metrics.registrations > 0
    ? Math.round((metrics.attendances / metrics.registrations) * 100) : 0;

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
            <p className="text-2xl font-bold text-accent">{value}</p>
            <p className="mt-1 text-xs text-ink/60">{label}</p>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="font-semibold">Regra experimental</h2>
        <label className="mt-2 flex items-center gap-3 text-sm text-ink/80">
          <input
            type="checkbox"
            checked={autoStamp}
            onChange={async (e) => {
              try {
                await setAutoStampInscrito(e.target.checked);
                setAutoStamp(e.target.checked);
                setNotice('Regra atualizada.');
              } catch (err) { setError((err as Error).message); }
            }}
            className="h-4 w-4 accent-[#78E995]"
          />
          Conceder automaticamente o carimbo <b>Inscrito</b> ao inscrever-se em eventos
        </label>
      </Card>

      <section>
        <h2 className="mb-3 font-semibold">Usuários e papéis</h2>
        <div className="space-y-2">
          {profiles.map((p) => (
            <Card key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{p.displayName}</p>
                <p className="text-xs text-ink/50">{p.role}{p.id === profile?.id ? ' · você' : ''}</p>
              </div>
              <div className="flex gap-2">
                {(['participante', 'organizador', 'admin'] as UserRole[]).map((r) => (
                  <Button key={r} variant={p.role === r ? 'primary' : 'ghost'}
                    onClick={() => void changeRole(p.id, r)} className="!px-3 !py-1 !text-xs">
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
                  <p className="text-xs text-ink/50">{formatDateTime(s.grantedAt)} · status: {s.status}</p>
                </div>
                {s.status === 'ativo' && (
                  <Button variant="danger" onClick={() => void revoke(s)} className="!px-3 !py-1 !text-xs">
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

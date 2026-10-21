import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { countConfirmedRegistrations, registerForEvent, cancelRegistration, subscribeEvent, subscribeMyRegistration } from '../lib/db';
import type { AppEvent, Registration } from '../lib/types';
import { formatDateTime, googleCalendarUrl } from '../lib/utils';
import { Alert, Badge, Button, Card, Spinner } from '../components/ui';

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const [event, setEvent] = useState<AppEvent | null>(null);
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id || !profile) return;
    const un1 = subscribeEvent(id, (ev) => setEvent(ev));
    const un2 = subscribeMyRegistration(id, profile.id, setRegistration);
    countConfirmedRegistrations(id).then(setCount).catch(() => setCount(0));
    return () => { un1(); un2(); };
  }, [id, profile?.id]);

  async function doRegister() {
    setBusy(true); setError(null); setNotice(null);
    try {
      await registerForEvent(id!);
      setNotice('Inscrição confirmada! 🎉');
      setCount(await countConfirmedRegistrations(id!));
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  async function doCancel() {
    setBusy(true); setError(null); setNotice(null);
    try {
      await cancelRegistration(id!);
      setNotice('Inscrição cancelada.');
      setCount(await countConfirmedRegistrations(id!));
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  if (!event) return <Spinner />;
  if (!event.title) return <Alert kind="error">Evento não encontrado.</Alert>;

  const confirmed = registration?.status === 'confirmada';
  const full = count >= event.capacity;
  const attended = Boolean(registration?.attendanceConfirmedAt);

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/eventos" className="mb-4 inline-block text-sm text-accent hover:underline">← Eventos</Link>
      <Card>
        <div className="mb-3 flex items-start justify-between gap-3">
          <h1 className="text-2xl font-bold">{event.title}</h1>
          <Badge tone={event.status === 'aberto' ? 'accent' : 'muted'}>{event.status}</Badge>
        </div>
        <p className="whitespace-pre-line text-ink/80">{event.description}</p>
        <div className="mt-5 grid gap-2 text-sm text-ink/60 sm:grid-cols-2">
          <div>📅 {formatDateTime(event.startsAt)}</div>
          <div>📍 {event.location || 'Local a definir'}</div>
          <div>🎟️ {count}/{event.capacity} inscrições confirmadas</div>
        </div>

        <div className="mt-6 space-y-3">
          {error && <Alert kind="error">{error}</Alert>}
          {notice && <Alert kind="success">{notice}</Alert>}
          {attended && <Alert kind="success">Presença confirmada neste evento. Carimbo garantido! ✅</Alert>}

          <div className="flex flex-wrap gap-3">
            {!confirmed && event.status === 'aberto' && (
              <Button onClick={doRegister} disabled={busy || full}>
                {full ? 'Capacidade esgotada' : busy ? 'Processando…' : 'Inscrever-se'}
              </Button>
            )}
            {confirmed && (
              <Button variant="danger" onClick={doCancel} disabled={busy}>
                Cancelar inscrição
              </Button>
            )}
            <a
              href={googleCalendarUrl({
                title: event.title,
                details: event.description,
                location: event.location,
                startsAt: event.startsAt,
              })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-xl border border-accent/40 px-4 py-2 text-sm text-accent hover:bg-accent/10"
            >
              📅 Adicionar ao Google Agenda
            </a>
          </div>
          {confirmed && (
            <p className="text-sm text-accent/80">✔ Você está inscrito neste evento.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

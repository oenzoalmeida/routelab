import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fetchNames, pickName } from '../lib/names';
import { useAuth } from '../context/AuthContext';
import type { Event, Registration } from '../lib/types';
import { formatDateTime, googleCalendarUrl } from '../lib/utils';
import { Alert, Badge, Button, Card, Spinner } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const [event, setEvent] = useState<Event | null>(null);
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    const [{ data: ev }, { data: reg }, { count: c }] = await Promise.all([
      supabase
        .from('events')
        .select('id, title, description, starts_at, location, organizer_id, capacity, status, organizer:profiles!events_organizer_id_fkey(display_name)')
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('registrations')
        .select('id, event_id, user_id, status, registered_at, attendance_confirmed_at')
        .eq('event_id', id)
        .eq('user_id', profile?.id ?? '')
        .maybeSingle(),
      supabase
        .from('registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', id)
        .eq('status', 'confirmada'),
    ]);
    const evt = ev as unknown as Event | null;
    if (evt) {
      const names = await fetchNames([evt.organizer_id]);
      evt.organizer = pickName(evt.organizer, evt.organizer_id, names) as Event['organizer'];
    }
    setEvent(evt);
    setRegistration((reg as Registration) ?? null);
    setCount(c ?? 0);
    setLoading(false);
  }, [id, profile?.id]);

  useEffect(() => { void load(); }, [load]);

  async function register() {
    setBusy(true); setError(null); setNotice(null);
    const { error: rpcError } = await supabase.rpc('register_for_event', { p_event_id: id });
    if (rpcError) setError(rpcError.message);
    else setNotice('Inscrição confirmada! 🎉');
    await load();
    setBusy(false);
  }

  async function cancel() {
    setBusy(true); setError(null); setNotice(null);
    const { error: rpcError } = await supabase.rpc('cancel_registration', { p_event_id: id });
    if (rpcError) setError(rpcError.message);
    else setNotice('Inscrição cancelada.');
    await load();
    setBusy(false);
  }

  usePageTitle(event?.title);

  if (loading) return <Spinner />;
  if (!event) return <Alert kind="error">Evento não encontrado.</Alert>;

  const confirmed = registration?.status === 'confirmada';
  const full = count >= event.capacity;
  const attended = Boolean(registration?.attendance_confirmed_at);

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
          <div>📅 {formatDateTime(event.starts_at)}</div>
          <div>📍 {event.location || 'Local a definir'}</div>
          <div>👤 Organizado por {event.organizer?.display_name ?? '—'}</div>
          <div>🎟️ {count}/{event.capacity} inscrições confirmadas</div>
        </div>

        <div className="mt-6 space-y-3">
          {error && <Alert kind="error">{error}</Alert>}
          {notice && <Alert kind="success">{notice}</Alert>}
          {attended && <Alert kind="success">Presença confirmada neste evento. Carimbo garantido! ✅</Alert>}

          <div className="flex flex-wrap gap-3">
            {!confirmed && event.status === 'aberto' && (
              <Button onClick={register} disabled={busy || full}>
                {full ? 'Capacidade esgotada' : busy ? 'Processando…' : 'Inscrever-se'}
              </Button>
            )}
            {confirmed && (
              <Button variant="danger" onClick={cancel} disabled={busy}>
                Cancelar inscrição
              </Button>
            )}
            <a
              href={googleCalendarUrl({
                title: event.title,
                details: event.description,
                location: event.location,
                startsAt: event.starts_at,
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

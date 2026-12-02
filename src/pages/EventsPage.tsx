import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fetchNames, pickName } from '../lib/names';
import type { Event } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { Alert, Badge, Card, Spinner } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';

export default function EventsPage() {
  usePageTitle('Eventos');
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('events')
      .select('id, title, description, starts_at, location, organizer_id, capacity, status, organizer:profiles!events_organizer_id_fkey(display_name)')
      .neq('status', 'rascunho')
      .order('starts_at', { ascending: true })
      .then(async ({ data, error }) => {
        if (error) { setError(error.message); return; }
        const list = data as unknown as Event[];
        const names = await fetchNames(list.map((e) => e.organizer_id));
        setEvents(list.map((e) => ({ ...e, organizer: pickName(e.organizer, e.organizer_id, names) as Event['organizer'] })));
      });
  }, []);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!events) return <Spinner label="Carregando eventos…" />;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Eventos</h1>
      <p className="mb-6 text-sm text-ink/60">Inscreva-se e acumule carimbos no seu passaporte.</p>
      {events.length === 0 && (
        <Alert kind="info">Nenhum evento publicado ainda. Volte em breve!</Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {events.map((ev) => (
          <Link key={ev.id} to={`/eventos/${ev.id}`}>
            <Card className="h-full transition hover:border-accent/40">
              <div className="mb-2 flex items-start justify-between gap-2">
                <h2 className="font-semibold leading-snug">{ev.title}</h2>
                <Badge tone={ev.status === 'aberto' ? 'accent' : 'muted'}>{ev.status}</Badge>
              </div>
              <p className="text-sm text-ink/70 line-clamp-2">{ev.description}</p>
              <div className="mt-4 space-y-1 text-xs text-ink/50">
                <div>📅 {formatDateTime(ev.starts_at)}</div>
                <div>📍 {ev.location || 'Local a definir'}</div>
                <div>👤 {ev.organizer?.display_name ?? 'Organizador'} · {ev.capacity} vagas</div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Event, Registration } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { Alert, Button, Card, Input, Spinner } from '../components/ui';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAuth } from '../context/AuthContext';

export default function OrganizerPage() {
  usePageTitle('Organização');
  const { profile, role } = useAuth();
  const [myEvents, setMyEvents] = useState<Event[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<Registration[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('30');
  const [busy, setBusy] = useState(false);

  const loadEvents = useCallback(async () => {
    let query = supabase
      .from('events')
      .select('id, title, status, starts_at, capacity')
      .order('starts_at', { ascending: false });
    if (role !== 'admin' && profile?.id) query = query.eq('organizer_id', profile.id);
    const { data, error } = await query;
    if (error) setError(error.message);
    setMyEvents(data as Event[]);
  }, [role, profile?.id]);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  const loadAttendees = useCallback(async (eventId: string) => {
    const { data, error } = await supabase
      .from('registrations')
      .select('id, event_id, user_id, status, registered_at, attendance_confirmed_at, user:profiles!registrations_user_id_fkey(display_name)')
      .eq('event_id', eventId)
      .order('registered_at', { ascending: true });
    if (error) setError(error.message);
    setAttendees(data as unknown as Registration[]);
  }, []);

  useEffect(() => {
    if (selected) void loadAttendees(selected);
    else setAttendees(null);
  }, [selected, loadAttendees]);

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    setBusy(true); setError(null); setNotice(null);
    const { error: insertError } = await supabase.from('events').insert({
      title,
      description,
      starts_at: new Date(startsAt).toISOString(),
      location,
      capacity: Number(capacity),
      organizer_id: userData.user.id,
      status: 'aberto',
    });
    if (insertError) setError(insertError.message);
    else { setNotice('Evento criado e aberto para inscrições.'); setTitle(''); setDescription(''); await loadEvents(); }
    setBusy(false);
  }

  async function confirmAttendance(r: Registration) {
    setError(null); setNotice(null);
    const { error: rpcError } = await supabase.rpc('confirm_attendance', {
      p_event_id: r.event_id,
      p_user_id: r.user_id,
    });
    if (rpcError) setError(rpcError.message);
    else setNotice(`Presença de ${r.user?.display_name ?? 'participante'} confirmada. Carimbo concedido.`);
    if (selected) await loadAttendees(selected);
  }

  if (!myEvents) return error ? <Alert kind="error">{error}</Alert> : <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Organização</h1>

      <Card>
        <h2 className="mb-3 font-semibold">Novo evento</h2>
        <form onSubmit={createEvent} className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Título" value={title} onChange={(e) => setTitle(e.target.value)} required className="sm:col-span-2" />
          <Input placeholder="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} className="sm:col-span-2" />
          <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
          <Input placeholder="Local" value={location} onChange={(e) => setLocation(e.target.value)} />
          <Input type="number" min={1} placeholder="Capacidade" value={capacity}
            onChange={(e) => setCapacity(e.target.value)} required />
          <div className="flex items-end">
            <Button type="submit" disabled={busy}>{busy ? 'Criando…' : 'Criar evento'}</Button>
          </div>
        </form>
      </Card>

      {notice && <Alert kind="success">{notice}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}

      <section>
        <h2 className="mb-3 font-semibold">Meus eventos</h2>
        <div className="space-y-2">
          {myEvents.map((ev) => (
            <Card key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{ev.title}</p>
                <p className="text-xs text-ink/50">{formatDateTime(ev.starts_at)} · {ev.capacity} vagas · {ev.status}</p>
              </div>
              <Button variant="ghost" onClick={() => setSelected(selected === ev.id ? null : ev.id)}>
                {selected === ev.id ? 'Fechar lista' : 'Ver inscritos'}
              </Button>
            </Card>
          ))}
          {myEvents.length === 0 && <Alert kind="info">Você ainda não tem eventos.</Alert>}
        </div>
      </section>

      {selected && (
        <section>
          <h2 className="mb-3 font-semibold">Inscritos</h2>
          {!attendees ? <Spinner /> : attendees.length === 0 ? (
            <Alert kind="info">Nenhum inscrito ainda.</Alert>
          ) : (
            <div className="space-y-2">
              {attendees.map((r) => (
                <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{r.user?.display_name ?? 'Participante'}</p>
                    <p className="text-xs text-ink/50">
                      Inscrito em {formatDateTime(r.registered_at)}
                      {r.status === 'cancelada' ? ' · cancelada' : ''}
                    </p>
                  </div>
                  {r.attendance_confirmed_at ? (
                    <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-1 text-xs text-accent">
                      Presença confirmada ✓
                    </span>
                  ) : r.status === 'confirmada' ? (
                    <Button onClick={() => void confirmAttendance(r)}>Confirmar presença</Button>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

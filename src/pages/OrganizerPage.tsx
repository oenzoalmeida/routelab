import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  confirmAttendance, createEvent, listEvents, listRegistrations, regenerateCheckInCode,
} from '../lib/db';
import type { AppEvent, RegistrationWithUser as Registration } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { Alert, Button, Card, Input, Spinner } from '../components/ui';

export default function OrganizerPage() {
  const [myEvents, setMyEvents] = useState<AppEvent[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<Registration[] | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [capacity, setCapacity] = useState('30');
  const [busy, setBusy] = useState(false);

  const loadEvents = useCallback(async () => {
    try {
      const all = await listEvents();
      setMyEvents(all);
    } catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  const openEvent = useCallback(async (eventId: string) => {
    setSelected(eventId); setAttendees(null); setQrDataUrl(null);
    try {
      const ev = myEvents?.find((e) => e.id === eventId);
      let code = ev?.checkInCode ?? '';
      if (!code) code = await regenerateCheckInCode(eventId);
      setAttendees(await listRegistrations(eventId));
      const url = `${window.location.origin}/validar?evento=${eventId}&codigo=${code}`;
      setQrDataUrl(await QRCode.toDataURL(url, { width: 240, margin: 1, color: { dark: '#080F0C', light: '#F5F7F4' } }));
    } catch (e) {
      setError((e as Error).message);
      setAttendees([]);
    }
  }, [myEvents]);

  async function submitEvent(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      await createEvent({
        title, description, startsAt: new Date(startsAt).toISOString(),
        location, capacity: Number(capacity), status: 'aberto',
      } as Omit<AppEvent, 'id'>);
      setNotice('Evento criado e aberto para inscrições.');
      setTitle(''); setDescription('');
      await loadEvents();
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  async function confirm(r: Registration) {
    setError(null); setNotice(null);
    try {
      await confirmAttendance(r.eventId, r.userId);
      setNotice(`Presença confirmada. Carimbo concedido a ${r.userName}.`);
      if (selected) setAttendees(await listRegistrations(selected));
    } catch (e) { setError((e as Error).message); }
  }

  if (!myEvents) return error ? <Alert kind="error">{error}</Alert> : <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Organização</h1>

      <Card>
        <h2 className="mb-3 font-semibold">Novo evento</h2>
        <form onSubmit={submitEvent} className="grid gap-3 sm:grid-cols-2">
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
        <h2 className="mb-3 font-semibold">Eventos</h2>
        <div className="space-y-2">
          {myEvents.map((ev) => (
            <Card key={ev.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{ev.title}</p>
                <p className="text-xs text-ink/50">{formatDateTime(ev.startsAt)} · {ev.capacity} vagas · {ev.status}</p>
              </div>
              <Button variant="ghost" onClick={() => (selected === ev.id ? setSelected(null) : void openEvent(ev.id))}>
                {selected === ev.id ? 'Fechar' : 'Inscritos & Check-in'}
              </Button>
            </Card>
          ))}
          {myEvents.length === 0 && <Alert kind="info">Nenhum evento ainda.</Alert>}
        </div>
      </section>

      {selected && (
        <section className="space-y-4">
          <Card>
            <h2 className="mb-2 font-semibold">QR Code de check-in</h2>
            <p className="mb-3 text-sm text-ink/60">
              Mostre este QR aos participantes. Ele abre a validação, mas a presença só é
              confirmada por você (ou um admin), autenticado — o QR sozinho não concede carimbo.
            </p>
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Code de check-in" className="rounded-xl border border-white/10" width={240} height={240} />
            ) : <Spinner />}
          </Card>

          <div>
            <h2 className="mb-3 font-semibold">Inscritos</h2>
            {!attendees ? <Spinner /> : attendees.length === 0 ? (
              <Alert kind="info">Nenhum inscrito ainda.</Alert>
            ) : (
              <div className="space-y-2">
                {attendees.map((r) => (
                  <Card key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{r.userName}</p>
                      <p className="text-xs text-ink/50">
                        Inscrito em {formatDateTime(r.registeredAt)}
                        {r.status === 'cancelada' ? ' · cancelada' : ''}
                      </p>
                    </div>
                    {r.attendanceConfirmedAt ? (
                      <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-1 text-xs text-accent">
                        Presença confirmada ✓
                      </span>
                    ) : r.status === 'confirmada' ? (
                      <Button onClick={() => void confirm(r)}>Confirmar presença</Button>
                    ) : null}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

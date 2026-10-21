import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { confirmAttendance, getEvent, listRegistrations } from '../lib/db';
import type { AppEvent, RegistrationWithUser as Registration } from '../lib/types';
import { Alert, Button, Card, Input } from '../components/ui';

/**
 * Validação de presença via QR/código. O QR carrega apenas evento+codigo;
 * a confirmação exige usuário autenticado organizador do evento (ou admin)
 * — verificado no cliente E nas Security Rules do Firestore.
 */
export default function ValidatePage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { profile, role } = useAuth();
  const [event, setEvent] = useState<AppEvent | null>(null);
  const [attendees, setAttendees] = useState<Registration[]>([]);
  const [eventId, setEventId] = useState(params.get('evento') ?? '');
  const [code, setCode] = useState(params.get('codigo') ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = params.get('evento');
    if (!id) return;
    getEvent(id).then(setEvent).catch((e) => setError(e.message));
  }, [params]);

  useEffect(() => {
    if (event) void listRegistrations(event.id).then(setAttendees).catch(() => setAttendees([]));
  }, [event]);

  async function load() {
    setBusy(true); setError(null);
    try {
      const ev = await getEvent(eventId.trim());
      if (!ev) throw new Error('Evento não encontrado.');
      setEvent(ev);
      setAttendees(await listRegistrations(ev.id));
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const isOrganizer = event && (role === 'admin' || event.organizerId === profile?.id);
  const pending = attendees.filter((r) => r.status === 'confirmada' && !r.attendanceConfirmedAt);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Validar presença</h1>

      {!event && (
        <Card className="space-y-3">
          <p className="text-sm text-ink/60">
            Informe o identificador do evento (ou escaneie o QR Code do organizador).
          </p>
          <Input placeholder="ID do evento" value={eventId} onChange={(e) => setEventId(e.target.value)} />
          <Button onClick={() => void load()} disabled={busy}>Abrir evento</Button>
        </Card>
      )}

      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      {event && (
        <>
          <Card>
            <h2 className="font-semibold">{event.title}</h2>
            {isOrganizer ? (
              <>
                <p className="mt-1 text-sm text-ink/60">
                  Modo organizador: confirme a presença dos inscritos abaixo. O carimbo é
                  concedido uma única vez por participante.
                </p>
                <p className="mt-2 text-xs text-ink/50">
                  Código de check-in deste evento: <b className="text-accent">{event.checkInCode ?? '—'}</b>
                </p>
              </>
            ) : (
              <div className="mt-3 space-y-3">
                <Alert kind="info">
                  Este QR/código apenas direciona à validação. A confirmação deve ser feita
                  pelo organizador do evento logado nesta tela.
                </Alert>
                <Button variant="ghost" onClick={() => nav('/entrar')}>Entrar com a conta do organizador</Button>
              </div>
            )}
          </Card>

          {isOrganizer && (
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold">Validar por código</h3>
              <div className="flex gap-2">
                <Input placeholder="Código do participante" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <p className="text-xs text-ink/50">
                Pendentes: {pending.length} · Para validar, toque no participante na lista abaixo.
              </p>
            </Card>
          )}

          {isOrganizer && (
            <div className="space-y-2">
              {attendees.filter((r) => r.status === 'confirmada').map((r) => (
                <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="font-medium">{r.userName}</span>
                  {r.attendanceConfirmedAt ? (
                    <span className="rounded-full border border-accent/50 bg-accent/10 px-3 py-1 text-xs text-accent">
                      Presença confirmada ✓
                    </span>
                  ) : (
                    <Button
                      onClick={async () => {
                        setBusy(true); setError(null); setNotice(null);
                        try {
                          await confirmAttendance(event.id, r.userId, code || undefined);
                          setNotice(`Presença de ${r.userName} confirmada.`);
                          setAttendees(await listRegistrations(event.id));
                        } catch (e) { setError((e as Error).message); }
                        setBusy(false);
                      }}
                      disabled={busy}
                    >
                      Confirmar presença
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

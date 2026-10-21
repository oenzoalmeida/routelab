import {
  addDoc, collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy,
  query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type {
  AppEvent, Idea, IdeaStage, Registration, RegistrationWithUser, Stamp, StampType, UserProfile, UserRole,
} from './types';

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
const regRef = (eventId: string, userId: string) =>
  doc(db, 'events', eventId, 'registrations', userId);
const stampId = (userId: string, type: StampType, originId: string | null) =>
  `${userId}_${type}_${originId ?? 'geral'}`;

export class OpError extends Error {}

async function requireUid(): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new OpError('Você precisa estar autenticado.');
  return uid;
}

async function getRole(uid: string): Promise<UserRole> {
  const snap = await getDoc(doc(db, 'users', uid));
  return (snap.data()?.role as UserRole) ?? 'participante';
}

async function isEventOrganizerOrAdmin(eventId: string, uid: string): Promise<boolean> {
  const role = await getRole(uid);
  if (role === 'admin') return true;
  const ev = await getDoc(doc(db, 'events', eventId));
  return ev.data()?.organizerId === uid;
}

// ---------------------------------------------------------------------
// Usuários
// ---------------------------------------------------------------------
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const d = snap.data()!;
  return { id: snap.id, displayName: d.displayName ?? '', role: d.role ?? 'participante' };
}

export async function listUsers(): Promise<UserProfile[]> {
  const snap = await getDocs(query(collection(db, 'users'), orderBy('displayName')));
  return snap.docs.map((d) => ({
    id: d.id, displayName: d.data().displayName ?? '', role: d.data().role ?? 'participante',
  }));
}

export async function ensureUserDoc(uid: string, displayName: string): Promise<void> {
  await setDoc(doc(db, 'users', uid), { displayName, role: 'participante' }, { merge: true });
}

export async function setUserRole(userId: string, role: UserRole): Promise<void> {
  const uid = await requireUid();
  const role0 = await getRole(uid);
  if (role0 !== 'admin') throw new OpError('Somente administradores alteram papéis.');
  await runTransaction(db, async (tx) => {
    tx.update(doc(db, 'users', userId), { role });
    tx.set(doc(collection(db, 'auditLog')), {
      actorId: uid, action: 'set_user_role', entityId: userId,
      details: { newRole: role }, createdAt: serverTimestamp(),
    });
  });
}

// ---------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------
export async function listEvents(): Promise<AppEvent[]> {
  const snap = await getDocs(query(collection(db, 'events'), orderBy('startsAt')));
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as AppEvent))
    .filter((e) => e.status !== 'rascunho');
}

export async function getEvent(id: string): Promise<AppEvent | null> {
  const snap = await getDoc(doc(db, 'events', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AppEvent) : null;
}

export function subscribeEvent(id: string, cb: (ev: AppEvent | null) => void): () => void {
  return onSnapshot(doc(db, 'events', id), (snap) => {
    cb(snap.exists() ? ({ id: snap.id, ...snap.data() } as AppEvent) : null);
  });
}

export async function createEvent(ev: Omit<AppEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const uid = await requireUid();
  if (!(await getRole(uid)).match(/organizador|admin/)) {
    throw new OpError('Somente organizadores criam eventos.');
  }
  const ref = await addDoc(collection(db, 'events'), {
    ...ev, organizerId: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'events', ref.id, 'counters', 'registrations'), { confirmedCount: 0 });
  return ref.id;
}

export async function updateEvent(eventId: string, data: Partial<AppEvent>): Promise<void> {
  const uid = await requireUid();
  if (!(await isEventOrganizerOrAdmin(eventId, uid))) {
    throw new OpError('Sem permissão para editar este evento.');
  }
  await updateDoc(doc(db, 'events', eventId), { ...data, updatedAt: serverTimestamp() });
}

/** Gera (ou regenera) o código de check-in do evento — usado no QR Code. */
export async function regenerateCheckInCode(eventId: string): Promise<string> {
  const uid = await requireUid();
  if (!(await isEventOrganizerOrAdmin(eventId, uid))) {
    throw new OpError('Sem permissão para gerar o código de check-in.');
  }
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  await updateEvent(eventId, { checkInCode: code } as Partial<AppEvent>);
  return code;
}

// ---------------------------------------------------------------------
// Inscrições (transação atômica com contador de capacidade)
// ---------------------------------------------------------------------
export async function registerForEvent(eventId: string): Promise<boolean> {
  const uid = await requireUid();
  let autoStamp = false;
  await runTransaction(db, async (tx) => {
    const evSnap = await tx.get(doc(db, 'events', eventId));
    if (!evSnap.exists()) throw new OpError('Evento inexistente.');
    const ev = evSnap.data() as AppEvent;
    if (ev.status !== 'aberto') throw new OpError('Inscrições encerradas para este evento.');

    const counterRef = doc(db, 'events', eventId, 'counters', 'registrations');
    const counterSnap = await tx.get(counterRef);
    const confirmed = counterSnap.exists() ? (counterSnap.data()!.confirmedCount as number ?? 0) : 0;
    if (confirmed >= ev.capacity) throw new OpError('Capacidade esgotada.');

    const regRef2 = regRef(eventId, uid);
    const regSnap = await tx.get(regRef2);
    if (regSnap.exists() && regSnap.data()!.status === 'confirmada') {
      throw new OpError('Inscrição duplicada.');
    }

    tx.set(regRef2, {
      userId: uid, status: 'confirmada',
      registeredAt: serverTimestamp(), cancelledAt: null,
      attendanceConfirmedBy: null, attendanceConfirmedAt: null,
    });
    tx.set(counterRef, { confirmedCount: confirmed + 1 }, { merge: true });

    const settingsSnap = await tx.get(doc(db, 'appSettings', 'rules'));
    autoStamp = settingsSnap.exists() && settingsSnap.data()!.autoStampInscrito === true;
    if (autoStamp) {
      const sid = stampId(uid, 'inscrito', eventId);
      const stampSnap = await tx.get(doc(db, 'stamps', sid));
      if (!stampSnap.exists()) {
        tx.set(doc(db, 'stamps', sid), {
          userId: uid, type: 'inscrito', origin: ev.title, originId: eventId,
          status: 'ativo', grantedBy: uid, grantedAt: serverTimestamp(),
        });
      }
    }
  });
  return autoStamp;
}

export async function cancelRegistration(eventId: string): Promise<void> {
  const uid = await requireUid();
  await runTransaction(db, async (tx) => {
    const ref = regRef(eventId, uid);
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data()!.status !== 'confirmada') {
      throw new OpError('Inscrição não encontrada.');
    }
    tx.update(ref, { status: 'cancelada', cancelledAt: serverTimestamp() });
    const counterRef = doc(db, 'events', eventId, 'counters', 'registrations');
    const counterSnap = await tx.get(counterRef);
    const confirmed = counterSnap.exists() ? (counterSnap.data()!.confirmedCount as number ?? 1) : 1;
    tx.set(counterRef, { confirmedCount: Math.max(0, confirmed - 1) }, { merge: true });
  });
}

export async function listRegistrations(eventId: string): Promise<RegistrationWithUser[]> {  const snap = await getDocs(collection(db, 'events', eventId, 'registrations'));
  const out: RegistrationWithUser[] = [];
  for (const d of snap.docs) {
    const data = d.data();
    let userName = 'Participante';
    if (data.userId) {
      const u = await getDoc(doc(db, 'users', data.userId));
      if (u.exists()) userName = u.data()!.displayName ?? 'Participante';
    }
    out.push({
      id: d.id, eventId, userId: data.userId, status: data.status,
      registeredAt: data.registeredAt?.toDate?.().toISOString() ?? '',
      cancelledAt: data.cancelledAt?.toDate?.().toISOString() ?? null,
      attendanceConfirmedBy: data.attendanceConfirmedBy ?? null,
      attendanceConfirmedAt: data.attendanceConfirmedAt?.toDate?.().toISOString() ?? null,
      userName,
    });
  }
  return out.sort((a, b) => a.userName.localeCompare(b.userName));
}

export function subscribeMyRegistration(
  eventId: string, userId: string, cb: (r: Registration | null) => void
): () => void {
  return onSnapshot(regRef(eventId, userId), (snap) => {
    if (!snap.exists()) return cb(null);
    const d = snap.data()!;
    cb({
      id: snap.id, eventId, userId, status: d.status,
      registeredAt: d.registeredAt?.toDate?.().toISOString() ?? '',
      cancelledAt: d.cancelledAt?.toDate?.().toISOString() ?? null,
      attendanceConfirmedBy: d.attendanceConfirmedBy ?? null,
      attendanceConfirmedAt: d.attendanceConfirmedAt?.toDate?.().toISOString() ?? null,
    });
  });
}

export async function countConfirmedRegistrations(eventId: string): Promise<number> {
  const snap = await getDoc(doc(db, 'events', eventId, 'counters', 'registrations'));
  return snap.exists() ? (snap.data().confirmedCount as number ?? 0) : 0;
}

// ---------------------------------------------------------------------
// Presença + carimbo (transação única, auditada; valida papel via regras)
// ---------------------------------------------------------------------
export async function confirmAttendance(eventId: string, targetUid: string, checkInCode?: string): Promise<void> {
  const uid = await requireUid();
  await runTransaction(db, async (tx) => {
    const evSnap = await tx.get(doc(db, 'events', eventId));
    if (!evSnap.exists()) throw new OpError('Evento inexistente.');
    const ev = evSnap.data() as AppEvent;
    const role = (await tx.get(doc(db, 'users', uid))).data()?.role as UserRole | undefined;
    const authorized = role === 'admin' || ev.organizerId === uid;
    if (!authorized) throw new OpError('Somente o organizador ou um administrador pode confirmar presença.');
    if (checkInCode !== undefined && (ev.checkInCode ?? '') !== checkInCode.toUpperCase()) {
      throw new OpError('Código de check-in inválido.');
    }

    const regSnap = await tx.get(regRef(eventId, targetUid));
    if (!regSnap.exists() || regSnap.data()!.status !== 'confirmada') {
      throw new OpError('Participante não está inscrito neste evento.');
    }
    if (regSnap.data()!.attendanceConfirmedAt) {
      throw new OpError('Presença já confirmada.');
    }

    tx.update(regRef(eventId, targetUid), {
      attendanceConfirmedBy: uid, attendanceConfirmedAt: serverTimestamp(),
    });

    const sid = stampId(targetUid, 'presenca', eventId);
    const stampSnap = await tx.get(doc(db, 'stamps', sid));
    if (!stampSnap.exists()) {
      tx.set(doc(db, 'stamps', sid), {
        userId: targetUid, type: 'presenca', origin: ev.title, originId: eventId,
        status: 'ativo', grantedBy: uid, grantedAt: serverTimestamp(),
      });
    }

    tx.set(doc(collection(db, 'auditLog')), {
      actorId: uid, action: 'confirm_attendance', entityId: eventId,
      details: { targetUser: targetUid }, createdAt: serverTimestamp(),
    });
  });
}

// ---------------------------------------------------------------------
// Carimbos
// ---------------------------------------------------------------------
export async function grantStamp(
  targetUid: string, type: StampType, origin: string, originId: string | null
): Promise<void> {
  const uid = await requireUid();
  await runTransaction(db, async (tx) => {
    const actorSnap = await tx.get(doc(db, 'users', uid));
    const role = actorSnap.data()?.role as UserRole | undefined;
    if (role !== 'organizador' && role !== 'admin') {
      throw new OpError('Sem permissão para conceder carimbos.');
    }
    if (targetUid === uid && role !== 'admin') {
      throw new OpError('Não é possível conceder carimbo a si mesmo.');
    }
    const sid = stampId(targetUid, type, originId);
    const existing = await tx.get(doc(db, 'stamps', sid));
    if (existing.exists()) {
      if (existing.data()!.status === 'ativo') throw new OpError('Carimbo duplicado.');
      tx.update(doc(db, 'stamps', sid), { status: 'ativo', revokedBy: null, revokedAt: null });
    } else {
      tx.set(doc(db, 'stamps', sid), {
        userId: targetUid, type, origin, originId,
        status: 'ativo', grantedBy: uid, grantedAt: serverTimestamp(),
      });
    }
    tx.set(doc(collection(db, 'auditLog')), {
      actorId: uid, action: 'grant_stamp', entityId: targetUid,
      details: { type, origin }, createdAt: serverTimestamp(),
    });
  });
}

export async function revokeStamp(stampDocId: string, reason: string): Promise<void> {
  const uid = await requireUid();
  await runTransaction(db, async (tx) => {
    const actorSnap = await tx.get(doc(db, 'users', uid));
    if (actorSnap.data()?.role !== 'admin') {
      throw new OpError('Somente administradores revogam carimbos.');
    }
    const ref = doc(db, 'stamps', stampDocId);
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data()!.status !== 'ativo') {
      throw new OpError('Carimbo não encontrado ou já revogado.');
    }
    tx.update(ref, { status: 'revogado', revokedBy: uid, revokedAt: serverTimestamp() });
    tx.set(doc(collection(db, 'auditLog')), {
      actorId: uid, action: 'revoke_stamp', entityId: stampDocId,
      details: { reason }, createdAt: serverTimestamp(),
    });
  });
}

export async function listStamps(userId?: string): Promise<Stamp[]> {
  const q = userId
    ? query(collection(db, 'stamps'), where('userId', '==', userId), orderBy('grantedAt', 'desc'))
    : query(collection(db, 'stamps'), orderBy('grantedAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id, ...(d.data() as Omit<Stamp, 'id'>),
    grantedAt: d.data().grantedAt?.toDate?.().toISOString() ?? '',
    revokedAt: d.data().revokedAt?.toDate?.().toISOString() ?? null,
  }));
}

export function subscribeMyStamps(userId: string, cb: (s: Stamp[]) => void): () => void {
  return onSnapshot(
    query(collection(db, 'stamps'), where('userId', '==', userId), orderBy('grantedAt', 'desc')),
    (snap) => {
      cb(snap.docs.map((d) => ({
        id: d.id, ...(d.data() as Omit<Stamp, 'id'>),
        grantedAt: d.data().grantedAt?.toDate?.().toISOString() ?? '',
        revokedAt: d.data().revokedAt?.toDate?.().toISOString() ?? null,
      })));
    }
  );
}

// ---------------------------------------------------------------------
// Ideias (Kanban)
// ---------------------------------------------------------------------
export async function createIdea(title: string, description: string): Promise<void> {
  const uid = await requireUid();
  await addDoc(collection(db, 'ideas'), {
    title, description, authorId: uid, stage: 'ideacao',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}

export async function listIdeas(): Promise<Idea[]> {
  const snap = await getDocs(query(collection(db, 'ideas'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({
    id: d.id, ...(d.data() as Omit<Idea, 'id'>),
    createdAt: d.data().createdAt?.toDate?.().toISOString(),
    updatedAt: d.data().updatedAt?.toDate?.().toISOString(),
  }));
}

export async function moveIdea(ideaId: string, stage: IdeaStage): Promise<void> {
  const uid = await requireUid();
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'ideas', ideaId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new OpError('Ideia não encontrada.');
    const idea = snap.data() as Idea;
    const role = (await tx.get(doc(db, 'users', uid))).data()?.role as UserRole | undefined;
    const isOrganizer = role === 'organizador' || role === 'admin';
    const isAuthor = idea.authorId === uid;
    if (!isOrganizer && !(isAuthor && stage === 'ideacao')) {
      throw new OpError('Sem permissão para mover esta ideia.');
    }
    tx.update(ref, { stage, updatedAt: serverTimestamp() });
    tx.set(doc(collection(db, 'ideaHistory')), {
      ideaId, changedBy: uid, fromStage: idea.stage, toStage: stage,
      changedAt: serverTimestamp(),
    });
  });
}

// ---------------------------------------------------------------------
// Métricas (painel admin)
// ---------------------------------------------------------------------
export async function getMetrics(): Promise<{
  participants: number; events: number; registrations: number; attendances: number;
  ideas: number; ideasExecuted: number; stampsActive: number;
}> {
  const [users, events, ideasSnap, stampsSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'events')),
    getDocs(collection(db, 'ideas')),
    getDocs(query(collection(db, 'stamps'), where('status', '==', 'ativo'))),
  ]);
  let registrations = 0, attendances = 0;
  for (const ev of events.docs) {
    const regs = await getDocs(collection(db, 'events', ev.id, 'registrations'));
    for (const r of regs.docs) {
      if (r.data().status === 'confirmada') registrations++;
      if (r.data().attendanceConfirmedAt) attendances++;
    }
  }
  return {
    participants: users.size,
    events: events.size,
    registrations,
    attendances,
    ideas: ideasSnap.size,
    ideasExecuted: ideasSnap.docs.filter((d) => d.data().stage === 'execucao').length,
    stampsActive: stampsSnap.size,
  };
}

export async function setAutoStampInscrito(enabled: boolean): Promise<void> {
  const uid = await requireUid();
  if ((await getRole(uid)) !== 'admin') throw new OpError('Somente administradores.');
  await setDoc(doc(db, 'appSettings', 'rules'), { autoStampInscrito: enabled }, { merge: true });
}

export async function getAutoStampInscrito(): Promise<boolean> {
  const snap = await getDoc(doc(db, 'appSettings', 'rules'));
  return snap.exists() && snap.data().autoStampInscrito === true;
}

/** Utilitário para limpeza segura de dados de teste. */
export async function deleteTestEvent(eventId: string): Promise<void> {
  const uid = await requireUid();
  if (!(await isEventOrganizerOrAdmin(eventId, uid))) throw new OpError('Sem permissão.');
  const regs = await getDocs(collection(db, 'events', eventId, 'registrations'));
  const stamps = await getDocs(query(collection(db, 'stamps'), where('originId', '==', eventId)));
  const batch = writeBatch(db);
  regs.docs.forEach((d) => batch.delete(d.ref));
  stamps.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'events', eventId));
  await batch.commit();
}

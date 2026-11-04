import type { IdeaStage } from './types';

/** Link gratuito "Adicionar ao Google Agenda" (sem OAuth). */
export function googleCalendarUrl(opts: {
  title: string;
  details?: string;
  location?: string;
  startsAt: string; // ISO
  durationMinutes?: number;
}): string {
  const fmt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = new Date(opts.startsAt);
  const end = new Date(start.getTime() + (opts.durationMinutes ?? 120) * 60_000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${fmt(start.toISOString())}/${fmt(end.toISOString())}`,
  });
  if (opts.details) params.set('details', opts.details);
  if (opts.location) params.set('location', opts.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export const IDEA_STAGES: { key: IdeaStage; label: string }[] = [
  { key: 'ideacao', label: 'Ideação' },
  { key: 'planejamento', label: 'Planejamento' },
  { key: 'agendamento', label: 'Agendamento' },
  { key: 'execucao', label: 'Execução' },
];

/** Regra de movimentação do Kanban aplicada também no banco (move_idea). */
export function canMoveIdea(role: string, isAuthor: boolean, target: IdeaStage): boolean {
  if (role === 'admin' || role === 'organizador') return true;
  return isAuthor && target === 'ideacao';
}

export const STAMP_LABELS: Record<string, string> = {
  inscrito: 'Inscrito',
  presenca: 'Presença',
  ideador: 'Ideador',
  colaborador: 'Colaborador',
  executor: 'Executor',
};

/** Text shown to participants instead of internal database status values. */
export function registrationStatusLabel(value: string): string {
  if (value === 'confirmada') return 'Inscrito';
  if (value === 'cancelada') return 'Cancelada';
  return 'Situação indisponível';
}

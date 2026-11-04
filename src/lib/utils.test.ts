import { describe, expect, it } from 'vitest';
import { canMoveIdea, googleCalendarUrl, IDEA_STAGES, STAMP_LABELS, registrationStatusLabel } from './utils';

describe('googleCalendarUrl', () => {
  it('gera link TEMPLATE com datas em formato UTC básico', () => {
    const url = googleCalendarUrl({
      title: 'Encontro Área 51',
      details: 'Descrição',
      location: 'Sala 51',
      startsAt: '2026-11-05T19:00:00.000Z',
      durationMinutes: 120,
    });
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('action=TEMPLATE');
    expect(url).toContain('dates=20261105T190000Z%2F20261105T210000Z');
    expect(new URL(url).searchParams.get('text')).toBe('Encontro Área 51');
    expect(new URL(url).searchParams.get('location')).toBe('Sala 51');
  });

  it('usa duração padrão de 120 minutos', () => {
    const url = googleCalendarUrl({ title: 'X', startsAt: '2026-01-01T10:00:00.000Z' });
    expect(url).toContain('dates=20260101T100000Z%2F20260101T120000Z');
  });
});

describe('canMoveIdea (espelha a regra da RPC move_idea)', () => {
  it('participante não autor move nada além de devolver à Ideação', () => {
    expect(canMoveIdea('participante', false, 'planejamento')).toBe(false);
    expect(canMoveIdea('participante', true, 'planejamento')).toBe(false);
    expect(canMoveIdea('participante', true, 'ideacao')).toBe(true);
  });

  it('organizador e admin movem para qualquer etapa', () => {
    for (const role of ['organizador', 'admin']) {
      expect(canMoveIdea(role, false, 'planejamento')).toBe(true);
      expect(canMoveIdea(role, false, 'execucao')).toBe(true);
    }
  });
});

describe('constantes de domínio', () => {
  it('tem as 4 etapas do Kanban na ordem correta', () => {
    expect(IDEA_STAGES.map((s) => s.key)).toEqual([
      'ideacao', 'planejamento', 'agendamento', 'execucao',
    ]);
  });

  it('cobre os 5 tipos de carimbo do produto', () => {
    expect(Object.keys(STAMP_LABELS).sort()).toEqual(
      ['colaborador', 'executor', 'ideador', 'inscrito', 'presenca']
    );
  });
});

describe('textos da inscrição no passaporte', () => {
  it('mostra estados de inscrição de forma compreensível', () => {
    expect(registrationStatusLabel('confirmada')).toBe('Inscrito');
    expect(registrationStatusLabel('cancelada')).toBe('Cancelada');
    expect(registrationStatusLabel('outro')).toBe('Situação indisponível');
  });
});

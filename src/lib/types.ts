export type UserRole = 'participante' | 'organizador' | 'admin';

export type StampType = 'inscrito' | 'presenca' | 'ideador' | 'colaborador' | 'executor';

export interface Profile {
  id: string;
  display_name: string;
  role: UserRole;
}

export interface Event {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  location: string;
  organizer_id: string;
  capacity: number;
  status: 'rascunho' | 'aberto' | 'encerrado' | 'cancelado';
  organizer?: Profile;
  registration_count?: number;
}

export interface Registration {
  id: string;
  event_id: string;
  user_id: string;
  status: 'confirmada' | 'cancelada';
  registered_at: string;
  cancelled_at: string | null;
  attendance_confirmed_by: string | null;
  attendance_confirmed_at: string | null;
  event?: Event;
  user?: Profile;
}

export interface Stamp {
  id: string;
  user_id: string;
  type: StampType;
  origin: string;
  origin_id: string | null;
  status: 'ativo' | 'revogado';
  granted_by: string;
  granted_at: string;
  revoked_by: string | null;
  revoked_at: string | null;
}

export type IdeaStage = 'ideacao' | 'planejamento' | 'agendamento' | 'execucao';

export interface Idea {
  id: string;
  title: string;
  description: string;
  author_id: string;
  stage: IdeaStage;
  created_at: string;
  updated_at: string;
  author?: Profile;
}

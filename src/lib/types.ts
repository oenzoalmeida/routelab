export type UserRole = 'participante' | 'organizador' | 'admin';

export type StampType = 'inscrito' | 'presenca' | 'ideador' | 'colaborador' | 'executor';

export interface UserProfile {
  id: string;
  displayName: string;
  role: UserRole;
  createdAt?: string;
}

export interface AppEvent {
  id: string;
  title: string;
  description: string;
  startsAt: string; // ISO
  location: string;
  organizerId: string;
  capacity: number;
  status: 'rascunho' | 'aberto' | 'encerrado' | 'cancelado';
  checkInCode?: string; // código de validação presencial (mostrado como QR)
  createdAt?: string;
  updatedAt?: string;
}

export interface Registration {
  id: string; // = uid do participante
  eventId: string;
  userId: string;
  status: 'confirmada' | 'cancelada';
  registeredAt: string;
  cancelledAt?: string | null;
  attendanceConfirmedBy?: string | null;
  attendanceConfirmedAt?: string | null;
}

export type RegistrationWithUser = Registration & { userName: string };

export interface Stamp {
  id: string; // determinístico: {userId}_{type}_{originId}
  userId: string;
  type: StampType;
  origin: string;
  originId: string | null;
  status: 'ativo' | 'revogado';
  grantedBy: string;
  grantedAt: string;
  revokedBy?: string | null;
  revokedAt?: string | null;
}

export type IdeaStage = 'ideacao' | 'planejamento' | 'agendamento' | 'execucao';

export interface Idea {
  id: string;
  title: string;
  description: string;
  authorId: string;
  stage: IdeaStage;
  createdAt?: string;
  updatedAt?: string;
}

export interface IdeaHistoryEntry {
  id: string;
  ideaId: string;
  changedBy: string;
  fromStage: IdeaStage | null;
  toStage: IdeaStage;
  changedAt: string;
}

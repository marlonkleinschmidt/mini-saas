import type {
  ChatMessageDeltaPayload,
  ChatMessageDTO,
  ChatMessageFailedPayload,
  ChatMessageStatusPayload,
} from './chat.js';
import type { NotificationType } from '../schemas/notifications.js';
import type { TaskStatus, TaskType } from '../schemas/tasks.js';

// §14.11 — notificação do usuário. `link` é uma rota do frontend.
export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  data: Record<string, string>;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCountDTO {
  count: number;
}

// §20.2 — estatísticas da importação CSV (`errors`: até 100 linhas detalhadas; `line` é a linha
// do arquivo, contando o cabeçalho).
export interface ImportRowErrorDTO {
  line: number;
  message: string;
}

export interface ImportStatsDTO {
  total: number;
  created: number;
  updated: number;
  failed: number;
  errors: ImportRowErrorDTO[];
}

// §14.12 — resultado de uma tarefa: PDF (`mediaFileId`), resumo de IA ou estatísticas da importação.
export interface TaskResultDTO {
  mediaFileId?: string;
  summary?: string;
  stats?: ImportStatsDTO;
}

export interface TaskErrorDTO {
  code: string;
  message: string;
}

export interface TaskDTO {
  id: string;
  type: TaskType;
  status: TaskStatus;
  progress: number;
  result: TaskResultDTO | null;
  error: TaskErrorDTO | null;
  createdAt: string;
  finishedAt: string | null;
}

// §16.3 — payloads dos eventos de socket.
// Sem `productId` quando vários produtos mudaram de uma vez (importação CSV, §20.2).
export interface ProductChangedPayload {
  productId?: string;
  action: 'created' | 'updated' | 'deleted';
}

export interface SessionRevokedPayload {
  reason: 'session_revoked' | 'tenant_suspended';
}

export interface ServerToClientEvents {
  'notification:new': (notification: NotificationDTO) => void;
  'notification:unread-count': (payload: UnreadCountDTO) => void;
  'task:updated': (task: TaskDTO) => void;
  'product:changed': (payload: ProductChangedPayload) => void;
  'session:revoked': (payload: SessionRevokedPayload) => void;
  'chat:message.status': (payload: ChatMessageStatusPayload) => void;
  'chat:message.delta': (payload: ChatMessageDeltaPayload) => void;
  'chat:message.completed': (message: ChatMessageDTO) => void;
  'chat:message.failed': (payload: ChatMessageFailedPayload) => void;
}

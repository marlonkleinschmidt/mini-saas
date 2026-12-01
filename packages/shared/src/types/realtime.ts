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

// §14.12 — resultado de uma tarefa (preenchido pelos processadores da Sprint 10).
export interface TaskResultDTO {
  mediaFileId?: string;
  summary?: string;
  stats?: Record<string, number>;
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
export interface ProductChangedPayload {
  productId: string;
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

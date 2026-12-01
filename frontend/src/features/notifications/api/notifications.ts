// §14.11 — notificações do usuário da sessão.
import { api } from '../../../lib/api';

import type {
  NotificationDTO,
  NotificationListQuery,
  Paginated,
  UnreadCountDTO,
} from '@mini-saas/shared';

type Data<T> = { data: T };

export async function listNotifications(
  query: Partial<NotificationListQuery>,
): Promise<Paginated<NotificationDTO>> {
  const response = await api.get<Paginated<NotificationDTO>>('/notifications', { params: query });
  return response.data;
}

export async function getUnreadCount(): Promise<number> {
  const response = await api.get<Data<UnreadCountDTO>>('/notifications/unread-count');
  return response.data.data.count;
}

export async function markNotificationRead(id: string): Promise<NotificationDTO> {
  const response = await api.patch<Data<NotificationDTO>>(`/notifications/${id}/read`);
  return response.data.data;
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.post('/notifications/read-all');
}

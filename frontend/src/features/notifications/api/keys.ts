import type { NotificationListQuery } from '@mini-saas/shared';

// Query keys de notificações (§21.4).
export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (query: Partial<NotificationListQuery>) => [...notificationKeys.lists(), query] as const,
  unreadCount: () => [...notificationKeys.all, 'unread-count'] as const,
};

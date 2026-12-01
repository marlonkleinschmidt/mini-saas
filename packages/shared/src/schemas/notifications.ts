import { z } from 'zod';

import { listQuerySchema } from './pagination.js';

// §12.10 — tipos de notificação.
export const NOTIFICATION_TYPES = [
  'task.completed',
  'task.failed',
  'invitation.accepted',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// §14.11 — GET /api/notifications?unread=true|false&page&pageSize (sempre do próprio usuário).
export const notificationListQuerySchema = listQuerySchema
  .pick({ page: true, pageSize: true })
  .extend({
    unread: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export type NotificationListQuery = z.input<typeof notificationListQuerySchema>;
export type NotificationListFilters = z.output<typeof notificationListQuerySchema>;

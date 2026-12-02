// §12.10 — notifications (coleção de tenant). Sempre de um usuário; removidas após 180 dias (TTL).
import { NOTIFICATION_TYPES, type NotificationType } from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface Notification {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  data: Record<string, string>;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;

const notificationSchema = createTenantSchema<Notification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, default: '', maxlength: 1000 },
    // Rota interna do frontend (nunca URL externa).
    link: { type: String, default: null, maxlength: 300, match: /^\/(?!\/)/ },
    // Objeto pequeno de ids (ex.: { taskId }).
    data: { type: Schema.Types.Mixed, default: {} },
    readAt: { type: Date, default: null },
  },
  { collection: 'notifications' },
);

notificationSchema.index({ tenantId: 1, userId: 1, readAt: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ tenantId: 1, userId: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 15_552_000 });

export const NotificationModel = model<Notification>('Notification', notificationSchema);

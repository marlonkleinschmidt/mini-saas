// §14.11 / §15.5 — central de notificações. Regra de instância: cada usuário só vê e altera as
// próprias notificações (`userId` da sessão em todo filtro); id de outro usuário/tenant → 404.
// Criar ou marcar como lida publica os eventos em tempo real para todas as abas do usuário (§16.3).
import mongoose from 'mongoose';

import { NotFoundError } from '../../base/errors/index.js';
import { publishEvent } from '../../base/events/publisher.js';
import { paginate } from '../../base/pagination/index.js';

import { NotificationModel, type NotificationDocument } from './model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type {
  NotificationDTO,
  NotificationListFilters,
  NotificationType,
  Paginated,
} from '@mini-saas/shared';

export interface NewNotification {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
  data?: Record<string, string>;
}

export function toNotificationDTO(notification: NotificationDocument): NotificationDTO {
  return {
    id: notification._id.toString(),
    type: notification.type,
    title: notification.title,
    body: notification.body,
    link: notification.link,
    data: { ...notification.data },
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
  };
}

const emptyPage = (filters: NotificationListFilters): Paginated<NotificationDTO> => ({
  data: [],
  meta: { page: filters.page, pageSize: filters.pageSize, total: 0, totalPages: 0 },
});

class NotificationsService {
  async list(
    auth: AuthContext,
    filters: NotificationListFilters,
  ): Promise<Paginated<NotificationDTO>> {
    // Superadmin sem tenant não tem notificações de domínio (§13).
    if (!auth.tenantId) return emptyPage(filters);
    const filter = {
      userId: auth.userId,
      ...(filters.unread === true && { readAt: null }),
      ...(filters.unread === false && { readAt: mongoose.trusted({ $ne: null }) }),
    };
    const page = await paginate(NotificationModel, filter, {
      page: filters.page,
      pageSize: filters.pageSize,
      sort: { createdAt: -1, _id: -1 },
    });
    return { data: page.data.map(toNotificationDTO), meta: page.meta };
  }

  async unreadCount(auth: Pick<AuthContext, 'userId' | 'tenantId'>): Promise<number> {
    if (!auth.tenantId) return 0;
    return NotificationModel.countDocuments({ userId: auth.userId, readAt: null });
  }

  async markRead(auth: AuthContext, id: string): Promise<NotificationDTO> {
    if (!auth.tenantId) throw new NotFoundError();
    const existing = await NotificationModel.findOne({ _id: id, userId: auth.userId });
    if (!existing) throw new NotFoundError();
    if (existing.readAt) return toNotificationDTO(existing);
    existing.readAt = new Date();
    await existing.save();
    await this.publishUnreadCount(auth);
    return toNotificationDTO(existing);
  }

  async markAllRead(auth: AuthContext): Promise<void> {
    if (!auth.tenantId) return;
    await NotificationModel.updateMany(
      { userId: auth.userId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    await this.publishUnreadCount(auth);
  }

  /** Cria a notificação (tenant do contexto) e avisa o usuário em tempo real. */
  async create(input: NewNotification): Promise<NotificationDTO> {
    const notification = await NotificationModel.create({
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
      data: input.data ?? {},
    });
    const dto = toNotificationDTO(notification);
    await publishEvent({ userId: input.userId }, 'notification:new', dto);
    await this.publishUnreadCount({
      userId: input.userId,
      tenantId: notification.tenantId.toString(),
    });
    return dto;
  }

  private async publishUnreadCount(auth: Pick<AuthContext, 'userId' | 'tenantId'>) {
    const count = await this.unreadCount(auth);
    await publishEvent({ userId: auth.userId }, 'notification:unread-count', { count });
  }
}

export const notificationsService = new NotificationsService();
export type { NotificationsService };

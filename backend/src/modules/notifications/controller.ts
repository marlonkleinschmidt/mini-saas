// §14.11 — controller de notificações (sempre do usuário da sessão).
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { notificationsService, type NotificationsService } from './service.js';

import type { IdParams, NotificationListFilters } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class NotificationsController extends BaseController<NotificationsService> {
  list: RequestHandler = async (req, res) => {
    const filters = req.validated.query as NotificationListFilters;
    this.paginated(res, await this.service.list(getAuth(req), filters));
  };

  unreadCount: RequestHandler = async (req, res) => {
    this.ok(res, { count: await this.service.unreadCount(getAuth(req)) });
  };

  markRead: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.markRead(getAuth(req), id));
  };

  markAllRead: RequestHandler = async (req, res) => {
    await this.service.markAllRead(getAuth(req));
    this.noContent(res);
  };
}

export const notificationsController = new NotificationsController(notificationsService);

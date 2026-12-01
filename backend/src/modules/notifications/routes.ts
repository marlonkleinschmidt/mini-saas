// §14.11 — /api/notifications (do próprio usuário).
import { idParamsSchema, notificationListQuerySchema } from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { notificationsController as controller } from './controller.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate, rateLimits.authenticated, authorize('notifications:own'));

notificationsRouter.get('/', validate({ query: notificationListQuerySchema }), controller.list);
notificationsRouter.get('/unread-count', controller.unreadCount);
notificationsRouter.patch('/:id/read', validate({ params: idParamsSchema }), controller.markRead);
notificationsRouter.post('/read-all', controller.markAllRead);

// §14.6 — /api/users (equipe do tenant da sessão).
import {
  idParamsSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  userListQuerySchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { usersController as controller } from './controller.js';

export const usersRouter = Router();

usersRouter.use(authenticate, rateLimits.authenticated);

usersRouter.get(
  '/',
  authorize('users:read'),
  validate({ query: userListQuerySchema }),
  controller.list,
);
usersRouter.get(
  '/:id',
  authorize('users:read'),
  validate({ params: idParamsSchema }),
  controller.getById,
);
usersRouter.patch(
  '/:id/role',
  authorize('users:update_role'),
  validate({ params: idParamsSchema, body: updateUserRoleSchema }),
  controller.updateRole,
);
usersRouter.patch(
  '/:id/status',
  authorize('users:disable'),
  validate({ params: idParamsSchema, body: updateUserStatusSchema }),
  controller.updateStatus,
);

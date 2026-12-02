// §14.13 — /api/platform (superadmin).
import {
  idParamsSchema,
  platformTenantListQuerySchema,
  updateTenantStatusSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { platformController as controller } from './controller.js';

export const platformRouter = Router();

platformRouter.use(authenticate, rateLimits.authenticated, authorize('platform:tenants'));

platformRouter.get(
  '/tenants',
  validate({ query: platformTenantListQuerySchema }),
  controller.listTenants,
);
platformRouter.patch(
  '/tenants/:id/status',
  validate({ params: idParamsSchema, body: updateTenantStatusSchema }),
  controller.updateTenantStatus,
);
platformRouter.get('/stats', controller.stats);

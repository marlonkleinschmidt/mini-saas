// §14.5 — /api/tenant (empresa da sessão).
import { updateTenantSchema } from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { tenantsController as controller } from './controller.js';

export const tenantRouter = Router();

tenantRouter.use(authenticate, rateLimits.authenticated);

tenantRouter.get('/', authorize('tenant:read'), controller.get);
tenantRouter.patch(
  '/',
  authorize('tenant:update'),
  validate({ body: updateTenantSchema }),
  controller.update,
);

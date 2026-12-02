// §14.12 — /api/ai. Disparo de tarefa: rate limit de uploads/tarefas (10/min por usuário).
import { catalogSummarySchema } from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { aiController as controller } from './controller.js';

export const aiRouter = Router();

aiRouter.use(authenticate, rateLimits.authenticated);

aiRouter.post(
  '/catalog-summary',
  authorize('ai:catalog_summary'),
  rateLimits.uploads,
  validate({ body: catalogSummarySchema }),
  controller.catalogSummary,
);

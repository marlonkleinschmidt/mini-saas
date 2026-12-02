// §14.12 — /api/reports. Disparo de tarefa: rate limit de uploads/tarefas (10/min por usuário).
import { productsPdfReportSchema } from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { reportsController as controller } from './controller.js';

export const reportsRouter = Router();

reportsRouter.use(authenticate, rateLimits.authenticated);

reportsRouter.post(
  '/products-pdf',
  authorize('reports:products_pdf'),
  rateLimits.uploads,
  validate({ body: productsPdfReportSchema }),
  controller.productsPdf,
);

// §14.12 — /api/tasks (do próprio usuário). Os disparos (`/api/reports/*`, `/api/ai/*`) entram na
// Sprint 10 e usam `tasksService.start`.
import { idParamsSchema, taskListQuerySchema } from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { tasksController as controller } from './controller.js';

export const tasksRouter = Router();

tasksRouter.use(authenticate, rateLimits.authenticated, authorize('tasks:own'));

tasksRouter.get('/', validate({ query: taskListQuerySchema }), controller.list);
tasksRouter.get('/:id', validate({ params: idParamsSchema }), controller.get);

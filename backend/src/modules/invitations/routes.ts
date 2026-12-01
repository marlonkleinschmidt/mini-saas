// §14.7 — /api/invitations (convites do tenant da sessão).
import {
  createInvitationSchema,
  idParamsSchema,
  invitationListQuerySchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { invitationsController as controller } from './controller.js';

export const invitationsRouter = Router();

invitationsRouter.use(authenticate, rateLimits.authenticated, authorize('invitations:manage'));

invitationsRouter.get('/', validate({ query: invitationListQuerySchema }), controller.list);
invitationsRouter.post('/', validate({ body: createInvitationSchema }), controller.create);
invitationsRouter.post('/:id/resend', validate({ params: idParamsSchema }), controller.resend);
invitationsRouter.delete('/:id', validate({ params: idParamsSchema }), controller.revoke);

// §14.7 — controller de convites (rotas autenticadas). Prévia e aceite públicos ficam no auth.
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { invitationsService, type InvitationsService } from './service.js';

import type { CreateInvitationInput, IdParams, InvitationListQuery } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class InvitationsController extends BaseController<InvitationsService> {
  list: RequestHandler = async (req, res) => {
    this.paginated(res, await this.service.list(req.validated.query as InvitationListQuery));
  };

  create: RequestHandler = async (req, res) => {
    const input = req.validated.body as CreateInvitationInput;
    this.created(res, await this.service.create(getAuth(req), input));
  };

  resend: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.resend(getAuth(req), id));
  };

  revoke: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    await this.service.revoke(getAuth(req), id);
    this.noContent(res);
  };
}

export const invitationsController = new InvitationsController(invitationsService);

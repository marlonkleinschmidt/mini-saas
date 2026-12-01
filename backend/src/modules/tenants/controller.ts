// §14.5 — empresa da sessão. O id do tenant vem só do JWT (`req.auth`), nunca da requisição.
import { ForbiddenError } from '../../base/errors/index.js';
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { tenantsService, type TenantsService } from './service.js';

import type { UpdateTenantInput } from '@mini-saas/shared';
import type { Request, RequestHandler } from 'express';

function sessionTenantId(req: Request): string {
  const { tenantId } = getAuth(req);
  if (!tenantId) throw new ForbiddenError();
  return tenantId;
}

class TenantsController extends BaseController<TenantsService> {
  get: RequestHandler = async (req, res) => {
    this.ok(res, await this.service.getDetails(sessionTenantId(req)));
  };

  update: RequestHandler = async (req, res) => {
    const input = req.validated.body as UpdateTenantInput;
    this.ok(res, await this.service.update(sessionTenantId(req), input));
  };
}

export const tenantsController = new TenantsController(tenantsService);

// §14.13 — controller da plataforma: lê `req.validated` e delega ao service (nunca importa models).
import { BaseController } from '../../base/http/base-controller.js';

import { platformService, type PlatformService } from './service.js';

import type { IdParams, PlatformTenantListQuery, UpdateTenantStatusInput } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class PlatformController extends BaseController<PlatformService> {
  listTenants: RequestHandler = async (req, res) => {
    this.paginated(
      res,
      await this.service.listTenants(req.validated.query as PlatformTenantListQuery),
    );
  };

  updateTenantStatus: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const { status } = req.validated.body as UpdateTenantStatusInput;
    this.ok(res, await this.service.updateTenantStatus(id, status));
  };

  stats: RequestHandler = async (_req, res) => {
    this.ok(res, await this.service.stats());
  };
}

export const platformController = new PlatformController(platformService);

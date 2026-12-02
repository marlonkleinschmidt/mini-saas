// §14.12 — controller do resumo por IA: `202 { data: { task } }`.
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { aiService, type AiService } from './service.js';

import type { CatalogSummaryInput } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class AiController extends BaseController<AiService> {
  catalogSummary: RequestHandler = async (req, res) => {
    const input = req.validated.body as CatalogSummaryInput;
    this.accepted(res, { task: await this.service.startCatalogSummary(getAuth(req), input) });
  };
}

export const aiController = new AiController(aiService);

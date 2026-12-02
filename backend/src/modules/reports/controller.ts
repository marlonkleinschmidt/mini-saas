// §14.12 — controller de relatórios: `202 { data: { task } }`.
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { reportsService, type ReportsService } from './service.js';

import type { ProductsPdfReportInput } from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class ReportsController extends BaseController<ReportsService> {
  productsPdf: RequestHandler = async (req, res) => {
    const filters = req.validated.body as ProductsPdfReportInput;
    this.accepted(res, { task: await this.service.startProductsPdf(getAuth(req), filters) });
  };
}

export const reportsController = new ReportsController(reportsService);

// §14.12 / §20.1 — disparo do relatório PDF (api): só cria a tarefa e enfileira; o PDF é gerado no
// worker (`jobs/products-pdf.ts`). O mesmo filtro em 1 minuto devolve a mesma tarefa.
import { JOB_NAMES, type ProductsPdfReportInput, type TaskDTO } from '@mini-saas/shared';

import { tasksService } from '../tasks/service.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';

export const reportsService = {
  startProductsPdf(auth: AuthContext, filters: ProductsPdfReportInput): Promise<TaskDTO> {
    return tasksService.start(auth, {
      type: 'report.products_pdf',
      queue: 'reports',
      jobName: JOB_NAMES.reportProductsPdf,
      input: filters,
      payload: { filters },
    });
  },
};

export type ReportsService = typeof reportsService;

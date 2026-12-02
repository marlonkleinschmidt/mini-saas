// §14.12 / §17.1 — disparo do resumo do catálogo (api). Só cria a tarefa e enfileira: a api nunca
// importa o agente nem o modelo (`jobs/catalog-summary.ts` roda só no worker).
import { JOB_NAMES, type CatalogSummaryInput, type TaskDTO } from '@mini-saas/shared';

import { tasksService } from '../tasks/service.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';

export const aiService = {
  startCatalogSummary(auth: AuthContext, input: CatalogSummaryInput): Promise<TaskDTO> {
    return tasksService.start(auth, {
      type: 'ai.catalog_summary',
      queue: 'ai',
      jobName: JOB_NAMES.aiCatalogSummary,
      input,
      payload: input,
    });
  },
};

export type AiService = typeof aiService;

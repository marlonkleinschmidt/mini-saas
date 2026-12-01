// §15.4 — `tasks.prune` (diário): remove `background_tasks` finalizadas (concluídas ou com falha)
// há mais de 90 dias. Job de plataforma (todos os tenants).
import { maintenanceJobSchema } from '@mini-saas/shared';
import mongoose from 'mongoose';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { BackgroundTaskModel } from '../../tasks/model.js';

const RETENTION_MS = 90 * 24 * 3600_000;

export const tasksPruneProcessor = createProcessor(
  maintenanceJobSchema,
  async () => {
    const { deletedCount } = await BackgroundTaskModel.deleteMany({
      status: mongoose.trusted({ $in: ['completed', 'failed'] }),
      finishedAt: mongoose.trusted({ $lt: new Date(Date.now() - RETENTION_MS) }),
    });
    logger.info({ deletedTasks: deletedCount }, 'limpeza de tarefas concluída');
  },
  { scope: 'tenant' },
);

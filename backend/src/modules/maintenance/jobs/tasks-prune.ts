// §15.4 — `tasks.prune` (diário): remove `background_tasks` finalizadas (concluídas ou com falha)
// há mais de 90 dias. O PDF de relatório da tarefa removida vira `orphan` antes (sai do disco na
// próxima `media.orphans-cleanup`); se o job cair no meio, a tarefa ainda existe e é removida na
// execução seguinte. Job de plataforma (todos os tenants).
import { maintenanceJobSchema } from '@mini-saas/shared';
import mongoose from 'mongoose';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { MediaFileModel } from '../../media/model.js';
import { BackgroundTaskModel } from '../../tasks/model.js';

const RETENTION_MS = 90 * 24 * 3600_000;

export const tasksPruneProcessor = createProcessor(
  maintenanceJobSchema,
  async () => {
    const filter = {
      status: mongoose.trusted({ $in: ['completed', 'failed'] }),
      finishedAt: mongoose.trusted({ $lt: new Date(Date.now() - RETENTION_MS) }),
    };

    const withReport = await BackgroundTaskModel.find({
      ...filter,
      'result.mediaFileId': mongoose.trusted({ $exists: true }),
    })
      .select('result.mediaFileId')
      .lean();
    const mediaIds = withReport.flatMap((task) => task.result?.mediaFileId ?? []);
    const { modifiedCount: orphanedReports } = mediaIds.length
      ? await MediaFileModel.updateMany(
          { _id: mongoose.trusted({ $in: mediaIds }), kind: 'report', status: 'active' },
          { $set: { status: 'orphan' } },
        )
      : { modifiedCount: 0 };

    const { deletedCount } = await BackgroundTaskModel.deleteMany(filter);
    logger.info({ deletedTasks: deletedCount, orphanedReports }, 'limpeza de tarefas concluída');
  },
  { scope: 'tenant' },
);

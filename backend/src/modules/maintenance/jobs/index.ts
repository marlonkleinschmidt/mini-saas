// Fila `maintenance`: um Worker para vários jobs, despachados pelo nome (§15.2).
import { JOB_NAMES } from '@mini-saas/shared';
import { UnrecoverableError, type Processor } from 'bullmq';

import { chatStuckRecoveryProcessor } from './chat-stuck-recovery.js';
import { mediaOrphansCleanupProcessor } from './media-orphans-cleanup.js';
import { tasksPruneProcessor } from './tasks-prune.js';
import { tokensCleanupProcessor } from './tokens-cleanup.js';

const processors: Record<string, Processor> = {
  [JOB_NAMES.tokensCleanup]: tokensCleanupProcessor,
  [JOB_NAMES.mediaOrphansCleanup]: mediaOrphansCleanupProcessor,
  [JOB_NAMES.tasksPrune]: tasksPruneProcessor,
  [JOB_NAMES.chatStuckRecovery]: chatStuckRecoveryProcessor,
};

export const maintenanceProcessor: Processor = async (job, token) => {
  const processor = processors[job.name];
  if (!processor) throw new UnrecoverableError(`Job de manutenção desconhecido: ${job.name}`);
  return (await processor(job, token)) as unknown;
};

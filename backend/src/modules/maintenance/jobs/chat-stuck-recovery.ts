// §15.4 — `chat.stuck-recovery` (a cada 5 min): respostas `pending`/`streaming` paradas há mais de
// 5 min cujo job não está mais na fila `ai` (worker morreu, job falhou ou sumiu) viram `failed` com
// a mensagem amigável; a conversa volta a `idle` e o usuário recebe `chat:message.failed` (o botão
// "Tentar novamente" refaz a resposta). Busca de plataforma (todos os tenants); cada correção roda
// no contexto do tenant da mensagem.
import { maintenanceJobSchema } from '@mini-saas/shared';
import mongoose from 'mongoose';

import { runWithContext } from '../../../base/context/tenant-context.js';
import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { getQueue } from '../../../core/queues.js';
import { ChatMessageModel } from '../../chat/message.model.js';
import { chatService } from '../../chat/service.js';

const STUCK_AFTER_MS = 5 * 60_000;
const BATCH_SIZE = 200;
/** Estados em que o job ainda pode produzir a resposta. */
const LIVE_JOB_STATES = new Set([
  'active',
  'waiting',
  'waiting-children',
  'delayed',
  'prioritized',
]);

async function hasLiveJob(jobId: string | null): Promise<boolean> {
  if (!jobId) return false;
  const state = await getQueue('ai').getJobState(jobId);
  return LIVE_JOB_STATES.has(state);
}

export const chatStuckRecoveryProcessor = createProcessor(
  maintenanceJobSchema,
  async () => {
    const stuck = await ChatMessageModel.find({
      role: 'assistant',
      status: mongoose.trusted({ $in: ['pending', 'streaming'] }),
      updatedAt: mongoose.trusted({ $lt: new Date(Date.now() - STUCK_AFTER_MS) }),
    }).limit(BATCH_SIZE);

    let recovered = 0;
    for (const message of stuck) {
      if (await hasLiveJob(message.jobId)) continue;
      const failed = await runWithContext(
        {
          requestId: 'chat-stuck-recovery',
          tenantId: message.tenantId.toString(),
          userId: message.userId.toString(),
        },
        () => chatService.failReply(message),
      );
      if (failed) recovered += 1;
    }
    logger.info({ checked: stuck.length, recovered }, 'recuperação de respostas presas concluída');
  },
  { scope: 'tenant' },
);

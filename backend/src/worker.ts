// Entry do worker (§15.6): um Worker BullMQ por fila. Único processo que executa o agente de IA, fala
// SMTP, gera PDF, importa CSV e roda os jobs de manutenção. Cada fila despacha pelo nome do job. No SIGTERM aguarda os jobs ativos
// (stop_grace_period de 90 s); jobs interrompidos à força ficam "stalled" e são reprocessados (os
// processadores são idempotentes).
import { JOB_NAMES, type QueueName } from '@mini-saas/shared';
import { UnrecoverableError, Worker, type Job, type Processor } from 'bullmq';

import { logger } from './core/logger.js';
import { connectMongo, disconnectMongo } from './core/mongo.js';
import { closeQueues, queueSettings } from './core/queues.js';
import { closeRedis, getRedisCache, getRedisQueue, pingRedis, redisOptions } from './core/redis.js';
import { handleShutdownSignals } from './core/shutdown.js';
import { catalogSummaryProcessor } from './modules/ai/jobs/catalog-summary.js';
import { chatReplyProcessor } from './modules/chat/jobs/chat-reply.js';
import { sendEmailProcessor } from './modules/emails/jobs/send-email.js';
import { closeTransport } from './modules/emails/transport.js';
import { chatStuckRecoveryProcessor } from './modules/maintenance/jobs/chat-stuck-recovery.js';
import { mediaOrphansCleanupProcessor } from './modules/maintenance/jobs/media-orphans-cleanup.js';
import { tasksPruneProcessor } from './modules/maintenance/jobs/tasks-prune.js';
import { tokensCleanupProcessor } from './modules/maintenance/jobs/tokens-cleanup.js';
import { bridgeProductEvents } from './modules/products/events.js';
import { importProductsCsvProcessor } from './modules/products/jobs/import-csv.js';
import { productsPdfProcessor } from './modules/reports/jobs/products-pdf.js';

// §15.2 — jobs de cada fila, por nome.
const processors: Record<QueueName, Record<string, Processor>> = {
  ai: {
    [JOB_NAMES.chatReply]: chatReplyProcessor,
    [JOB_NAMES.aiCatalogSummary]: catalogSummaryProcessor,
  },
  email: { [JOB_NAMES.emailSend]: sendEmailProcessor },
  reports: { [JOB_NAMES.reportProductsPdf]: productsPdfProcessor },
  imports: { [JOB_NAMES.importProductsCsv]: importProductsCsvProcessor },
  maintenance: {
    [JOB_NAMES.tokensCleanup]: tokensCleanupProcessor,
    [JOB_NAMES.mediaOrphansCleanup]: mediaOrphansCleanupProcessor,
    [JOB_NAMES.tasksPrune]: tasksPruneProcessor,
    [JOB_NAMES.chatStuckRecovery]: chatStuckRecoveryProcessor,
  },
};

const dispatch =
  (queue: QueueName, jobs: Record<string, Processor>): Processor =>
  async (job, token, signal) => {
    const processor = jobs[job.name];
    if (!processor) throw new UnrecoverableError(`Job desconhecido na fila ${queue}: ${job.name}`);
    return (await processor(job, token, signal)) as unknown;
  };

/** Falha final: tentativas esgotadas ou UnrecoverableError (o BullMQ descarta as restantes). */
const isFinalFailure = (job: Job, err: Error): boolean =>
  err.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? 1);

function createWorker(name: QueueName, jobs: Record<string, Processor>): Worker {
  const worker = new Worker(name, dispatch(name, jobs), {
    // §15.1 — Workers usam enableReadyCheck: false (maxRetriesPerRequest: null vem do redisOptions).
    connection: {
      ...redisOptions('queue'),
      enableReadyCheck: false,
      connectionName: `mini-saas:worker:${name}`,
    },
    concurrency: queueSettings[name].concurrency,
    ...(queueSettings[name].limiter && { limiter: queueSettings[name].limiter }),
  });
  worker.on('failed', (job, err) => {
    if (!job) return;
    const log = { err, queue: name, job: job.name, jobId: job.id, attempt: job.attemptsMade };
    // Falhas intermediárias só geram warn; a final é erro (§15.5).
    if (isFinalFailure(job, err)) logger.error(log, 'job falhou definitivamente');
    else logger.warn(log, 'job falhou; nova tentativa agendada');
  });
  worker.on('error', (err) => logger.error({ err, queue: name }, 'erro no worker'));
  return worker;
}

async function main(): Promise<void> {
  await connectMongo();
  await Promise.all([pingRedis(getRedisQueue()), pingRedis(getRedisCache())]);

  // product.changed da importação CSV → Pub/Sub → telas abertas da empresa.
  bridgeProductEvents();
  const workers = (Object.entries(processors) as [QueueName, Record<string, Processor>][]).map(
    ([name, jobs]) => createWorker(name, jobs),
  );

  handleShutdownSignals(async () => {
    // close() para de buscar jobs e aguarda os ativos terminarem.
    await Promise.all(workers.map((worker) => worker.close()));
    closeTransport();
    await closeQueues();
    await closeRedis();
    await disconnectMongo();
  });

  logger.info({ queues: Object.keys(processors) }, 'worker pronto');
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'falha ao iniciar o worker');
  process.exit(1);
});

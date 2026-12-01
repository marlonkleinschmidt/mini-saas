// Entry do worker (§15.6): um Worker BullMQ por fila. Único processo que executa o agente de IA, fala
// SMTP e roda os jobs de manutenção (e, na Sprint 10, gera PDF e importa CSV). No SIGTERM aguarda os jobs ativos
// (stop_grace_period de 90 s); jobs interrompidos à força ficam "stalled" e são reprocessados (os
// processadores são idempotentes).
import { Worker, type Job, type Processor } from 'bullmq';

import { logger } from './core/logger.js';
import { connectMongo, disconnectMongo } from './core/mongo.js';
import { closeQueues, queueSettings } from './core/queues.js';
import { closeRedis, getRedisCache, getRedisQueue, pingRedis, redisOptions } from './core/redis.js';
import { handleShutdownSignals } from './core/shutdown.js';
import { chatReplyProcessor } from './modules/chat/jobs/chat-reply.js';
import { sendEmailProcessor } from './modules/emails/jobs/send-email.js';
import { closeTransport } from './modules/emails/transport.js';
import { maintenanceProcessor } from './modules/maintenance/jobs/index.js';

import type { QueueName } from '@mini-saas/shared';

const processors: Record<QueueName, Processor> = {
  ai: chatReplyProcessor,
  email: sendEmailProcessor,
  maintenance: maintenanceProcessor,
};

/** Falha final: tentativas esgotadas ou UnrecoverableError (o BullMQ descarta as restantes). */
const isFinalFailure = (job: Job, err: Error): boolean =>
  err.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? 1);

function createWorker(name: QueueName, processor: Processor): Worker {
  const worker = new Worker(name, processor, {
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

  const workers = (Object.entries(processors) as [QueueName, Processor][]).map(
    ([name, processor]) => createWorker(name, processor),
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

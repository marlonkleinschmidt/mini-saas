// §15.1 / §15.2 — filas BullMQ no redis_queue. A api e o worker só enfileiram por aqui; os Workers
// (consumidores) existem apenas no worker.ts. Instâncias criadas sob demanda e fechadas no shutdown.
import { Queue, type JobsOptions, type RateLimiterOptions } from 'bullmq';

import { config } from './config.js';
import { logger } from './logger.js';
import { redisOptions } from './redis.js';

import type { QueueName } from '@mini-saas/shared';

export const defaultJobOptions: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 10_000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
};

interface QueueSettings {
  concurrency: number;
  jobOptions: JobsOptions;
  /** Limite de jobs por janela, aplicado pelos Workers da fila. */
  limiter?: RateLimiterOptions;
}

// Tentativas, backoff e concorrência por fila (§15.2).
export const queueSettings: Record<QueueName, QueueSettings> = {
  // `chat.reply` e `ai.catalog-summary`; o limiter protege a cota da OpenAI.
  ai: {
    concurrency: config.WORKER_CONCURRENCY_AI,
    jobOptions: { attempts: 2, backoff: { type: 'exponential', delay: 5_000 } },
    limiter: { max: 50, duration: 60_000 },
  },
  email: {
    concurrency: 5,
    jobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 30_000 } },
  },
  // `report.products-pdf` (CPU-bound) e `import.products-csv` (stream + lotes de 500).
  reports: {
    concurrency: 2,
    jobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 10_000 } },
  },
  imports: {
    concurrency: 2,
    jobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 10_000 } },
  },
  // Jobs agendados de plataforma (§15.4), um por vez.
  maintenance: {
    concurrency: 1,
    jobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 60_000 } },
  },
};

const queues = new Map<QueueName, Queue>();

export function getQueue(name: QueueName): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: { ...redisOptions('queue'), connectionName: `mini-saas:queue:${name}` },
      defaultJobOptions: { ...defaultJobOptions, ...queueSettings[name].jobOptions },
    });
    // Sem listener, um 'error' (ex.: redis_queue fora do ar) derrubaria o processo.
    queue.on('error', (err) => logger.warn({ err, queue: name }, 'erro na fila'));
    queues.set(name, queue);
  }
  return queue;
}

export async function closeQueues(): Promise<void> {
  const open = [...queues.values()];
  queues.clear();
  await Promise.all(open.map((queue) => queue.close()));
}

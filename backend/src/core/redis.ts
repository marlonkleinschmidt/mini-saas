// Dois Redis distintos (§6.1, §15.1): redis_queue (BullMQ, noeviction) e redis_cache (cache,
// rate limit, Pub/Sub, adapter do Socket.IO). Clientes criados sob demanda: o scheduler não monta
// o secret do redis_cache e nunca deve tentar conectar nele.
import { Redis, type RedisOptions } from 'ioredis';

import { config, requireConfig } from './config.js';
import { logger } from './logger.js';

export type RedisTarget = 'queue' | 'cache';

export function redisOptions(target: RedisTarget): RedisOptions {
  if (target === 'queue') {
    return {
      host: config.REDIS_QUEUE_HOST,
      port: config.REDIS_QUEUE_PORT,
      password: config.REDIS_QUEUE_PASSWORD,
      // Obrigatório para o BullMQ: comandos bloqueantes não podem falhar por número de tentativas.
      maxRetriesPerRequest: null,
    };
  }
  return {
    host: config.REDIS_CACHE_HOST,
    port: config.REDIS_CACHE_PORT,
    password: requireConfig('REDIS_CACHE_PASSWORD'),
  };
}

export const isRedisCacheConfigured = (): boolean => config.REDIS_CACHE_PASSWORD !== undefined;

const clients: Redis[] = [];

function createClient(target: RedisTarget, name: string): Redis {
  const client = new Redis({ ...redisOptions(target), connectionName: `mini-saas:${name}` });
  // Sem listener, o ioredis imprime "Unhandled error event" a cada tentativa de reconexão.
  client.on('error', (err: Error) => logger.warn({ err, redis: name }, 'erro no redis'));
  clients.push(client);
  return client;
}

let queueClient: Redis | undefined;
let cacheClient: Redis | undefined;

export const getRedisQueue = (): Redis => (queueClient ??= createClient('queue', 'queue'));
export const getRedisCache = (): Redis => (cacheClient ??= createClient('cache', 'cache'));

/**
 * Conexão dedicada no redis_cache (ex.: SUBSCRIBE do bridge e clientes do adapter do Socket.IO: um
 * cliente em modo subscriber não executa outros comandos). Fechada junto no `closeRedis()`.
 */
export const createRedisCacheConnection = (name: string): Redis =>
  createClient('cache', `cache-${name}`);

export async function closeRedis(): Promise<void> {
  await Promise.all(
    clients.splice(0).map(async (client) => {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    }),
  );
  queueClient = undefined;
  cacheClient = undefined;
}

/** PING com timeout — usado pelo /api/health/ready e pelos scripts de espera/healthcheck. */
export async function pingRedis(client: Redis, timeoutMs = 2_000): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout no PING do redis')), timeoutMs);
  });
  try {
    await Promise.race([client.ping(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// §24.4 — aguarda MongoDB (autenticando com o usuário da aplicação) e Redis antes de subir o
// serviço. Tenta a cada 3 s até WAIT_FOR_DEPS_TIMEOUT_SECONDS; esgotado, sai com código 1 e a
// restart_policy (com delay) reinicia o container sem crash-loop agressivo (RNF-08).
import { setTimeout as sleep } from 'node:timers/promises';

import { Redis } from 'ioredis';
import mongoose from 'mongoose';

import { config } from '../core/config.js';
import { logger } from '../core/logger.js';
import { mongoUri } from '../core/mongo.js';
import { isRedisCacheConfigured, redisOptions, type RedisTarget } from '../core/redis.js';

const RETRY_INTERVAL_MS = 3_000;

async function checkMongo(): Promise<void> {
  const connection = mongoose.createConnection(mongoUri(), { serverSelectionTimeoutMS: 3_000 });
  try {
    await connection.asPromise();
    await connection.db?.admin().ping();
  } finally {
    await connection.close().catch(() => undefined);
  }
}

async function checkRedis(target: RedisTarget): Promise<void> {
  const client = new Redis({
    ...redisOptions(target),
    lazyConnect: true,
    connectTimeout: 3_000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  });
  client.on('error', () => undefined); // o erro já chega pela promise
  try {
    await client.connect();
    await client.ping();
  } finally {
    client.disconnect();
  }
}

const dependencies = new Map<string, () => Promise<void>>([
  ['mongo', checkMongo],
  ['redis_queue', () => checkRedis('queue')],
]);
// O scheduler não monta o secret do redis_cache: só espera por ele quem o usa.
if (isRedisCacheConfigured()) dependencies.set('redis_cache', () => checkRedis('cache'));

async function main(): Promise<void> {
  const deadline = Date.now() + config.WAIT_FOR_DEPS_TIMEOUT_SECONDS * 1_000;
  const pending = dependencies;

  while (pending.size > 0) {
    for (const [name, check] of pending) {
      try {
        await check();
        pending.delete(name);
        logger.info({ dependency: name }, 'dependência disponível');
      } catch (err) {
        logger.debug({ dependency: name, err }, 'dependência indisponível');
      }
    }
    if (pending.size === 0) break;
    if (Date.now() >= deadline) {
      logger.error({ pending: [...pending.keys()] }, 'tempo esgotado aguardando dependências');
      process.exit(1);
    }
    logger.info({ pending: [...pending.keys()] }, 'aguardando dependências');
    await sleep(RETRY_INTERVAL_MS);
  }
  process.exit(0);
}

void main();

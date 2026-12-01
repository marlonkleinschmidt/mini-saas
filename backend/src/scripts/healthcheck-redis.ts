// §24.4 — healthcheck do worker e do scheduler: PING no redis_queue com timeout de 3 s; exit 0/1.
// Roda a cada 30 s: sem logs, só o código de saída.
import { Redis } from 'ioredis';

import { redisOptions } from '../core/redis.js';

const client = new Redis({
  ...redisOptions('queue'),
  lazyConnect: true,
  connectTimeout: 3_000,
  commandTimeout: 3_000,
  maxRetriesPerRequest: 0,
  enableOfflineQueue: false,
  retryStrategy: () => null,
});
client.on('error', () => undefined);

try {
  await client.connect();
  await client.ping();
  client.disconnect();
  process.exit(0);
} catch {
  client.disconnect();
  process.exit(1);
}

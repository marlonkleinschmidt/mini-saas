// Entry da api (HTTP; Socket.IO entra na Sprint 7). Nunca executa trabalho pesado (§6.4).
import { createServer } from 'node:http';

import { createApp } from './core/app.js';
import { config } from './core/config.js';
import { logger } from './core/logger.js';
import { connectMongo, disconnectMongo } from './core/mongo.js';
import { closeQueues } from './core/queues.js';
import { closeRedis } from './core/redis.js';
import { closeHttpServer, handleShutdownSignals } from './core/shutdown.js';

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'promise rejeitada sem tratamento');
});

async function main(): Promise<void> {
  await connectMongo();

  const server = createServer(createApp());

  handleShutdownSignals(async () => {
    await closeHttpServer(server);
    await closeQueues();
    await closeRedis();
    await disconnectMongo();
  });

  await new Promise<void>((resolve) => server.listen(config.PORT, resolve));
  logger.info({ port: config.PORT }, 'api ouvindo');
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'falha ao iniciar a api');
  process.exit(1);
});

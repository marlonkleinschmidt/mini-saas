// Entry da api (HTTP + Socket.IO). Nunca executa trabalho pesado (§6.4).
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

import { createApp } from './core/app.js';
import { config, isProduction } from './core/config.js';
import { logger } from './core/logger.js';
import { connectMongo, disconnectMongo } from './core/mongo.js';
import { closeQueues } from './core/queues.js';
import { closeRedis } from './core/redis.js';
import { closeHttpServer, handleShutdownSignals } from './core/shutdown.js';
import { createSocketServer } from './core/socket.js';
import { bridgeProductEvents } from './modules/products/events.js';

// Produção: o /api/health já responde 503 e a réplica segue atendendo até o Traefik tirá-la do
// balanceamento (healthCheck a cada 10 s + refresh do provider) — sem isso, o rollout derruba
// requisições encaminhadas a um servidor já fechado. Cabe no stop_grace_period (45 s) com o
// timeout de 25 s do closeHttpServer.
const DRAIN_DELAY_MS = 12_000;

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'promise rejeitada sem tratamento');
});

async function main(): Promise<void> {
  await connectMongo();

  const server = createServer(createApp());
  const sockets = await createSocketServer(server);
  // Listeners de eventos de domínio → tempo real (§23.2).
  bridgeProductEvents();

  handleShutdownSignals(async () => {
    if (isProduction) await sleep(DRAIN_DELAY_MS);
    await sockets.close();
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

// §26.3 / §15.6 — graceful shutdown comum a api, worker e scheduler.
import { logger } from './logger.js';

import type { Server } from 'node:http';

let shuttingDown = false;

/** Durante o shutdown o /api/health responde 503 para o Traefik tirar a réplica do balanceamento. */
export const isShuttingDown = (): boolean => shuttingDown;

/** Registra SIGTERM/SIGINT: executa `shutdown` uma única vez e encerra o processo. */
export function handleShutdownSignals(shutdown: () => Promise<void>): void {
  const run = async (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'encerrando');
    try {
      await shutdown();
      logger.info('encerrado');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'falha no encerramento');
      process.exit(1);
    }
  };
  process.once('SIGTERM', (signal) => void run(signal));
  process.once('SIGINT', (signal) => void run(signal));
}

/** Para de aceitar conexões e aguarda as requisições em andamento (depois força o fechamento). */
export async function closeHttpServer(server: Server, timeoutMs = 25_000): Promise<void> {
  const timer = setTimeout(() => {
    logger.warn('requisições em andamento excederam o prazo; fechando conexões');
    server.closeAllConnections();
  }, timeoutMs);
  timer.unref();
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  } finally {
    clearTimeout(timer);
  }
}

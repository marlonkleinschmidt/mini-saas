// §24.3 — runner programático do migrate-mongo. Uso: migrate.ts [up|down|status] (padrão: up).
// Com várias réplicas da api subindo juntas, só uma obtém o lock; as demais aguardam 5 s e tentam
// de novo até lockTtl + margem — quando o lock é liberado, `up` não tem mais nada a aplicar.
import { setTimeout as sleep } from 'node:timers/promises';

import { config as migrateConfig, database, down, status, up } from 'migrate-mongo';

import { config } from '../core/config.js';
import { logger } from '../core/logger.js';
import { mongoUri } from '../core/mongo.js';

const LOCK_RETRY_MS = 5_000;
const LOCK_MARGIN_MS = 60_000;
const COMMANDS = ['up', 'down', 'status'] as const;
type Command = (typeof COMMANDS)[number];

const isLockError = (err: unknown): boolean =>
  err instanceof Error && err.message.includes('lock is in place');

async function main(): Promise<void> {
  const command = (process.argv[2] ?? 'up') as Command;
  if (!COMMANDS.includes(command)) {
    logger.error({ command }, `comando inválido; use: ${COMMANDS.join(' | ')}`);
    process.exit(1);
  }

  // Lê migrate-mongo-config.js (cwd = backend/) e injeta a conexão vinda da config validada.
  const baseConfig = await migrateConfig.read();
  migrateConfig.set({
    ...baseConfig,
    mongodb: { url: mongoUri(), databaseName: config.MONGO_DB, options: {} },
  });
  const lockTtlMs = (baseConfig.lockTtl ?? 300) * 1_000;

  const { db, client } = await database.connect();
  try {
    if (command === 'status') {
      const migrations = await status(db);
      logger.info({ migrations }, 'status das migrations');
      return;
    }

    const deadline = Date.now() + lockTtlMs + LOCK_MARGIN_MS;
    for (;;) {
      try {
        const files = command === 'up' ? await up(db, client) : await down(db, client);
        logger.info({ command, files }, files.length ? 'migrations aplicadas' : 'nada a migrar');
        return;
      } catch (err) {
        if (!isLockError(err) || Date.now() >= deadline) throw err;
        logger.info('outra instância está migrando; aguardando o lock');
        await sleep(LOCK_RETRY_MS);
      }
    }
  } finally {
    await client.close();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    logger.fatal({ err }, 'falha nas migrations');
    process.exit(1);
  });

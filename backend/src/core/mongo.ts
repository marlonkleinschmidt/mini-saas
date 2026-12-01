import mongoose from 'mongoose';

import { config, isProduction } from './config.js';
import { logger } from './logger.js';

// §11.9 — operadores ($gt, $ne...) vindos de objetos do cliente nunca viram filtro.
mongoose.set('sanitizeFilter', true);
// D-14 — em produção os índices vêm das migrations + create-indexes, nunca do boot.
mongoose.set('autoIndex', !isProduction);

/** URI do usuário da aplicação (readWrite em MONGO_DB), montada só a partir da config (§26.6). */
export function mongoUri(): string {
  const user = encodeURIComponent(config.MONGO_APP_USER);
  const password = encodeURIComponent(config.MONGO_APP_PASSWORD);
  const db = encodeURIComponent(config.MONGO_DB);
  const params = new URLSearchParams({
    replicaSet: config.MONGO_REPLICA_SET,
    authSource: config.MONGO_DB,
  });
  return `mongodb://${user}:${password}@${config.MONGO_HOST}:${config.MONGO_PORT}/${db}?${params.toString()}`;
}

export async function connectMongo(): Promise<void> {
  mongoose.connection.on('disconnected', () => logger.warn('mongo desconectado'));
  mongoose.connection.on('reconnected', () => logger.info('mongo reconectado'));
  await mongoose.connect(mongoUri(), { serverSelectionTimeoutMS: 10_000 });
  logger.info({ db: config.MONGO_DB }, 'mongo conectado');
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.disconnected) return;
  // Desconexão intencional: sem o aviso de queda.
  mongoose.connection.removeAllListeners('disconnected');
  await mongoose.disconnect();
  logger.info('mongo desconectado (shutdown)');
}

export async function pingMongo(): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('mongo sem conexão');
  await db.admin().ping();
}

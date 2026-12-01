// §24.3 / D-14 — garante os índices declarados nos schemas que ainda não estejam em migration.
// Usa createIndexes() (nunca syncIndexes(), que remove índices). Os módulos de model precisam ser
// importados aqui para ficarem registrados no Mongoose.
import mongoose from 'mongoose';

import { logger } from '../core/logger.js';
import { connectMongo, disconnectMongo } from '../core/mongo.js';
// Models registrados (import pelo efeito colateral de `model()`).
import '../modules/auth/password-reset-token.model.js';
import '../modules/auth/refresh-token.model.js';
import '../modules/chat/conversation.model.js';
import '../modules/chat/message.model.js';
import '../modules/invitations/model.js';
import '../modules/media/model.js';
import '../modules/notifications/model.js';
import '../modules/products/model.js';
import '../modules/tasks/model.js';
import '../modules/tenants/model.js';
import '../modules/users/model.js';

async function main(): Promise<void> {
  await connectMongo();
  try {
    const names = mongoose.modelNames();
    await Promise.all(names.map((name) => mongoose.model(name).createIndexes()));
    logger.info({ models: names }, 'índices garantidos');
  } finally {
    await disconnectMongo();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    logger.fatal({ err }, 'falha ao criar índices');
    process.exit(1);
  });

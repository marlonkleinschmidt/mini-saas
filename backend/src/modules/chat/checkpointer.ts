// §10.6 / §12.12 — memória das conversas: checkpoints do LangGraph (MongoDBSaver) no mesmo MongoClient
// do Mongoose. As coleções `checkpoints`/`checkpoint_writes` não passam pelo plugin de tenant: o
// isolamento vem do `thread_id`, sempre montado com o tenant do contexto ALS (nunca de entrada do
// cliente) e nunca exposto por rotas HTTP. Índices na migration 0006 (o `setup()` não é chamado).
import { MongoDBSaver } from '@langchain/langgraph-checkpoint-mongodb';
import mongoose from 'mongoose';

import { getContext } from '../../base/context/tenant-context.js';
import { TenantContextError } from '../../base/errors/index.js';
import { config } from '../../core/config.js';

let saver: MongoDBSaver | null = null;

export function getCheckpointer(): MongoDBSaver {
  // O pacote tipa o MongoClient da sua cópia do driver (6.x, como a do Mongoose); a API é a mesma.
  saver ??= new MongoDBSaver({
    client: mongoose.connection.getClient() as unknown as ConstructorParameters<
      typeof MongoDBSaver
    >[0]['client'],
    dbName: config.MONGO_DB,
  });
  return saver;
}

/** `thread_id = ${tenantId}:${conversationId}` com o tenant do contexto (§10.6). */
export function threadIdFor(conversationId: string): string {
  const tenantId = getContext()?.tenantId;
  if (!tenantId) throw new TenantContextError('thread do chat sem tenant no contexto');
  return `${tenantId}:${conversationId}`;
}

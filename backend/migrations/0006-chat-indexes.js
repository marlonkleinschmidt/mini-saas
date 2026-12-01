// Sprint 8 — índices de conversations e chat_messages (§12.8, §12.9) e das coleções do checkpointer
// do LangGraph (§12.12). Os de chat têm as mesmas chaves e opções declaradas nos schemas (sem
// `name`), para o createIndexes() dos models reconhecê-los (D-14). Os do MongoDBSaver repetem os
// nomes do `setup()` do pacote, que a aplicação não chama (o usuário da app não cria índices no boot).
const INDEXES = {
  conversations: [{ key: { tenantId: 1, userId: 1, lastMessageAt: -1 } }],
  chat_messages: [
    { key: { tenantId: 1, conversationId: 1, createdAt: 1 } },
    { key: { tenantId: 1, userId: 1, createdAt: -1 } },
    { key: { tenantId: 1, status: 1, updatedAt: 1 } },
  ],
  checkpoints: [
    {
      key: { thread_id: 1, checkpoint_ns: 1, checkpoint_id: -1 },
      name: 'thread_ns_checkpoint_idx',
    },
  ],
  checkpoint_writes: [
    {
      key: { thread_id: 1, checkpoint_ns: 1, checkpoint_id: 1, task_id: 1, idx: 1 },
      name: 'thread_ns_checkpoint_task_idx',
    },
  ],
};

// 26 = NamespaceNotFound, 27 = IndexNotFound: o down é idempotente.
const IGNORED_DROP_ERRORS = new Set([26, 27]);

export const up = async (db) => {
  for (const [collection, indexes] of Object.entries(INDEXES)) {
    await db.collection(collection).createIndexes(indexes);
  }
};

export const down = async (db) => {
  for (const [collection, indexes] of Object.entries(INDEXES)) {
    for (const { key } of indexes) {
      try {
        await db.collection(collection).dropIndex(key);
      } catch (err) {
        if (!IGNORED_DROP_ERRORS.has(err.code)) throw err;
      }
    }
  }
};

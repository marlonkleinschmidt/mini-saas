// Sprint 7 — índices de notifications e background_tasks (§12.10, §12.11). Mesmas chaves e opções
// declaradas nos schemas (sem `name`), para o createIndexes() dos models reconhecê-los (D-14).
const INDEXES = {
  notifications: [
    { key: { tenantId: 1, userId: 1, readAt: 1, createdAt: -1 } },
    { key: { tenantId: 1, userId: 1, createdAt: -1 } },
    // 180 dias.
    { key: { createdAt: 1 }, expireAfterSeconds: 15552000 },
  ],
  background_tasks: [
    { key: { tenantId: 1, idempotencyKey: 1 }, unique: true },
    { key: { tenantId: 1, userId: 1, createdAt: -1 } },
    { key: { tenantId: 1, status: 1, updatedAt: 1 } },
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

// Sprint 3 — índices de invitations (§12.5). Mesmas chaves e opções declaradas no schema (sem
// `name`), para o createIndexes() do model reconhecer os índices existentes (D-14).
const INDEXES = {
  invitations: [
    { key: { tenantId: 1, status: 1, createdAt: -1 } },
    {
      key: { tenantId: 1, email: 1 },
      unique: true,
      partialFilterExpression: { status: 'pending' },
    },
    { key: { tokenHash: 1 }, unique: true },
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

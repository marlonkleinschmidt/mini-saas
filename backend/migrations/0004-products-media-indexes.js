// Sprint 4 — índices de products e media_files (§12.6, §12.7). Mesmas chaves e opções declaradas
// nos schemas (sem `name`), para o createIndexes() dos models reconhecer os índices existentes (D-14).
const INDEXES = {
  products: [
    // Índices de ordenação terminam em `_id` (desempate do buildSort): ordenação sem estágio SORT.
    { key: { tenantId: 1, createdAt: -1, _id: -1 } },
    { key: { tenantId: 1, status: 1, categoryNormalized: 1, priceCents: 1 } },
    { key: { tenantId: 1, priceCents: 1, _id: 1 } },
    { key: { tenantId: 1, name: 1, _id: 1 }, collation: { locale: 'pt', strength: 2 } },
    {
      key: { tenantId: 1, sku: 1 },
      unique: true,
      partialFilterExpression: { sku: { $type: 'string' } },
    },
    {
      key: { tenantId: 1, name: 'text', description: 'text', category: 'text' },
      default_language: 'portuguese',
      weights: { name: 10, category: 5, description: 1 },
    },
  ],
  media_files: [
    { key: { tenantId: 1, ownerId: 1, createdAt: -1 } },
    { key: { tenantId: 1, kind: 1, createdAt: -1 } },
    { key: { tenantId: 1, status: 1, updatedAt: 1 } },
    { key: { tenantId: 1, 'refs.id': 1 } },
  ],
};

// 26 = NamespaceNotFound, 27 = IndexNotFound: o down é idempotente.
const IGNORED_DROP_ERRORS = new Set([26, 27]);

// Índice de texto é removido pelo nome (a chave em `dropIndex` não identifica índices de texto).
const indexName = (key) =>
  Object.entries(key)
    .map(([field, type]) => `${field}_${type}`)
    .join('_');

export const up = async (db) => {
  for (const [collection, indexes] of Object.entries(INDEXES)) {
    await db.collection(collection).createIndexes(indexes);
  }
};

export const down = async (db) => {
  for (const [collection, indexes] of Object.entries(INDEXES)) {
    for (const { key } of indexes) {
      try {
        await db.collection(collection).dropIndex(indexName(key));
      } catch (err) {
        if (!IGNORED_DROP_ERRORS.has(err.code)) throw err;
      }
    }
  }
};

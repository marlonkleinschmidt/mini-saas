// Sprint 2 — índices de tenants, users, refresh_tokens e password_reset_tokens (§12.1–§12.4).
// Mesmas chaves e opções declaradas nos schemas (sem `name`), para o createIndexes() dos models
// reconhecer os índices existentes (D-14).
const INDEXES = {
  tenants: [{ key: { slug: 1 }, unique: true }, { key: { status: 1, createdAt: -1 } }],
  users: [
    { key: { email: 1 }, unique: true },
    { key: { tenantId: 1, role: 1, status: 1 } },
    { key: { tenantId: 1, createdAt: -1 } },
    { key: { tenantId: 1, name: 1 } },
  ],
  refresh_tokens: [
    { key: { tokenHash: 1 }, unique: true },
    { key: { userId: 1, revokedAt: 1 } },
    { key: { familyId: 1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  password_reset_tokens: [
    { key: { tokenHash: 1 }, unique: true },
    { key: { userId: 1, createdAt: -1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 86400 },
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

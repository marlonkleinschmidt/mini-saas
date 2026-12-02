// Sprint 13 — revisão de desempenho (D-27). Mesmas chaves e opções declaradas nos schemas (sem
// `name`), para o createIndexes() dos models reconhecê-los (D-14).
// 1. Índices de listagem terminam no `_id` de desempate do `buildSort`/paginação (D-21), senão o
//    Mongo usa o índice mas ordena em memória.
// 2. Jobs de manutenção consultam todos os tenants: índices sem o prefixo `tenantId` (antes
//    faziam COLLSCAN — o `chat.stuck-recovery` varria chat_messages a cada 5 min).
const REPLACED = {
  users: [
    { from: { tenantId: 1, createdAt: -1 }, to: { tenantId: 1, createdAt: -1, _id: -1 } },
    { from: { tenantId: 1, name: 1 }, to: { tenantId: 1, name: 1, _id: 1 } },
  ],
  tenants: [{ from: { status: 1, createdAt: -1 }, to: { status: 1, createdAt: -1, _id: -1 } }],
  invitations: [
    {
      from: { tenantId: 1, status: 1, createdAt: -1 },
      to: { tenantId: 1, status: 1, createdAt: -1, _id: -1 },
    },
  ],
  notifications: [
    {
      from: { tenantId: 1, userId: 1, readAt: 1, createdAt: -1 },
      to: { tenantId: 1, userId: 1, readAt: 1, createdAt: -1, _id: -1 },
    },
    {
      from: { tenantId: 1, userId: 1, createdAt: -1 },
      to: { tenantId: 1, userId: 1, createdAt: -1, _id: -1 },
    },
  ],
  background_tasks: [
    {
      from: { tenantId: 1, userId: 1, createdAt: -1 },
      to: { tenantId: 1, userId: 1, createdAt: -1, _id: -1 },
    },
    // tasks.prune
    { from: { tenantId: 1, status: 1, updatedAt: 1 }, to: { status: 1, finishedAt: 1 } },
  ],
  conversations: [
    {
      from: { tenantId: 1, userId: 1, lastMessageAt: -1 },
      to: { tenantId: 1, userId: 1, lastMessageAt: -1, _id: -1 },
    },
  ],
  // chat.stuck-recovery
  chat_messages: [
    { from: { tenantId: 1, status: 1, updatedAt: 1 }, to: { status: 1, updatedAt: 1 } },
  ],
  // media.orphans-cleanup
  media_files: [
    { from: { tenantId: 1, status: 1, updatedAt: 1 }, to: { status: 1, updatedAt: 1 } },
  ],
};

const ADDED = {
  // Ordenação por `updatedAt` da listagem de produtos.
  products: [{ tenantId: 1, updatedAt: -1, _id: -1 }],
  // Listagem da plataforma sem filtro de status.
  tenants: [{ createdAt: -1, _id: -1 }],
  // tokens.cleanup
  invitations: [{ status: 1, expiresAt: 1 }],
  refresh_tokens: [{ revokedAt: 1 }],
};

// 26 = NamespaceNotFound, 27 = IndexNotFound: drops idempotentes.
const IGNORED_DROP_ERRORS = new Set([26, 27]);

async function dropIndex(db, collection, key) {
  try {
    await db.collection(collection).dropIndex(key);
  } catch (err) {
    if (!IGNORED_DROP_ERRORS.has(err.code)) throw err;
  }
}

// O índice novo é criado antes de remover o antigo: as queries nunca ficam sem índice.
export const up = async (db) => {
  for (const [collection, keys] of Object.entries(ADDED)) {
    await db.collection(collection).createIndexes(keys.map((key) => ({ key })));
  }
  for (const [collection, changes] of Object.entries(REPLACED)) {
    await db.collection(collection).createIndexes(changes.map(({ to }) => ({ key: to })));
    for (const { from } of changes) await dropIndex(db, collection, from);
  }
};

export const down = async (db) => {
  for (const [collection, changes] of Object.entries(REPLACED)) {
    await db.collection(collection).createIndexes(changes.map(({ from }) => ({ key: from })));
    for (const { to } of changes) await dropIndex(db, collection, to);
  }
  for (const [collection, keys] of Object.entries(ADDED)) {
    for (const key of keys) await dropIndex(db, collection, key);
  }
};

// Migration inicial vazia: valida o pipeline (lock, changelog, up/down) antes dos índices reais.
// Assinatura das próximas: async (db, client) => { ... } com `up` e `down`.
export const up = async () => {};

export const down = async () => {};

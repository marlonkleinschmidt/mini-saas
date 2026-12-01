// §23.2 — transações (`startSession` + `withTransaction`). O replica set rs0 é obrigatório.
import mongoose, { type ClientSession } from 'mongoose';

/** Executa `work` em transação (repetida pelo driver em erros transitórios) e devolve o resultado. */
export async function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}

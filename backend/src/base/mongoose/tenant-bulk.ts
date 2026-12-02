// §10.3 / §20.2 — `bulkWrite` em coleção de tenant. O plugin bloqueia `bulkWrite` fora do modo
// plataforma (ele não consegue filtrar cada operação), então este helper injeta e confere o
// `tenantId` do contexto em todas as operações — filtro, `$setOnInsert` e documento inserido — e
// só então executa a escrita em modo plataforma.
import { Types, type Model, type mongo } from 'mongoose';

import { getContext, runAsPlatform } from '../context/tenant-context.js';
import { TenantContextError } from '../errors/index.js';

type Fields = Record<string, unknown>;

export type TenantBulkOperation =
  | { insertOne: { document: Fields } }
  | {
      updateOne: {
        filter: Fields;
        update: { $set: Fields; $setOnInsert?: Fields };
        upsert?: boolean;
      };
    };

/** Resultado de um lote: contagens e erros por operação (índice no array de operações). */
export interface TenantBulkResult {
  inserted: number;
  upserted: number;
  matched: number;
  writeErrors: { index: number; code: number | undefined }[];
}

function contextTenantId(): Types.ObjectId {
  const ctx = getContext();
  if (!ctx?.tenantId || ctx.isPlatform) {
    throw new TenantContextError('tenantBulkUpsert exige contexto de tenant');
  }
  return new Types.ObjectId(ctx.tenantId);
}

function withTenant(fields: Fields, tenantId: Types.ObjectId): Fields {
  const current = fields.tenantId;
  if (current !== undefined && current !== null && !tenantId.equals(current as Types.ObjectId)) {
    throw new TenantContextError('tenantId divergente do contexto');
  }
  return { ...fields, tenantId };
}

function scopeOperation(op: TenantBulkOperation, tenantId: Types.ObjectId): TenantBulkOperation {
  if ('insertOne' in op) {
    return { insertOne: { document: withTenant(op.insertOne.document, tenantId) } };
  }
  const { filter, update, upsert } = op.updateOne;
  if ('tenantId' in update.$set) throw new TenantContextError('tenantId é imutável');
  return {
    updateOne: {
      filter: withTenant(filter, tenantId),
      update: { $set: update.$set, $setOnInsert: withTenant(update.$setOnInsert ?? {}, tenantId) },
      ...(upsert !== undefined && { upsert }),
    },
  };
}

interface BulkWriteFailure {
  writeErrors?: { index: number; code?: number }[] | { index: number; code?: number };
  result?: mongo.BulkWriteResult;
}

/** `ordered: false`: uma operação com erro (ex.: SKU duplicado em corrida) não impede as demais. */
export async function tenantBulkUpsert<T>(
  model: Model<T>,
  operations: readonly TenantBulkOperation[],
): Promise<TenantBulkResult> {
  if (operations.length === 0) return { inserted: 0, upserted: 0, matched: 0, writeErrors: [] };
  const tenantId = contextTenantId();
  const scoped = operations.map((op) => scopeOperation(op, tenantId));
  const toResult = (result: mongo.BulkWriteResult, writeErrors: TenantBulkResult['writeErrors']) => ({
    inserted: result.insertedCount,
    upserted: result.upsertedCount,
    matched: result.matchedCount,
    writeErrors,
  });
  try {
    // Modo plataforma só para passar pelo bloqueio do plugin: cada operação já leva o tenantId do
    // contexto (conferido acima) no filtro e no documento inserido.
    const result = await runAsPlatform(() =>
      model.bulkWrite(scoped as Parameters<Model<T>['bulkWrite']>[0], { ordered: false }),
    );
    return toResult(result, []);
  } catch (err) {
    const failure = err as BulkWriteFailure;
    if (!failure.result || !failure.writeErrors) throw err;
    const writeErrors = [failure.writeErrors]
      .flat()
      .map(({ index, code }) => ({ index, code }));
    return toResult(failure.result, writeErrors);
  }
}

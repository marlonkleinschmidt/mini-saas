// §14.2 — listagens sempre paginadas, filtradas e ordenadas no banco.
import { ValidationError } from '../errors/index.js';

import type { ListQuery, Paginated } from '@mini-saas/shared';
import type { mongo, FilterQuery, HydratedDocument, Model, SortOrder } from 'mongoose';

export { listQuerySchema, type ListQuery, type Paginated } from '@mini-saas/shared';

/**
 * Converte `sort` ("campo" ou "-campo") em ordenação do Mongo, aceitando só campos da allowlist do
 * recurso. `_id` entra como desempate para a paginação ser estável.
 */
export function buildSort(
  sort: string | undefined,
  allowed: readonly string[],
  defaultSort: string,
): Record<string, SortOrder> {
  const value = sort ?? defaultSort;
  const descending = value.startsWith('-');
  const field = descending ? value.slice(1) : value;
  if (!allowed.includes(field)) {
    throw new ValidationError([{ field: 'query.sort', message: 'Ordenação não permitida.' }]);
  }
  const direction: SortOrder = descending ? -1 : 1;
  return field === '_id' ? { _id: direction } : { [field]: direction, _id: direction };
}

export interface PaginateOptions {
  page: ListQuery['page'];
  pageSize: ListQuery['pageSize'];
  /** `{ score: { $meta: 'textScore' } }` ordena por relevância em buscas `$text`. */
  sort: Record<string, SortOrder | { $meta: 'textScore' }>;
  /** Mesma collation do índice que atende a ordenação (ex.: nome em pt-BR). */
  collation?: mongo.CollationOptions;
}

/** `find().sort().skip().limit()` + `countDocuments()` em paralelo, no banco (plugin de tenant ativo). */
export async function paginate<TDoc>(
  model: Model<TDoc>,
  filter: FilterQuery<TDoc>,
  { page, pageSize, sort, collation }: PaginateOptions,
): Promise<Paginated<HydratedDocument<TDoc>>> {
  const find = model
    .find(filter)
    .sort(sort)
    .skip((page - 1) * pageSize)
    .limit(pageSize);
  const count = model.countDocuments(filter);
  if (collation) {
    find.collation(collation);
    count.collation(collation);
  }
  const [data, total] = await Promise.all([find, count]);
  return {
    data,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

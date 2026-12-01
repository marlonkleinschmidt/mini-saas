// §23.2 — CRUD genérico dos services de domínio. Todas as operações passam pelo plugin de tenant;
// id inexistente ou de outro tenant → NotFoundError (404). Regras de negócio ficam nas subclasses.

import { NotFoundError } from '../errors/index.js';
import { buildSort, paginate, type ListQuery } from '../pagination/index.js';

import type { FilterQuery, Model, UpdateQuery } from 'mongoose';

export abstract class BaseService<TDoc, TCreate, TUpdate> {
  /** Campos aceitos em `sort` (§14.2); fora da allowlist → 400. */
  protected readonly sortFields: readonly string[] = ['createdAt', 'updatedAt'];
  protected readonly defaultSort: string = '-createdAt';

  constructor(
    protected readonly model: Model<TDoc>,
    /** Nome do recurso nas mensagens de erro, ex.: "Produto" → "Produto não encontrado." */
    protected readonly label: string,
  ) {}

  async list(query: ListQuery, filter: FilterQuery<TDoc> = {}) {
    return paginate(this.model, filter, {
      page: query.page,
      pageSize: query.pageSize,
      sort: buildSort(query.sort, this.sortFields, this.defaultSort),
    });
  }

  async getById(id: string) {
    const doc = await this.model.findOne({ _id: id });
    if (!doc) throw new NotFoundError(this.label);
    return doc;
  }

  async create(input: TCreate) {
    return this.model.create(input);
  }

  async update(id: string, input: TUpdate) {
    const doc = await this.model.findOneAndUpdate({ _id: id }, input as UpdateQuery<TDoc>, {
      new: true,
      runValidators: true,
    });
    if (!doc) throw new NotFoundError(this.label);
    return doc;
  }

  async remove(id: string) {
    const doc = await this.model.findOneAndDelete({ _id: id });
    if (!doc) throw new NotFoundError(this.label);
    return doc;
  }
}

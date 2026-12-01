// §14.8 — catálogo do tenant. Toda query passa pelo plugin de tenant (produto de outra empresa →
// 404); filtros, busca, ordenação e paginação sempre no banco (RNF-05). Escritas com imagem enviada
// atualizam o vínculo em media_files na mesma transação (§18.4) e emitem `product.changed`.
import { PRODUCT_SORT_FIELDS } from '@mini-saas/shared';
import mongoose, { type FilterQuery, type Types } from 'mongoose';

import { ConflictError, NotFoundError } from '../../base/errors/index.js';
import { inTransaction } from '../../base/mongoose/transaction.js';
import { buildSort, paginate, type PaginateOptions } from '../../base/pagination/index.js';
import { escapeRegex } from '../../base/utils/regex.js';
import { mediaService } from '../media/service.js';
import { UserModel } from '../users/model.js';

import { productEvents, type ProductChangeAction } from './events.js';
import {
  NAME_COLLATION,
  normalizeCategory,
  ProductModel,
  type Product,
  type ProductDocument,
} from './model.js';

import type { AuthContext } from '../../core/middlewares/authenticate.js';
import type {
  Paginated,
  ProductCategoryDTO,
  ProductSummaryDTO,
  ProductDTO,
  ProductImageDTO,
  ProductInput,
  ProductListQuery,
  ProductUpdateInput,
} from '@mini-saas/shared';

/** Termos menores não passam pelo índice de texto: viram prefixo do nome (§14.8). */
const MIN_TEXT_SEARCH_LENGTH = 3;

const categoryCollator = new Intl.Collator('pt-BR', { sensitivity: 'base' });

type CreatorNames = ReadonlyMap<string, string>;

const isDuplicateKey = (err: unknown): boolean => (err as { code?: unknown })?.code === 11000;

const skuInUse = () =>
  new ConflictError('Já existe um produto com este SKU.', [
    { field: 'sku', message: 'Já existe um produto com este SKU.' },
  ]);

/** D-07 — upload interno tem precedência sobre a URL externa; o upload sai como URL assinada. */
function productImage(product: ProductDocument): ProductImageDTO | null {
  if (product.imageFileId) {
    return {
      url: mediaService.signContentUrl(product.imageFileId.toString()).url,
      source: 'upload',
    };
  }
  return product.imageUrl ? { url: product.imageUrl, source: 'external' } : null;
}

export function toProductDTO(product: ProductDocument, creators: CreatorNames): ProductDTO {
  const createdById = product.createdBy.toString();
  const creatorName = creators.get(createdById);
  return {
    id: product._id.toString(),
    name: product.name,
    description: product.description,
    priceCents: product.priceCents,
    currency: product.currency,
    category: product.category,
    sku: product.sku,
    stock: product.stock,
    status: product.status,
    image: productImage(product),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    createdBy: creatorName === undefined ? null : { id: createdById, name: creatorName },
  };
}

function listFilter(query: ProductListQuery): {
  filter: FilterQuery<Product>;
  textSearch: boolean;
} {
  const filter: FilterQuery<Product> = {
    ...(query.status && { status: query.status }),
    ...(query.category && { categoryNormalized: normalizeCategory(query.category) }),
  };
  if (query.minPriceCents !== undefined || query.maxPriceCents !== undefined) {
    // Operadores montados no servidor a partir de números validados (sanitizeFilter, §11.9).
    filter.priceCents = mongoose.trusted({
      ...(query.minPriceCents !== undefined && { $gte: query.minPriceCents }),
      ...(query.maxPriceCents !== undefined && { $lte: query.maxPriceCents }),
    });
  }
  if (!query.q) return { filter, textSearch: false };
  if (query.q.length < MIN_TEXT_SEARCH_LENGTH) {
    filter.name = mongoose.trusted({ $regex: `^${escapeRegex(query.q)}`, $options: 'i' });
    return { filter, textSearch: false };
  }
  // Índice de texto composto: o plugin de tenant fornece a igualdade em tenantId que ele exige.
  filter.$text = mongoose.trusted({ $search: query.q });
  return { filter, textSearch: true };
}

function listSort(
  query: ProductListQuery,
  textSearch: boolean,
): Omit<PaginateOptions, 'page' | 'pageSize'> {
  // Com `q` e sem `sort`, ordena por relevância.
  if (textSearch && !query.sort) return { sort: { score: { $meta: 'textScore' }, _id: 1 } };
  const sort = buildSort(query.sort, PRODUCT_SORT_FIELDS, '-createdAt');
  // A ordenação por nome usa o índice com collation pt (o $text não aceita collation).
  return 'name' in sort && !textSearch ? { sort, collation: NAME_COLLATION } : { sort };
}

const emitChanged = (product: ProductDocument, action: ProductChangeAction): void => {
  productEvents.emit('product.changed', {
    tenantId: product.tenantId.toString(),
    productId: product._id.toString(),
    action,
  });
};

/** Busca do agente de IA (§17.2): filtros da listagem + estoque, só produtos ativos. */
export interface CatalogSearch {
  q?: string;
  category?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  /** Exclui produtos com estoque zerado (sem controle de estoque = disponível). */
  inStockOnly?: boolean;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'name';
  limit: number;
}

const CATALOG_SORT: Record<Exclude<CatalogSearch['sort'], undefined>, string | undefined> = {
  relevance: undefined,
  price_asc: 'priceCents',
  price_desc: '-priceCents',
  name: 'name',
};

/** Estatísticas por categoria (preços só dos produtos ativos). */
export interface CategoryStats {
  name: string;
  total: number;
  active: number;
  archived: number;
  activeMinPriceCents: number | null;
  activeMaxPriceCents: number | null;
  activeSumPriceCents: number;
}

const sameId = (a: Types.ObjectId | null, b: Types.ObjectId | null): boolean =>
  a === null || b === null ? a === b : a.equals(b);

export class ProductsService {
  async list(query: ProductListQuery): Promise<Paginated<ProductDTO>> {
    const { filter, textSearch } = listFilter(query);
    const result = await paginate(ProductModel, filter, {
      page: query.page,
      pageSize: query.pageSize,
      ...listSort(query, textSearch),
    });
    return { data: await this.toDTOs(result.data), meta: result.meta };
  }

  async getById(id: string): Promise<ProductDTO> {
    return this.getDTO(await this.findOrFail(id));
  }

  /** RF-13 — categorias distintas com contagem (o plugin prefixa o pipeline com o $match do tenant). */
  async categories(): Promise<ProductCategoryDTO[]> {
    const rows = await ProductModel.aggregate<ProductCategoryDTO>([
      {
        $group: {
          _id: '$categoryNormalized',
          name: { $min: '$category' },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, name: 1, count: 1 } },
    ]);
    return rows.sort((a, b) => categoryCollator.compare(a.name, b.name));
  }

  /** §17.2 — `search_products`: produtos ativos do tenant do contexto (busca/filtros no banco). */
  async searchCatalog(search: CatalogSearch): Promise<{ total: number; items: ProductDocument[] }> {
    const query: ProductListQuery = {
      page: 1,
      pageSize: search.limit,
      status: 'active',
      ...(search.q && { q: search.q }),
      ...(search.category && { category: search.category }),
      ...(search.minPriceCents !== undefined && { minPriceCents: search.minPriceCents }),
      ...(search.maxPriceCents !== undefined && { maxPriceCents: search.maxPriceCents }),
      ...(search.sort && CATALOG_SORT[search.sort] && { sort: CATALOG_SORT[search.sort] }),
    };
    const { filter, textSearch } = listFilter(query);
    if (search.inStockOnly) filter.stock = mongoose.trusted({ $ne: 0 });
    const result = await paginate(ProductModel, filter, {
      page: 1,
      pageSize: search.limit,
      ...listSort(query, textSearch),
    });
    return { total: result.meta.total, items: result.data };
  }

  /** §17.2 — `get_product_details`: só produto ativo; inexistente, arquivado ou de outro tenant → null. */
  findActive(id: string): Promise<ProductDocument | null> {
    return ProductModel.findOne({ _id: id, status: 'active' });
  }

  /** §17.2 — base de `list_categories` e `get_catalog_stats` (o plugin filtra o tenant). */
  async categoryStats(category?: string): Promise<CategoryStats[]> {
    const isActive = { $eq: ['$status', 'active'] };
    const rows = await ProductModel.aggregate<CategoryStats>([
      ...(category ? [{ $match: { categoryNormalized: normalizeCategory(category) } }] : []),
      {
        $group: {
          _id: '$categoryNormalized',
          name: { $min: '$category' },
          total: { $sum: 1 },
          active: { $sum: { $cond: [isActive, 1, 0] } },
          // $min/$max ignoram null: só preços de produtos ativos entram.
          activeMinPriceCents: { $min: { $cond: [isActive, '$priceCents', null] } },
          activeMaxPriceCents: { $max: { $cond: [isActive, '$priceCents', null] } },
          activeSumPriceCents: { $sum: { $cond: [isActive, '$priceCents', 0] } },
        },
      },
      { $addFields: { archived: { $subtract: ['$total', '$active'] } } },
      { $project: { _id: 0 } },
    ]);
    return rows.sort((a, b) => categoryCollator.compare(a.name, b.name));
  }

  /** Cards dos produtos citados pelo agente (§14.10), por id; produtos excluídos não aparecem. */
  async summaries(ids: readonly string[]): Promise<Map<string, ProductSummaryDTO>> {
    if (ids.length === 0) return new Map();
    const products = await ProductModel.find({ _id: mongoose.trusted({ $in: [...new Set(ids)] }) });
    return new Map(
      products.map((product) => [
        product._id.toString(),
        {
          id: product._id.toString(),
          name: product.name,
          priceCents: product.priceCents,
          category: product.category,
          image: productImage(product),
        },
      ]),
    );
  }

  async create(auth: AuthContext, input: ProductInput): Promise<ProductDTO> {
    const product = await this.withSkuConflict(() =>
      inTransaction(async (session) => {
        const [created] = await ProductModel.create(
          [{ ...input, createdBy: auth.userId, updatedBy: auth.userId }],
          { session },
        );
        if (created!.imageFileId) {
          await mediaService.attachToProduct(created!.imageFileId, created!._id, session);
        }
        return created!;
      }),
    );
    emitChanged(product, 'created');
    return this.getDTO(product);
  }

  async update(auth: AuthContext, id: string, input: ProductUpdateInput): Promise<ProductDTO> {
    const product = await this.withSkuConflict(() =>
      inTransaction(async (session) => {
        const current = await ProductModel.findOne({ _id: id }).session(session);
        if (!current) throw new NotFoundError('Produto');
        const previousImage = current.imageFileId;
        // Documento + save(): mantém validadores e o categoryNormalized derivado.
        current.set({ ...input, updatedBy: auth.userId });
        await current.save({ session });
        if (!sameId(previousImage, current.imageFileId)) {
          if (previousImage) {
            await mediaService.detachFromProduct(previousImage, current._id, session);
          }
          if (current.imageFileId) {
            await mediaService.attachToProduct(current.imageFileId, current._id, session);
          }
        }
        return current;
      }),
    );
    emitChanged(product, 'updated');
    return this.getDTO(product);
  }

  /** D-18 — exclusão física; a imagem enviada perde o vínculo e vira órfã (limpa pelo job). */
  async remove(id: string): Promise<void> {
    const product = await inTransaction(async (session) => {
      const deleted = await ProductModel.findOneAndDelete({ _id: id }, { session });
      if (!deleted) throw new NotFoundError('Produto');
      if (deleted.imageFileId) {
        await mediaService.detachFromProduct(deleted.imageFileId, deleted._id, session);
      }
      return deleted;
    });
    emitChanged(product, 'deleted');
  }

  private async findOrFail(id: string): Promise<ProductDocument> {
    const product = await ProductModel.findOne({ _id: id });
    if (!product) throw new NotFoundError('Produto');
    return product;
  }

  private async getDTO(product: ProductDocument): Promise<ProductDTO> {
    const [dto] = await this.toDTOs([product]);
    return dto!;
  }

  /** Nomes dos autores em uma única consulta (usuários do mesmo tenant, via plugin). */
  private async toDTOs(products: ProductDocument[]): Promise<ProductDTO[]> {
    const ids = [...new Set(products.map((product) => product.createdBy.toString()))];
    const users = ids.length
      ? await UserModel.find({ _id: mongoose.trusted({ $in: ids }) })
          .select('name')
          .lean()
      : [];
    const creators = new Map(users.map((user) => [user._id.toString(), user.name]));
    return products.map((product) => toProductDTO(product, creators));
  }

  private async withSkuConflict<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (isDuplicateKey(err)) throw skuInUse();
      throw err;
    }
  }
}

export const productsService = new ProductsService();

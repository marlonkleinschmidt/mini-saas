// §17.2 — tools do agente de catálogo. Só produtos `active` (exceto `get_catalog_stats`, que informa
// os arquivados à parte). Preços chegam ao modelo já formatados (R$ 1.234,56) para a regra 4 do
// prompt; o resto do sistema guarda e trafega centavos (D-08).
import { objectIdSchema, PRODUCT_MAX_PRICE_CENTS, productCategorySchema } from '@mini-saas/shared';
import { z } from 'zod';

import { productsService, type CategoryStats } from '../../products/service.js';

import { catalogTool } from './catalog-tool.js';

import type { ToolActivity } from './activity.js';
import type { ProductDocument } from '../../products/model.js';

const SEARCH_DESCRIPTION_LENGTH = 300;
const DETAILS_DESCRIPTION_LENGTH = 2000;

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** "R$ 1.234,56" (espaço comum no lugar do espaço inseparável do Intl). */
export const formatPrice = (cents: number): string => brl.format(cents / 100).replace(/\s/g, ' ');
const formatOptionalPrice = (cents: number | null): string | null =>
  cents === null ? null : formatPrice(cents);

const truncate = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** Valor em reais informado pelo modelo → centavos dentro do limite de preço. */
const reaisToCents = (reais: number): number =>
  Math.min(PRODUCT_MAX_PRICE_CENTS, Math.max(0, Math.round(reais * 100)));

const priceInReais = z
  .number()
  .min(0)
  .max(PRODUCT_MAX_PRICE_CENTS / 100);

const searchSchema = z.object({
  query: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe('Termos de busca no nome, categoria e descrição (ex.: "cadeira gamer").'),
  category: productCategorySchema
    .optional()
    .describe('Nome exato de uma categoria (use list_categories para conhecer as categorias).'),
  minPrice: priceInReais.optional().describe('Preço mínimo em reais (ex.: 100.5).'),
  maxPrice: priceInReais.optional().describe('Preço máximo em reais.'),
  inStockOnly: z.boolean().optional().describe('true para excluir produtos com estoque zerado.'),
  sort: z
    .enum(['relevance', 'price_asc', 'price_desc', 'name'])
    .optional()
    .describe('Ordenação dos resultados.'),
  limit: z.number().int().min(1).max(10).optional().describe('Quantidade de produtos (1 a 10).'),
});

const detailsSchema = z.object({
  productId: objectIdSchema.describe('Id do produto retornado por search_products.'),
});

const statsSchema = z.object({
  category: productCategorySchema.optional().describe('Restringe a uma categoria.'),
});

function searchItem(product: ProductDocument) {
  return {
    id: product._id.toString(),
    name: product.name,
    price: formatPrice(product.priceCents),
    priceCents: product.priceCents,
    category: product.category,
    stock: product.stock,
    description: truncate(product.description, SEARCH_DESCRIPTION_LENGTH),
  };
}

const averagePrice = (stats: Pick<CategoryStats, 'active' | 'activeSumPriceCents'>) =>
  stats.active > 0 ? formatPrice(Math.round(stats.activeSumPriceCents / stats.active)) : null;

/**
 * §17.2 `get_catalog_stats` (também a base do resumo do catálogo, §17.5): totais e preços dos
 * produtos ativos, no geral e por categoria, com preços já formatados.
 */
export async function catalogStats(category?: string) {
  const rows = await productsService.categoryStats(category);
  const totals = rows.reduce(
    (acc, row) => ({
      total: acc.total + row.total,
      active: acc.active + row.active,
      activeSumPriceCents: acc.activeSumPriceCents + row.activeSumPriceCents,
    }),
    { total: 0, active: 0, activeSumPriceCents: 0 },
  );
  const prices = (pick: (row: CategoryStats) => number | null) =>
    rows.map(pick).filter((value): value is number => value !== null);
  const minPrices = prices((row) => row.activeMinPriceCents);
  const maxPrices = prices((row) => row.activeMaxPriceCents);
  return {
    totalProducts: totals.total,
    activeProducts: totals.active,
    archivedProducts: totals.total - totals.active,
    avgPrice: averagePrice(totals),
    minPrice: minPrices.length ? formatPrice(Math.min(...minPrices)) : null,
    maxPrice: maxPrices.length ? formatPrice(Math.max(...maxPrices)) : null,
    byCategory: rows.map((row) => ({
      name: row.name,
      activeProducts: row.active,
      archivedProducts: row.archived,
      avgPrice: averagePrice(row),
      minPrice: formatOptionalPrice(row.activeMinPriceCents),
      maxPrice: formatOptionalPrice(row.activeMaxPriceCents),
    })),
  };
}

export function createCatalogTools(activity: ToolActivity) {
  const searchProducts = catalogTool(activity, {
    name: 'search_products',
    description:
      'Busca produtos ativos do catálogo da empresa por termo, categoria, faixa de preço e estoque. ' +
      'Retorna o total encontrado e os produtos (nome, preço, categoria, estoque e descrição resumida).',
    schema: searchSchema,
    run: async (input) => {
      const { total, items } = await productsService.searchCatalog({
        ...(input.query && { q: input.query }),
        ...(input.category && { category: input.category }),
        ...(input.minPrice !== undefined && { minPriceCents: reaisToCents(input.minPrice) }),
        ...(input.maxPrice !== undefined && { maxPriceCents: reaisToCents(input.maxPrice) }),
        ...(input.inStockOnly && { inStockOnly: true }),
        ...(input.sort && { sort: input.sort }),
        limit: input.limit ?? 5,
      });
      return {
        result: { total, items: items.map(searchItem) },
        resultCount: items.length,
        productIds: items.map((product) => product._id.toString()),
      };
    },
  });

  const getProductDetails = catalogTool(activity, {
    name: 'get_product_details',
    description: 'Detalhes completos de um produto ativo do catálogo, pelo id.',
    schema: detailsSchema,
    run: async ({ productId }) => {
      const product = await productsService.findActive(productId);
      if (!product) return { result: { error: 'not_found' }, resultCount: 0, productIds: [] };
      return {
        result: {
          id: product._id.toString(),
          name: product.name,
          price: formatPrice(product.priceCents),
          priceCents: product.priceCents,
          category: product.category,
          sku: product.sku,
          stock: product.stock,
          description: truncate(product.description, DETAILS_DESCRIPTION_LENGTH),
        },
        resultCount: 1,
        productIds: [product._id.toString()],
      };
    },
  });

  const listCategories = catalogTool(activity, {
    name: 'list_categories',
    description:
      'Lista as categorias com produtos ativos, com a quantidade e a faixa de preço de cada uma.',
    schema: z.object({}),
    run: async () => {
      const categories = (await productsService.categoryStats())
        .filter((stats) => stats.active > 0)
        .map((stats) => ({
          name: stats.name,
          count: stats.active,
          minPrice: formatOptionalPrice(stats.activeMinPriceCents),
          maxPrice: formatOptionalPrice(stats.activeMaxPriceCents),
        }));
      return { result: categories, resultCount: categories.length, productIds: [] };
    },
  });

  const getCatalogStats = catalogTool(activity, {
    name: 'get_catalog_stats',
    description:
      'Estatísticas do catálogo (total de produtos, ativos, arquivados e preços médio, mínimo e ' +
      'máximo dos ativos), no geral e por categoria.',
    schema: statsSchema,
    run: async ({ category }) => {
      const stats = await catalogStats(category);
      return { result: stats, resultCount: stats.byCategory.length, productIds: [] };
    },
  });

  return [searchProducts, getProductDetails, listCategories, getCatalogStats];
}

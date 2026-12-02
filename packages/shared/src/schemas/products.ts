import { z } from 'zod';

import { objectIdSchema } from './common.js';
import { listQuerySchema } from './pagination.js';

// §12.6 / §14.8 — produtos. Preço sempre em centavos (D-08); o tenant vem da sessão (§10.2).
export const PRODUCT_STATUSES = ['active', 'archived'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_MAX_PRICE_CENTS = 100_000_000;

// `sort` aceita apenas estes campos (prefixo `-` = decrescente), conferidos no backend.
export const PRODUCT_SORT_FIELDS = ['name', 'priceCents', 'createdAt', 'updatedAt'] as const;

const priceCentsSchema = z
  .number('Informe o preço.')
  .int('Informe o preço em centavos.')
  .min(0, 'O preço não pode ser negativo.')
  .max(PRODUCT_MAX_PRICE_CENTS, 'Preço acima do máximo permitido.');

export const productCategorySchema = z
  .string()
  .trim()
  .min(2, 'Use ao menos 2 caracteres.')
  .max(80, 'Use no máximo 80 caracteres.');

// Campos sem defaults: base do create (com defaults) e do PATCH parcial. No Zod 4 o `.default()`
// também é aplicado a campos opcionais, o que sobrescreveria valores omitidos no PATCH.
const productFields = {
  name: z
    .string()
    .trim()
    .min(2, 'Use ao menos 2 caracteres.')
    .max(160, 'Use no máximo 160 caracteres.'),
  description: z.string().trim().max(5000, 'Use no máximo 5000 caracteres.'),
  priceCents: priceCentsSchema,
  category: productCategorySchema,
  // Sem SKU = null (string vazia não é aceita: o SKU é único por empresa quando presente).
  sku: z
    .string()
    .trim()
    .min(1, 'Informe o SKU ou deixe em branco.')
    .max(60, 'Use no máximo 60 caracteres.')
    .nullable()
    .optional(),
  stock: z
    .number()
    .int('Use um número inteiro.')
    .min(0, 'O estoque não pode ser negativo.')
    .nullable()
    .optional(),
  status: z.enum(PRODUCT_STATUSES, 'Escolha um status válido.'),
  // D-07 — imagem externa (https) e/ou upload interno; o upload tem precedência na exibição.
  imageUrl: z
    .url({ protocol: /^https$/, error: 'Informe uma URL https válida.' })
    .max(2048, 'URL muito longa.')
    .nullable()
    .optional(),
  imageFileId: objectIdSchema.nullable().optional(),
};

export const productInputSchema = z
  .object({
    ...productFields,
    description: productFields.description.default(''),
    status: productFields.status.default('active'),
  })
  .strict();

// PATCH /api/products/:id — Partial<ProductInput>, sem defaults.
export const productUpdateSchema = z.object(productFields).partial().strict();

const priceFilterSchema = z.coerce.number().int().min(0).max(PRODUCT_MAX_PRICE_CENTS).optional();

export const productListQuerySchema = listQuerySchema
  .extend({
    category: productCategorySchema.optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
    minPriceCents: priceFilterSchema,
    maxPriceCents: priceFilterSchema,
  })
  .strict()
  .refine(
    (query) =>
      query.minPriceCents === undefined ||
      query.maxPriceCents === undefined ||
      query.minPriceCents <= query.maxPriceCents,
    { path: ['maxPriceCents'], message: 'O preço máximo deve ser maior ou igual ao mínimo.' },
  );

export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

// §20.2 — importação CSV: colunas do cabeçalho (UTF-8, separador `,` ou `;`), limite de linhas e
// quantidade de erros por linha detalhados no resultado da tarefa.
export const PRODUCT_IMPORT_COLUMNS = [
  'name',
  'description',
  'price',
  'category',
  'sku',
  'stock',
  'status',
  'imageUrl',
] as const;
export type ProductImportColumn = (typeof PRODUCT_IMPORT_COLUMNS)[number];
export const PRODUCT_IMPORT_REQUIRED_COLUMNS = ['name', 'price', 'category'] as const;
export const PRODUCT_IMPORT_MAX_ROWS = 10_000;
export const PRODUCT_IMPORT_MAX_ERRORS = 100;

// POST /api/products/import (multipart): só o campo de arquivo `file`, sem campos de texto.
export const productImportBodySchema = z.object({}).strict();

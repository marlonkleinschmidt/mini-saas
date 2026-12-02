// §12.6 — products (coleção de tenant). Preço em centavos (D-08). `categoryNormalized` (minúsculas,
// sem acentos) é derivado de `category` no pre('validate'): por isso as escritas usam
// documento + save(), nunca findOneAndUpdate.
import { PRODUCT_MAX_PRICE_CENTS, PRODUCT_STATUSES, type ProductStatus } from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface Product {
  tenantId: Types.ObjectId;
  name: string;
  description: string;
  priceCents: number;
  currency: 'BRL';
  category: string;
  categoryNormalized: string;
  sku: string | null;
  stock: number | null;
  status: ProductStatus;
  imageUrl: string | null;
  imageFileId: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ProductDocument = HydratedDocument<Product>;

/** "  Eletrônicos  Portáteis" → "eletronicos portateis" (filtro por categoria e agrupamento). */
export function normalizeCategory(category: string): string {
  return category.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Collation do índice `{ tenantId, name }` (ordenação alfabética pt-BR, sem diferenciar caixa). */
export const NAME_COLLATION = { locale: 'pt', strength: 2 } as const;

const productSchema = createTenantSchema<Product>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 5000, default: '' },
    priceCents: {
      type: Number,
      required: true,
      min: 0,
      max: PRODUCT_MAX_PRICE_CENTS,
      validate: { validator: Number.isInteger, message: 'O preço deve ser inteiro (centavos).' },
    },
    currency: { type: String, enum: ['BRL'], default: 'BRL', required: true },
    category: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    categoryNormalized: { type: String, required: true },
    sku: { type: String, trim: true, maxlength: 60, default: null },
    stock: {
      type: Number,
      min: 0,
      default: null,
      validate: {
        validator: (value: number | null) => value === null || Number.isInteger(value),
        message: 'O estoque deve ser inteiro.',
      },
    },
    status: { type: String, enum: PRODUCT_STATUSES, default: 'active', required: true },
    imageUrl: { type: String, match: /^https:\/\//, maxlength: 2048, default: null },
    imageFileId: { type: Schema.Types.ObjectId, ref: 'MediaFile', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { collection: 'products' },
);

productSchema.pre('validate', function () {
  if (this.isModified('category') || !this.categoryNormalized) {
    this.categoryNormalized = normalizeCategory(this.category ?? '');
  }
});

// Os índices de ordenação terminam em `_id` porque o `buildSort` usa `_id` como desempate: sem ele
// o Mongo ordenaria em memória (estágio SORT) mesmo usando o índice.
productSchema.index({ tenantId: 1, createdAt: -1, _id: -1 });
productSchema.index({ tenantId: 1, status: 1, categoryNormalized: 1, priceCents: 1 });
productSchema.index({ tenantId: 1, updatedAt: -1, _id: -1 });
productSchema.index({ tenantId: 1, priceCents: 1, _id: 1 });
productSchema.index({ tenantId: 1, name: 1, _id: 1 }, { collation: NAME_COLLATION });
productSchema.index(
  { tenantId: 1, sku: 1 },
  { unique: true, partialFilterExpression: { sku: { $type: 'string' } } },
);
// Texto composto com prefixo de igualdade em tenantId: toda busca $text precisa filtrar o tenant
// (o plugin garante).
productSchema.index(
  { tenantId: 1, name: 'text', description: 'text', category: 'text' },
  { default_language: 'portuguese', weights: { name: 10, category: 5, description: 1 } },
);

export const ProductModel = model<Product>('Product', productSchema);

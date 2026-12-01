import type { MediaKind, MediaVisibility } from '../schemas/media.js';
import type { ProductStatus } from '../schemas/products.js';

// §14.8 — produto. `image.url` de upload é uma URL assinada (válida por tempo limitado).
export interface ProductImageDTO {
  url: string;
  source: 'upload' | 'external';
}

export interface ProductDTO {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  currency: 'BRL';
  category: string;
  sku: string | null;
  stock: number | null;
  status: ProductStatus;
  image: ProductImageDTO | null;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string } | null;
}

// GET /api/products/categories
export interface ProductCategoryDTO {
  name: string;
  count: number;
}

// §14.9 — metadados de arquivo.
export interface MediaDTO {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: MediaKind;
  visibility: MediaVisibility;
  createdAt: string;
}

// GET /api/media/:id/signed-url
export interface SignedUrlDTO {
  url: string;
  expiresAt: string;
}

import type { BadgeVariant } from '../../components/ui';
import type { ProductStatus } from '@mini-saas/shared';

export const PRODUCT_STATUS: Record<ProductStatus, { label: string; variant: BadgeVariant }> = {
  active: { label: 'Ativo', variant: 'brand' },
  archived: { label: 'Arquivado', variant: 'neutral' },
};

// §14.8 — `sort` aceito pela API (prefixo `-` = decrescente).
export const PRODUCT_SORT_OPTIONS = [
  { value: '-createdAt', label: 'Mais recentes' },
  { value: 'createdAt', label: 'Mais antigos' },
  { value: '-updatedAt', label: 'Atualizados recentemente' },
  { value: 'name', label: 'Nome (A–Z)' },
  { value: '-name', label: 'Nome (Z–A)' },
  { value: 'priceCents', label: 'Menor preço' },
  { value: '-priceCents', label: 'Maior preço' },
];

// §18.2 — tipos aceitos no upload; o limite real é o MEDIA_MAX_UPLOAD_MB do backend (padrão 5 MB),
// que responde 413 se for menor que o daqui.
export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

// §18.2 — CSV de importação; o limite real é o IMPORT_MAX_UPLOAD_MB do backend (padrão 10 MB).
export const PRODUCT_IMPORT_MAX_BYTES = 10 * 1024 * 1024;

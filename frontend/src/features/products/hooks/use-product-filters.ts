import { productListQuerySchema, type ProductListQuery } from '@mini-saas/shared';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

import { PRODUCT_SORT_OPTIONS } from '../labels';

const SORT_VALUES = new Set(PRODUCT_SORT_OPTIONS.map((option) => option.value));
const FILTER_KEYS = ['q', 'category', 'status', 'minPriceCents', 'maxPriceCents'] as const;

/** Lê os filtros da URL com o schema da API; parâmetros inválidos (link editado à mão) são ignorados. */
function parseFilters(searchParams: URLSearchParams): ProductListQuery {
  const raw: Record<string, string> = {};
  for (const [key, value] of searchParams) {
    if (value !== '' && (key !== 'sort' || SORT_VALUES.has(value))) raw[key] = value;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = productListQuerySchema.safeParse(raw);
    if (result.success) return result.data;
    for (const issue of result.error.issues) {
      const key = issue.path[0];
      if (typeof key === 'string') delete raw[key];
      // `.strict()`: chaves desconhecidas (ex.: utm_*) vêm num único issue sem caminho.
      if (issue.code === 'unrecognized_keys') issue.keys.forEach((name) => delete raw[name]);
    }
  }
  return productListQuerySchema.parse({});
}

export type ProductFilterPatch = Partial<Record<keyof ProductListQuery, string | number | null>>;

/** §21.3 — filtros, ordenação e paginação de /produtos sincronizados com a URL. */
export function useProductFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const hasFilters = FILTER_KEYS.some((key) => filters[key] !== undefined);

  /** Mudança de filtro volta para a página 1 (exceto quando o patch é a própria página). */
  const setFilters = useCallback(
    (patch: ProductFilterPatch) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === undefined || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    setFilters({ q: null, category: null, status: null, minPriceCents: null, maxPriceCents: null });
  }, [setFilters]);

  return { filters, hasFilters, setFilters, clearFilters };
}

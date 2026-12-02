import { PRODUCT_STATUSES, type ProductListQuery } from '@mini-saas/shared';
import { Search, X } from 'lucide-react';

import { Button, FormField, Input, PriceInput, Select } from '../../../components/ui';
import { formatNumber } from '../../../lib/format';
import { useDebouncedUrlValue } from '../hooks/use-debounced-url-value';
import { useCategories } from '../hooks/use-products';
import { PRODUCT_SORT_OPTIONS, PRODUCT_STATUS } from '../labels';

import type { ProductFilterPatch } from '../hooks/use-product-filters';

interface ProductFiltersProps {
  filters: ProductListQuery;
  hasFilters: boolean;
  onChange: (patch: ProductFilterPatch) => void;
  onClear: () => void;
}

/** §21.3 — busca (debounce), categoria com contagem, faixa de preço, status e ordenação. */
export function ProductFilters({ filters, hasFilters, onChange, onClear }: ProductFiltersProps) {
  const categories = useCategories();
  const [search, setSearch] = useDebouncedUrlValue(filters.q ?? '', (q) =>
    onChange({ q: q.trim() || null }),
  );
  const [minPrice, setMinPrice] = useDebouncedUrlValue(filters.minPriceCents ?? null, (cents) =>
    onChange({ minPriceCents: cents }),
  );
  const [maxPrice, setMaxPrice] = useDebouncedUrlValue(filters.maxPriceCents ?? null, (cents) =>
    onChange({ maxPriceCents: cents }),
  );
  const priceRangeError =
    minPrice !== null && maxPrice !== null && minPrice > maxPrice
      ? 'O preço máximo deve ser maior ou igual ao mínimo.'
      : undefined;

  const categoryOptions = (categories.data ?? []).map((category) => ({
    value: category.name,
    label: `${category.name} (${formatNumber(category.count)})`,
  }));
  // Categoria vinda de um link que não existe mais continua selecionável.
  if (filters.category && !categoryOptions.some((option) => option.value === filters.category)) {
    categoryOptions.unshift({ value: filters.category, label: filters.category });
  }

  // Com busca, a ordenação padrão é a relevância (§14.8).
  const sortOptions = filters.q
    ? [{ value: '', label: 'Relevância' }, ...PRODUCT_SORT_OPTIONS]
    : PRODUCT_SORT_OPTIONS;
  const sortValue = filters.sort ?? (filters.q ? '' : '-createdAt');

  return (
    <section aria-label='Filtros' className='grid gap-3'>
      <FormField label='Buscar produtos' hideLabel>
        <Input
          type='search'
          placeholder='Buscar por nome, descrição ou SKU'
          value={search}
          maxLength={100}
          leadingIcon={<Search />}
          onChange={(event) => setSearch(event.target.value)}
        />
      </FormField>
      <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(2,minmax(0,1fr))_repeat(2,9.5rem)_minmax(0,1fr)]'>
        <FormField label='Categoria' hideLabel>
          <Select
            placeholder={categories.isPending ? 'Carregando categorias...' : 'Todas as categorias'}
            value={filters.category ?? ''}
            options={categoryOptions}
            onChange={(event) => onChange({ category: event.target.value || null })}
          />
        </FormField>
        <FormField label='Status' hideLabel>
          <Select
            placeholder='Todos os status'
            value={filters.status ?? ''}
            options={PRODUCT_STATUSES.map((value) => ({
              value,
              label: PRODUCT_STATUS[value].label,
            }))}
            onChange={(event) => onChange({ status: event.target.value || null })}
          />
        </FormField>
        <FormField label='Preço mínimo' hideLabel>
          <PriceInput placeholder='Preço mín.' value={minPrice} onValueChange={setMinPrice} />
        </FormField>
        <FormField label='Preço máximo' hideLabel error={priceRangeError}>
          <PriceInput placeholder='Preço máx.' value={maxPrice} onValueChange={setMaxPrice} />
        </FormField>
        <FormField label='Ordenar por' hideLabel className='sm:col-span-2 lg:col-span-1'>
          <Select
            value={sortValue}
            options={sortOptions}
            onChange={(event) => onChange({ sort: event.target.value || null })}
          />
        </FormField>
      </div>
      {hasFilters && (
        <div>
          <Button variant='ghost' size='sm' onClick={onClear}>
            <X className='size-4' />
            Limpar filtros
          </Button>
        </div>
      )}
    </section>
  );
}

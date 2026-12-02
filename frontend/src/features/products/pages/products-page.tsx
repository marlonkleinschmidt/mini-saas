import { Eye, Package, Pencil, Plus, SearchX, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import {
  Badge,
  Button,
  buttonVariants,
  DataTable,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Pagination,
  Skeleton,
  type TableColumn,
} from '../../../components/ui';
import { formatBRL, formatNumber } from '../../../lib/format';
import { useAuth } from '../../auth/components/auth-provider';
import { CatalogActions } from '../components/catalog-actions';
import { DeleteProductDialog } from '../components/delete-product-dialog';
import { ProductFilters } from '../components/product-filters';
import { ProductImage } from '../components/product-image';
import { useProductFilters } from '../hooks/use-product-filters';
import { useProducts } from '../hooks/use-products';
import { PRODUCT_STATUS } from '../labels';

import type { ProductDTO } from '@mini-saas/shared';

const linkClasses =
  'font-medium text-fg underline-offset-4 outline-none hover:text-brand-200 hover:underline focus-visible:ring-2 focus-visible:ring-focus';

function stockLabel(stock: number | null): string {
  return stock === null ? '—' : formatNumber(stock);
}

interface RowActionsProps {
  product: ProductDTO;
  canUpdate: boolean;
  canDelete: boolean;
  onDelete: (product: ProductDTO) => void;
}

/** Ver, editar e excluir; editar/excluir ficam ocultos para quem não tem a permissão (member). */
function RowActions({ product, canUpdate, canDelete, onDelete }: RowActionsProps) {
  const iconLink =
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-fg-muted transition-colors outline-none hover:bg-white/5 hover:text-fg focus-visible:ring-2 focus-visible:ring-focus pointer-coarse:size-11 [&_svg]:size-4';
  return (
    <div className='flex justify-end gap-1'>
      <Link to={`/produtos/${product.id}`} className={iconLink} aria-label={`Ver ${product.name}`}>
        <Eye aria-hidden />
      </Link>
      {canUpdate && (
        <Link
          to={`/produtos/${product.id}/editar`}
          className={iconLink}
          aria-label={`Editar ${product.name}`}
        >
          <Pencil aria-hidden />
        </Link>
      )}
      {canDelete && (
        <IconButton
          label={`Excluir ${product.name}`}
          variant='ghost'
          className='hover:bg-danger/10 hover:text-danger'
          onClick={() => onDelete(product)}
        >
          <Trash2 />
        </IconButton>
      )}
    </div>
  );
}

/** Skeleton de 8 linhas (tabela) / cards (mobile) — §21.3. */
function ProductsSkeleton() {
  return (
    <div role='status' aria-label='Carregando produtos' className='grid gap-3'>
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className='flex items-center gap-4 rounded-2xl border border-white/[0.06] p-3'
        >
          <Skeleton className='size-12 shrink-0' />
          <div className='grid flex-1 gap-2'>
            <Skeleton className='h-4 w-2/5' />
            <Skeleton className='h-3 w-1/4' />
          </div>
          <Skeleton className='hidden h-4 w-20 sm:block' />
          <Skeleton className='hidden h-6 w-16 rounded-full md:block' />
        </div>
      ))}
    </div>
  );
}

/** §21.3 — /produtos (dashboard): filtros na URL, tabela/cards, paginação e estados. */
export function ProductsPage() {
  const { can } = useAuth();
  const { filters, hasFilters, setFilters, clearFilters } = useProductFilters();
  const products = useProducts(filters);
  const [toDelete, setToDelete] = useState<ProductDTO | null>(null);

  // Página além do fim (ex.: excluiu o último item da página ou link antigo): vai para a última.
  const lastPage = products.data?.meta.totalPages;
  const pageOutOfRange =
    products.data !== undefined && products.data.data.length === 0 && filters.page > 1;
  useEffect(() => {
    if (pageOutOfRange) setFilters({ page: lastPage && lastPage > 1 ? lastPage : null });
  }, [pageOutOfRange, lastPage, setFilters]);

  const canCreate = can('products:create');
  const canUpdate = can('products:update');
  const canDelete = can('products:delete');
  const canImport = can('products:import');
  const actions = { canUpdate, canDelete, onDelete: setToDelete };

  const columns: TableColumn<ProductDTO>[] = [
    {
      key: 'image',
      header: 'Imagem',
      className: 'w-16',
      cell: (product) => (
        <ProductImage image={product.image} alt={product.name} className='size-12' />
      ),
    },
    {
      key: 'name',
      header: 'Nome',
      cell: (product) => (
        <div className='min-w-0'>
          <Link to={`/produtos/${product.id}`} className={linkClasses}>
            {product.name}
          </Link>
          {product.sku && <p className='mt-0.5 text-xs text-fg-muted'>SKU {product.sku}</p>}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Categoria',
      cell: (product) => <Badge>{product.category}</Badge>,
    },
    {
      key: 'price',
      header: 'Preço',
      className: 'text-right whitespace-nowrap tabular-nums',
      cell: (product) => formatBRL(product.priceCents),
    },
    {
      key: 'stock',
      header: 'Estoque',
      className: 'text-right tabular-nums',
      cell: (product) => stockLabel(product.stock),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (product) => (
        <Badge variant={PRODUCT_STATUS[product.status].variant} dot>
          {PRODUCT_STATUS[product.status].label}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      className: 'text-right',
      cell: (product) => <RowActions product={product} {...actions} />,
    },
  ];

  const total = products.data?.meta.total;
  let content;
  if (products.isPending) {
    content = <ProductsSkeleton />;
  } else if (products.isError) {
    content = (
      <ErrorState
        description={products.error.message}
        onRetry={() => void products.refetch()}
        retrying={products.isFetching}
      />
    );
  } else if (pageOutOfRange) {
    content = <ProductsSkeleton />;
  } else if (products.data.data.length === 0 && hasFilters) {
    content = (
      <EmptyState
        icon={<SearchX />}
        title='Nenhum produto encontrado'
        description='Nenhum produto corresponde aos filtros aplicados.'
        action={
          <Button variant='secondary' onClick={clearFilters}>
            Limpar filtros
          </Button>
        }
      />
    );
  } else if (products.data.data.length === 0) {
    content = canCreate ? (
      <EmptyState
        icon={<Package />}
        title='Cadastre seu primeiro produto'
        description='Monte o catálogo da empresa para a equipe e o assistente de IA consultarem.'
        action={
          <Link to='/produtos/novo' className={buttonVariants()}>
            <Plus className='size-4' />
            Novo produto
          </Link>
        }
      />
    ) : (
      <EmptyState
        icon={<Package />}
        title='Nenhum produto cadastrado'
        description='Assim que o catálogo da empresa for montado, os produtos aparecerão aqui.'
      />
    );
  } else {
    const { data, meta } = products.data;
    content = (
      <div
        aria-busy={products.isPlaceholderData}
        className={products.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}
      >
        <DataTable
          caption='Produtos'
          columns={columns}
          rows={data}
          rowKey={(product) => product.id}
          renderCard={(product) => (
            <div className='flex gap-4'>
              <ProductImage image={product.image} alt={product.name} className='size-16 shrink-0' />
              <div className='min-w-0 flex-1'>
                <Link to={`/produtos/${product.id}`} className={`${linkClasses} line-clamp-2`}>
                  {product.name}
                </Link>
                <p className='mt-1 text-[15px] font-semibold text-fg tabular-nums'>
                  {formatBRL(product.priceCents)}
                </p>
                <div className='mt-2 flex flex-wrap items-center gap-2'>
                  <Badge>{product.category}</Badge>
                  <Badge variant={PRODUCT_STATUS[product.status].variant} dot>
                    {PRODUCT_STATUS[product.status].label}
                  </Badge>
                  {product.stock !== null && (
                    <span className='text-xs text-fg-muted'>
                      Estoque: {stockLabel(product.stock)}
                    </span>
                  )}
                </div>
                <div className='mt-2 -mr-2'>
                  <RowActions product={product} {...actions} />
                </div>
              </div>
            </div>
          )}
        />
        <Pagination
          className='mt-5'
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          pageSize={filters.pageSize}
          onPageChange={(page) => setFilters({ page })}
          onPageSizeChange={(pageSize) => setFilters({ pageSize })}
        />
      </div>
    );
  }

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Catálogo'
        title='Produtos'
        description={
          total === undefined
            ? 'Produtos da sua empresa.'
            : `${formatNumber(total)} ${total === 1 ? 'produto' : 'produtos'}${hasFilters ? (total === 1 ? ' encontrado' : ' encontrados') : ''}`
        }
        actions={
          <>
            <CatalogActions filters={filters} />
            {canImport && (
              <Link to='/produtos/importar' className={buttonVariants({ variant: 'secondary' })}>
                <Upload className='size-4' />
                Importar CSV
              </Link>
            )}
            {canCreate && (
              <Link to='/produtos/novo' className={buttonVariants()}>
                <Plus className='size-4' />
                Novo produto
              </Link>
            )}
          </>
        }
      />
      <ProductFilters
        filters={filters}
        hasFilters={hasFilters}
        onChange={setFilters}
        onClear={clearFilters}
      />
      {content}
      <DeleteProductDialog product={toDelete} onClose={() => setToDelete(null)} />
    </div>
  );
}

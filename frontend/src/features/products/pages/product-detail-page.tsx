import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  PageHeader,
} from '../../../components/ui';
import { formatBRL, formatDateTime, formatNumber } from '../../../lib/format';
import { useAuth } from '../../auth/components/auth-provider';
import { productKeys } from '../api/keys';
import { DeleteProductDialog } from '../components/delete-product-dialog';
import { ProductImage } from '../components/product-image';
import { WithProduct } from '../components/product-query-state';
import { PRODUCT_STATUS } from '../labels';

import type { ProductDTO } from '@mini-saas/shared';
import type { ReactNode } from 'react';

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='grid gap-1'>
      <dt className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>
        {label}
      </dt>
      <dd className='text-sm text-white/85'>{children}</dd>
    </div>
  );
}

function ProductDetail({ product }: { product: ProductDTO }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <PageHeader
        eyebrow={product.category}
        title={product.name}
        actions={
          <>
            {can('products:update') && (
              <Link
                to={`/produtos/${product.id}/editar`}
                className={buttonVariants({ variant: 'secondary' })}
              >
                <Pencil className='size-4' />
                Editar
              </Link>
            )}
            {can('products:delete') && (
              <Button variant='danger' onClick={() => setDeleting(true)}>
                <Trash2 className='size-4' />
                Excluir
              </Button>
            )}
          </>
        }
      />

      <div className='grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]'>
        <ProductImage
          image={product.image}
          alt={product.name}
          className='aspect-square w-full max-w-md rounded-3xl'
        />
        <Card>
          <CardContent className='grid gap-6'>
            <div className='flex flex-wrap items-center gap-3'>
              <p className='text-[30px] leading-none font-bold tracking-[-0.03em] text-fg tabular-nums'>
                {formatBRL(product.priceCents)}
              </p>
              <Badge variant={PRODUCT_STATUS[product.status].variant} dot>
                {PRODUCT_STATUS[product.status].label}
              </Badge>
            </div>
            <dl className='grid gap-5 sm:grid-cols-3'>
              <Detail label='Categoria'>
                <Badge>{product.category}</Badge>
              </Detail>
              <Detail label='SKU'>{product.sku ?? '—'}</Detail>
              <Detail label='Estoque'>
                {product.stock === null ? 'Não controlado' : formatNumber(product.stock)}
              </Detail>
            </dl>
            <div className='grid gap-2'>
              <h2 className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>
                Descrição
              </h2>
              {product.description ? (
                <p className='text-[15px] leading-relaxed whitespace-pre-line text-white/85'>
                  {product.description}
                </p>
              ) : (
                <p className='text-sm text-fg-muted'>Sem descrição.</p>
              )}
            </div>
            <dl className='grid gap-5 border-t border-white/[0.08] pt-5 sm:grid-cols-2'>
              <Detail label='Cadastrado em'>
                {formatDateTime(product.createdAt)}
                {product.createdBy && (
                  <span className='block text-xs text-fg-muted'>por {product.createdBy.name}</span>
                )}
              </Detail>
              <Detail label='Atualizado em'>{formatDateTime(product.updatedAt)}</Detail>
            </dl>
          </CardContent>
        </Card>
      </div>

      <DeleteProductDialog
        product={deleting ? product : null}
        onClose={() => setDeleting(false)}
        onDeleted={async () => {
          await navigate('/produtos', { replace: true });
          queryClient.removeQueries({ queryKey: productKeys.detail(product.id) });
        }}
      />
    </>
  );
}

/** /produtos/:id — detalhe do produto (todos os papéis). */
export function ProductDetailPage() {
  const { id } = useParams();
  return (
    <div className='grid gap-6'>
      <Link
        to='/produtos'
        className='-mb-4 inline-flex min-h-11 w-fit items-center gap-2 text-[13px] font-medium text-fg-muted transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-focus'
      >
        <ArrowLeft aria-hidden className='size-4' />
        Produtos
      </Link>
      <WithProduct id={id}>{(product) => <ProductDetail product={product} />}</WithProduct>
    </div>
  );
}

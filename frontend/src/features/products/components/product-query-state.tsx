import { objectIdSchema, type ProductDTO } from '@mini-saas/shared';
import { PackageX } from 'lucide-react';
import { Link } from 'react-router';

import { buttonVariants, EmptyState, ErrorState, PageSkeleton } from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import { useProduct } from '../hooks/use-products';

import type { ReactNode } from 'react';

/** Id inválido, inexistente ou de outra empresa (404, §10) — mesma mensagem. */
export function ProductNotFound() {
  return (
    <EmptyState
      icon={<PackageX />}
      title='Produto não encontrado'
      description='O produto pode ter sido excluído ou o endereço está incorreto.'
      action={
        <Link to='/produtos' className={buttonVariants({ variant: 'secondary' })}>
          Voltar para produtos
        </Link>
      }
    />
  );
}

function LoadedProduct({
  id,
  children,
}: {
  id: string;
  children: (product: ProductDTO) => ReactNode;
}) {
  const product = useProduct(id);
  if (product.isPending) return <PageSkeleton rows={4} />;
  if (product.isError) {
    if (product.error instanceof ApiError && product.error.status === 404) {
      return <ProductNotFound />;
    }
    return (
      <ErrorState
        description={product.error.message}
        onRetry={() => void product.refetch()}
        retrying={product.isFetching}
      />
    );
  }
  return children(product.data);
}

/** Carrega o produto de `/produtos/:id` com os estados de carregamento, 404 e erro. */
export function WithProduct({
  id,
  children,
}: {
  id: string | undefined;
  children: (product: ProductDTO) => ReactNode;
}) {
  if (!id || !objectIdSchema.safeParse(id).success) return <ProductNotFound />;
  return <LoadedProduct id={id}>{children}</LoadedProduct>;
}

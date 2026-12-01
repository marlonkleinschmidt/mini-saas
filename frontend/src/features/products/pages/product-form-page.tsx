import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { PageHeader } from '../../../components/ui';
import { ProductForm } from '../components/product-form';
import { WithProduct } from '../components/product-query-state';

const backLinkClasses =
  'inline-flex min-h-11 items-center gap-2 text-[13px] font-medium text-fg-muted transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-focus';

/** /produtos/novo */
export function ProductCreatePage() {
  return (
    <div className='grid gap-6'>
      <Link to='/produtos' className={`${backLinkClasses} -mb-4 w-fit`}>
        <ArrowLeft aria-hidden className='size-4' />
        Produtos
      </Link>
      <PageHeader eyebrow='Catálogo' title='Novo produto' />
      <ProductForm />
    </div>
  );
}

/** /produtos/:id/editar */
export function ProductEditPage() {
  const { id } = useParams();
  return (
    <div className='grid gap-6'>
      <Link to={id ? `/produtos/${id}` : '/produtos'} className={`${backLinkClasses} -mb-4 w-fit`}>
        <ArrowLeft aria-hidden className='size-4' />
        Detalhes do produto
      </Link>
      <WithProduct id={id}>
        {(product) => (
          <>
            <PageHeader eyebrow='Editar produto' title={product.name} />
            <ProductForm key={product.id} product={product} />
          </>
        )}
      </WithProduct>
    </div>
  );
}

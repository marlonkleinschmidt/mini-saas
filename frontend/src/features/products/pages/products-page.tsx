import { Package } from 'lucide-react';

import { EmptyState, PageHeader } from '../../../components/ui';

// Esqueleto da Sprint 5 (casca do AppLayout); a listagem de produtos entra na Sprint 6.
export function ProductsPage() {
  return (
    <div className='grid gap-8'>
      <PageHeader eyebrow='Catálogo' title='Produtos' />
      <EmptyState
        icon={<Package />}
        title='Listagem em construção'
        description='Em breve você verá e gerenciará os produtos da sua empresa aqui.'
      />
    </div>
  );
}

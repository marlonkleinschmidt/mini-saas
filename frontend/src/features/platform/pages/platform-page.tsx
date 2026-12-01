import { Building2 } from 'lucide-react';

import { EmptyState, PageHeader } from '../../../components/ui';

// Esqueleto da Sprint 5 (casca do PlatformLayout); a gestão de empresas entra na Sprint 11.
export function PlatformPage() {
  return (
    <div className='grid gap-8'>
      <PageHeader eyebrow='Plataforma' title='Empresas' />
      <EmptyState
        icon={<Building2 />}
        title='Painel em construção'
        description='Em breve você verá e gerenciará as empresas da plataforma aqui.'
      />
    </div>
  );
}

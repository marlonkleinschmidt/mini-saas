import { ShieldX } from 'lucide-react';
import { Link, Outlet } from 'react-router';

import { buttonVariants, EmptyState } from '../../../components/ui';

import { useAuth } from './auth-provider';

import type { Permission } from '@mini-saas/shared';

/**
 * Bloqueia a rota na UI quando falta a permissão (acesso direto pela URL mostra "Sem permissão").
 * A autorização real é sempre do backend (§21.1).
 */
export function RequirePermission({ permission }: { permission: Permission }) {
  const { can } = useAuth();
  if (can(permission)) return <Outlet />;
  return (
    <EmptyState
      icon={<ShieldX />}
      title='Sem permissão'
      description='Você não tem permissão para acessar esta página. Fale com o proprietário da empresa se precisar de acesso.'
      action={
        <Link to='/' className={buttonVariants({ variant: 'secondary' })}>
          Voltar ao início
        </Link>
      }
    />
  );
}

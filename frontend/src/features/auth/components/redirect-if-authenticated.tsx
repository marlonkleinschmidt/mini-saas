import { useEffect } from 'react';
import { Navigate, Outlet, useSearchParams } from 'react-router';

import { Skeleton } from '../../../components/ui';
import { isServerPath, safeNextPath } from '../redirect';

import { useAuth } from './auth-provider';

/** §21.1 — /entrar e /cadastro levam quem já está logado ao destino (`?next=`) ou ao início. */
export function RedirectIfAuthenticated() {
  const { me, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const serverRedirect = Boolean(me) && isServerPath(next);

  // Página da api (Bull Board): carregamento completo em vez de navegação do SPA.
  useEffect(() => {
    if (serverRedirect) window.location.replace(next);
  }, [serverRedirect, next]);

  if (isLoading || serverRedirect) {
    return (
      <div role='status' aria-label='Carregando' className='grid gap-4'>
        <Skeleton className='h-7 w-40' />
        <Skeleton className='h-11 w-full' />
        <Skeleton className='h-11 w-full' />
      </div>
    );
  }
  if (me) return <Navigate to={next} replace />;
  return <Outlet />;
}

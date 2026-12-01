import { Navigate, Outlet, useLocation } from 'react-router';

import { ErrorState } from '../../../components/ui';

import { useAuth } from './auth-provider';

import type { ReactNode } from 'react';

interface RequireAuthProps {
  /** Esqueleto do layout enquanto a sessão carrega. */
  fallback: ReactNode;
  /** Rotas de domínio: o superadmin sem tenant vai para /plataforma. */
  requireTenant?: boolean;
}

/** §21.1 — sem sessão, leva para /entrar guardando o destino em `?next=`. */
export function RequireAuth({ fallback, requireTenant = false }: RequireAuthProps) {
  const { me, isLoading, error, retry } = useAuth();
  const location = useLocation();

  if (isLoading) return fallback;
  if (error) {
    return (
      <main className='mx-auto grid min-h-dvh max-w-xl place-items-center px-5'>
        <ErrorState description={error.message} onRetry={retry} />
      </main>
    );
  }
  if (!me) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/entrar?next=${encodeURIComponent(next)}`} replace />;
  }
  if (requireTenant && !me.tenant) return <Navigate to='/plataforma' replace />;
  return <Outlet />;
}

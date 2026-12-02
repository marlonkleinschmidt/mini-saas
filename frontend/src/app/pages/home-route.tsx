import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';

import { useAuth } from '../../features/auth/components/auth-provider';

const LandingPage = lazy(() =>
  import('../../features/landing/pages/landing-page').then((module) => ({
    default: module.LandingPage,
  })),
);

/**
 * §21.5 / D-29 — `/`: autenticado vai para /produtos (ou /plataforma, superadmin sem tenant);
 * anônimo, `/me` ainda carregando ou com erro de rede → landing page pública. Sem skeleton: o hero
 * é leve e um esqueleto só piscaria antes dele.
 */
export function HomeRoute() {
  const { me } = useAuth();
  if (me) return <Navigate to={me.tenant ? '/produtos' : '/plataforma'} replace />;
  return (
    <Suspense fallback={<div className='min-h-dvh bg-bg' />}>
      <LandingPage />
    </Suspense>
  );
}

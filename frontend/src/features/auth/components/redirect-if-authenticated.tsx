import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';

import { Skeleton } from '../../../components/ui';
import { isServerPath, isSigningOut, safeNextPath } from '../redirect';

import { useAuth } from './auth-provider';

/** §21.1 — /entrar e /cadastro levam quem já está logado ao destino (`?next=`) ou ao início. */
export function RedirectIfAuthenticated() {
  const { me, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // "Sair" navega para cá antes de limpar a sessão local (ver `useSignOut`).
  const authenticated = Boolean(me) && !isSigningOut(location.state);
  const next = safeNextPath(searchParams.get('next'));
  const serverRedirect = authenticated && isServerPath(next);

  // Sessão local já limpa: tira o marcador do histórico (um recarregamento não deve herdá-lo).
  const signedOut = !me && isSigningOut(location.state);
  useEffect(() => {
    if (signedOut) void navigate(location, { replace: true, state: null });
  }, [signedOut, navigate, location]);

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
  if (authenticated) return <Navigate to={next} replace />;
  return <Outlet />;
}

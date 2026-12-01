import { isRouteErrorResponse, useRouteError } from 'react-router';

import { ErrorState } from '../../components/ui';

import { NotFoundPage } from './not-found-page';

/**
 * `errorElement` das rotas: erro de renderização ou falha ao baixar o chunk de uma página
 * (comum após um deploy) — recarregar resolve os dois casos.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <div className='mx-auto grid min-h-[60dvh] w-full max-w-xl place-items-center px-5 py-10'>
      <ErrorState
        title='Algo deu errado'
        description='Não foi possível exibir esta página. Recarregue para tentar novamente.'
        onRetry={() => window.location.reload()}
      />
    </div>
  );
}

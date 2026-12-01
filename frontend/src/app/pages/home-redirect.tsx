import { Navigate } from 'react-router';

import { useAuth } from '../../features/auth/components/auth-provider';

/** §21.1 — `/` leva para /produtos (ou /plataforma para o superadmin sem tenant). */
export function HomeRedirect() {
  const { me } = useAuth();
  return <Navigate to={me?.tenant ? '/produtos' : '/plataforma'} replace />;
}

import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';

import { RequireAuth } from '../features/auth/components/require-auth';
import { RequirePermission } from '../features/auth/components/require-permission';

import { AppLayout, AppLayoutSkeleton } from './layouts/app-layout';
import { PlatformLayout } from './layouts/platform-layout';
import { PublicLayout } from './layouts/public-layout';
import { HomeRedirect } from './pages/home-redirect';
import { NotFoundPage } from './pages/not-found-page';
import { RouteErrorPage } from './pages/route-error-page';

// §21.1 — cada página é um chunk (React.lazy); o Suspense com skeleton fica em cada layout.
const LoginPage = lazy(() =>
  import('../features/auth/pages/login-page').then((module) => ({ default: module.LoginPage })),
);
const ProductsPage = lazy(() =>
  import('../features/products/pages/products-page').then((module) => ({
    default: module.ProductsPage,
  })),
);
const PlatformPage = lazy(() =>
  import('../features/platform/pages/platform-page').then((module) => ({
    default: module.PlatformPage,
  })),
);

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <PublicLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [{ path: 'entrar', element: <LoginPage /> }],
          },
        ],
      },
      {
        element: <RequireAuth fallback={<AppLayoutSkeleton />} />,
        children: [
          { index: true, element: <HomeRedirect /> },
          {
            element: <PlatformLayout />,
            children: [
              {
                errorElement: <RouteErrorPage />,
                element: <RequirePermission permission='platform:tenants' />,
                children: [{ path: 'plataforma', element: <PlatformPage /> }],
              },
            ],
          },
        ],
      },
      {
        element: <RequireAuth fallback={<AppLayoutSkeleton />} requireTenant />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                errorElement: <RouteErrorPage />,
                children: [{ path: 'produtos', element: <ProductsPage /> }],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

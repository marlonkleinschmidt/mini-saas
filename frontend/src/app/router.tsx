import { lazy, type ComponentType } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';

import { RedirectIfAuthenticated } from '../features/auth/components/redirect-if-authenticated';
import { RequireAuth } from '../features/auth/components/require-auth';
import { RequirePermission } from '../features/auth/components/require-permission';

import { AppLayout, AppLayoutSkeleton, type AppRouteHandle } from './layouts/app-layout';
import { PlatformLayout } from './layouts/platform-layout';
import { PublicLayout } from './layouts/public-layout';
import { HomeRoute } from './pages/home-route';
import { NotFoundPage } from './pages/not-found-page';
import { RouteErrorPage } from './pages/route-error-page';

// §21.1 — cada página é um chunk (React.lazy); o Suspense com skeleton fica em cada layout.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

const LoginPage = page(() => import('../features/auth/pages/login-page'), 'LoginPage');
const RegisterPage = page(() => import('../features/auth/pages/register-page'), 'RegisterPage');
const ForgotPasswordPage = page(
  () => import('../features/auth/pages/forgot-password-page'),
  'ForgotPasswordPage',
);
const ResetPasswordPage = page(
  () => import('../features/auth/pages/reset-password-page'),
  'ResetPasswordPage',
);
const AcceptInvitationPage = page(
  () => import('../features/auth/pages/accept-invitation-page'),
  'AcceptInvitationPage',
);
const ProductsPage = page(() => import('../features/products/pages/products-page'), 'ProductsPage');
const ProductDetailPage = page(
  () => import('../features/products/pages/product-detail-page'),
  'ProductDetailPage',
);
const ProductCreatePage = page(
  () => import('../features/products/pages/product-form-page'),
  'ProductCreatePage',
);
const ProductEditPage = page(
  () => import('../features/products/pages/product-form-page'),
  'ProductEditPage',
);
const ProductImportPage = page(
  () => import('../features/products/pages/product-import-page'),
  'ProductImportPage',
);
const TeamPage = page(() => import('../features/team/pages/team-page'), 'TeamPage');
const ProfilePage = page(() => import('../features/settings/pages/profile-page'), 'ProfilePage');
const CompanyPage = page(() => import('../features/settings/pages/company-page'), 'CompanyPage');
const ChatPage = page(() => import('../features/chat/pages/chat-page'), 'ChatPage');
const NotificationsPage = page(
  () => import('../features/notifications/pages/notifications-page'),
  'NotificationsPage',
);
const TasksPage = page(() => import('../features/tasks/pages/tasks-page'), 'TasksPage');
const TaskDetailPage = page(
  () => import('../features/tasks/pages/task-detail-page'),
  'TaskDetailPage',
);
const PlatformPage = page(() => import('../features/platform/pages/platform-page'), 'PlatformPage');

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      // §21.5 / D-29 — landing para anônimo; autenticado é levado para o app (fora do RequireAuth).
      { index: true, element: <HomeRoute /> },
      {
        element: <PublicLayout />,
        children: [
          {
            errorElement: <RouteErrorPage />,
            children: [
              {
                // §21.1 — quem já está logado vai direto para o app.
                element: <RedirectIfAuthenticated />,
                children: [
                  { path: 'entrar', element: <LoginPage /> },
                  { path: 'cadastro', element: <RegisterPage /> },
                ],
              },
              { path: 'esqueci-senha', element: <ForgotPasswordPage /> },
              { path: 'redefinir-senha', element: <ResetPasswordPage /> },
              { path: 'convite', element: <AcceptInvitationPage /> },
            ],
          },
        ],
      },
      {
        element: <RequireAuth fallback={<AppLayoutSkeleton />} />,
        children: [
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
                children: [
                  {
                    path: 'produtos',
                    children: [
                      { index: true, element: <ProductsPage /> },
                      {
                        element: <RequirePermission permission='products:create' />,
                        children: [{ path: 'novo', element: <ProductCreatePage /> }],
                      },
                      {
                        element: <RequirePermission permission='products:import' />,
                        children: [{ path: 'importar', element: <ProductImportPage /> }],
                      },
                      { path: ':id', element: <ProductDetailPage /> },
                      {
                        element: <RequirePermission permission='products:update' />,
                        children: [{ path: ':id/editar', element: <ProductEditPage /> }],
                      },
                    ],
                  },
                  {
                    // §21.1 — chat ocupa toda a área do AppLayout (sem rolagem da página).
                    path: 'chat',
                    handle: { fullScreen: true } satisfies AppRouteHandle,
                    element: <RequirePermission permission='chat:use' />,
                    children: [
                      { index: true, element: <ChatPage /> },
                      { path: ':conversationId', element: <ChatPage /> },
                    ],
                  },
                  {
                    element: <RequirePermission permission='notifications:own' />,
                    children: [{ path: 'notificacoes', element: <NotificationsPage /> }],
                  },
                  {
                    path: 'tarefas',
                    element: <RequirePermission permission='tasks:own' />,
                    children: [
                      { index: true, element: <TasksPage /> },
                      { path: ':id', element: <TaskDetailPage /> },
                    ],
                  },
                  {
                    element: <RequirePermission permission='users:read' />,
                    children: [{ path: 'equipe', element: <TeamPage /> }],
                  },
                  {
                    path: 'configuracoes',
                    children: [
                      { index: true, element: <Navigate to='perfil' replace /> },
                      { path: 'perfil', element: <ProfilePage /> },
                      {
                        element: <RequirePermission permission='tenant:read' />,
                        children: [{ path: 'empresa', element: <CompanyPage /> }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

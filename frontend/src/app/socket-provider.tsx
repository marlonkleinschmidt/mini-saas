import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

import { toast } from '../components/ui';
import { authKeys } from '../features/auth/api/keys';
import { useAuth } from '../features/auth/components/auth-provider';
import { notificationKeys } from '../features/notifications/api/keys';
import { productKeys } from '../features/products/api/keys';
import { taskKeys } from '../features/tasks/api/keys';
import { connectSocket, disconnectSocket } from '../lib/socket';

import { router } from './router';

import type { NotificationDTO, ServerToClientEvents } from '@mini-saas/shared';

function showNotificationToast(notification: NotificationDTO) {
  const show =
    notification.type === 'task.failed'
      ? toast.error
      : notification.type === 'task.completed'
        ? toast.success
        : toast.info;
  const link = notification.link;
  show(notification.title, notification.body || undefined, {
    ...(link && { action: { label: 'Ver detalhes', onClick: () => void router.navigate(link) } }),
  });
}

/**
 * §21.4 — conecta o socket depois de autenticar e registra os handlers globais: notificações
 * (toast + badge), tarefas, produtos e sessão revogada. Eventos atualizam o cache do TanStack Query;
 * ao reconectar, as listas são recarregadas (eventos perdidos enquanto estava desconectado).
 */
export function SocketProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { me } = useAuth();
  const userId = me?.user.id;

  useEffect(() => {
    if (!userId) return;
    const socket = connectSocket();

    const onConnect = () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    };
    const onNotification: ServerToClientEvents['notification:new'] = (notification) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
      showNotificationToast(notification);
    };
    const onUnreadCount: ServerToClientEvents['notification:unread-count'] = ({ count }) => {
      queryClient.setQueryData(notificationKeys.unreadCount(), count);
    };
    const onTaskUpdated: ServerToClientEvents['task:updated'] = (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      void queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
    };
    const onProductChanged = () => {
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
    };
    const onSessionRevoked: ServerToClientEvents['session:revoked'] = ({ reason }) => {
      toast.error(
        reason === 'tenant_suspended' ? 'Acesso suspenso' : 'Sessão encerrada',
        reason === 'tenant_suspended'
          ? 'O acesso desta empresa está suspenso.'
          : 'Sua sessão expirou. Entre novamente.',
      );
      // Os guards levam para /entrar.
      queryClient.setQueryData(authKeys.me(), null);
    };

    socket.on('connect', onConnect);
    socket.on('notification:new', onNotification);
    socket.on('notification:unread-count', onUnreadCount);
    socket.on('task:updated', onTaskUpdated);
    socket.on('product:changed', onProductChanged);
    socket.on('session:revoked', onSessionRevoked);

    return () => {
      socket.off('connect', onConnect);
      socket.off('notification:new', onNotification);
      socket.off('notification:unread-count', onUnreadCount);
      socket.off('task:updated', onTaskUpdated);
      socket.off('product:changed', onProductChanged);
      socket.off('session:revoked', onSessionRevoked);
      disconnectSocket();
    };
  }, [queryClient, userId]);

  return children;
}

import { Bell, BellOff } from 'lucide-react';
import { Link } from 'react-router';

import {
  Button,
  buttonVariants,
  EmptyState,
  ErrorState,
  IconButton,
  Popover,
  Skeleton,
  toast,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadCount,
} from '../hooks/use-notifications';

import { NotificationItem } from './notification-item';

const POPOVER_LIMIT = 10;

function BellPanel({ close }: { close: () => void }) {
  const notifications = useNotifications({ page: 1, pageSize: POPOVER_LIMIT });
  const unread = useUnreadCount();
  const markAll = useMarkAllNotificationsRead();

  return (
    <div className='grid'>
      <div className='flex items-center justify-between gap-3 border-b border-ink/[0.07] px-4 py-3'>
        <h2 className='text-sm font-semibold text-fg'>Notificações</h2>
        <Button
          variant='ghost'
          size='sm'
          disabled={!unread.data}
          loading={markAll.isPending}
          onClick={() =>
            markAll.mutate(undefined, {
              onError: (error) => toast.error('Não foi possível marcar', errorMessage(error)),
            })
          }
        >
          Marcar todas como lidas
        </Button>
      </div>

      <div className='max-h-[min(26rem,60dvh)] overflow-y-auto p-1.5'>
        {notifications.isPending ? (
          <div aria-busy className='grid gap-2 p-2'>
            <span className='sr-only'>Carregando notificações</span>
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className='h-14 w-full rounded-2xl' />
            ))}
          </div>
        ) : notifications.isError ? (
          <ErrorState
            className='py-6'
            description={notifications.error.message}
            onRetry={() => void notifications.refetch()}
            retrying={notifications.isFetching}
          />
        ) : notifications.data.data.length === 0 ? (
          <EmptyState
            className='py-8'
            icon={<BellOff />}
            title='Nenhuma notificação'
            description='Avisamos aqui quando suas tarefas terminarem.'
          />
        ) : (
          <ul className='grid gap-0.5'>
            {notifications.data.data.map((notification) => (
              <li key={notification.id}>
                <NotificationItem notification={notification} onNavigate={close} compact />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='border-t border-ink/[0.07] p-2'>
        <Link
          to='/notificacoes'
          onClick={close}
          className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'w-full' })}
        >
          Ver todas
        </Link>
      </div>
    </div>
  );
}

/** §21.2 — sino da topbar com o contador de não lidas (atualizado em tempo real pelo socket). */
export function NotificationBell() {
  const unread = useUnreadCount();
  const count = unread.data ?? 0;
  const label =
    count === 0
      ? 'Notificações'
      : `Notificações (${count} ${count === 1 ? 'não lida' : 'não lidas'})`;

  return (
    <Popover
      label='Notificações'
      // < 640 px o sino não fica na borda da tela: o painel se prende à viewport, abaixo da topbar.
      className='max-sm:fixed max-sm:inset-x-4 max-sm:top-16 max-sm:w-auto'
      trigger={(props) => (
        <span className='relative inline-flex'>
          <IconButton {...props} label={label}>
            <Bell />
          </IconButton>
          {count > 0 && (
            <span
              aria-hidden
              className='pointer-events-none absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-400 px-1 text-[11px] font-semibold text-primary-foreground ring-2 ring-surface'
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </span>
      )}
    >
      {(close) => <BellPanel close={close} />}
    </Popover>
  );
}

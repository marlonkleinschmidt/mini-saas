import { BellOff } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  Pagination,
  Tabs,
  toast,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { NotificationItem } from '../components/notification-item';
import {
  useMarkAllNotificationsRead,
  useNotifications,
  useUnreadCount,
} from '../hooks/use-notifications';

type ReadFilter = 'todas' | 'nao-lidas' | 'lidas';

const UNREAD_PARAM: Record<ReadFilter, 'true' | 'false' | undefined> = {
  todas: undefined,
  'nao-lidas': 'true',
  lidas: 'false',
};

const EMPTY_TITLES: Record<ReadFilter, string> = {
  todas: 'Nenhuma notificação',
  'nao-lidas': 'Tudo em dia',
  lidas: 'Nenhuma notificação lida',
};

function NotificationList({ filter }: { filter: ReadFilter }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const unread = UNREAD_PARAM[filter];
  const notifications = useNotifications({ page, pageSize, ...(unread && { unread }) });

  if (notifications.isPending) return <PageSkeleton rows={5} />;
  if (notifications.isError) {
    return (
      <ErrorState
        description={notifications.error.message}
        onRetry={() => void notifications.refetch()}
        retrying={notifications.isFetching}
      />
    );
  }
  if (notifications.data.data.length === 0) {
    return (
      <EmptyState
        icon={<BellOff />}
        title={EMPTY_TITLES[filter]}
        description='Avisamos aqui quando suas tarefas em segundo plano terminarem.'
      />
    );
  }
  return (
    <div className={notifications.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}>
      <Card className='p-1.5 sm:p-2'>
        <ul className='grid gap-0.5'>
          {notifications.data.data.map((notification) => (
            <li key={notification.id}>
              <NotificationItem notification={notification} />
            </li>
          ))}
        </ul>
      </Card>
      <Pagination
        className='mt-5'
        page={notifications.data.meta.page}
        totalPages={notifications.data.meta.totalPages}
        total={notifications.data.meta.total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}

/** §21.3 — central de notificações com filtro lidas/não lidas e paginação. */
export function NotificationsPage() {
  const [filter, setFilter] = useState<ReadFilter>('todas');
  const unreadCount = useUnreadCount();
  const markAll = useMarkAllNotificationsRead();

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Central'
        title='Notificações'
        description='Avisos das suas tarefas em segundo plano e da sua conta.'
        actions={
          <Button
            variant='secondary'
            disabled={!unreadCount.data}
            loading={markAll.isPending}
            onClick={() =>
              markAll.mutate(undefined, {
                onSuccess: () => toast.success('Notificações marcadas como lidas'),
                onError: (error) => toast.error('Não foi possível marcar', errorMessage(error)),
              })
            }
          >
            Marcar todas como lidas
          </Button>
        }
      />
      <Tabs
        label='Filtrar notificações'
        value={filter}
        onValueChange={setFilter}
        items={[
          { value: 'todas', label: 'Todas', content: <NotificationList filter='todas' /> },
          {
            value: 'nao-lidas',
            label: 'Não lidas',
            ...(unreadCount.data !== undefined && { count: unreadCount.data }),
            content: <NotificationList filter='nao-lidas' />,
          },
          { value: 'lidas', label: 'Lidas', content: <NotificationList filter='lidas' /> },
        ]}
      />
    </div>
  );
}

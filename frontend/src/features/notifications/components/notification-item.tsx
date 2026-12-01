import { Bell, CircleCheck, TriangleAlert, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router';

import { cn } from '../../../lib/cn';
import { formatDateTime, formatRelative } from '../../../lib/format';
import { useMarkNotificationRead } from '../hooks/use-notifications';

import type { NotificationDTO, NotificationType } from '@mini-saas/shared';

const TYPE_STYLES: Record<NotificationType, { icon: typeof Bell; tile: string }> = {
  'task.completed': { icon: CircleCheck, tile: 'bg-brand-400/15 text-brand-300 ring-brand-400/30' },
  'task.failed': { icon: TriangleAlert, tile: 'bg-danger/10 text-danger ring-danger/30' },
  'invitation.accepted': { icon: UserPlus, tile: 'bg-white/[0.06] text-white/80 ring-white/15' },
  system: { icon: Bell, tile: 'bg-white/[0.06] text-white/80 ring-white/15' },
};

interface NotificationItemProps {
  notification: NotificationDTO;
  /** Chamado após o clique (ex.: fechar o popover). */
  onNavigate?: () => void;
  compact?: boolean;
}

/** §21.3 — clique marca como lida e navega para o `link`. */
export function NotificationItem({
  notification,
  onNavigate,
  compact = false,
}: NotificationItemProps) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationRead();
  const unread = notification.readAt === null;
  const { icon: Icon, tile } = TYPE_STYLES[notification.type];

  function onClick() {
    if (unread) markRead.mutate(notification.id);
    onNavigate?.();
    if (notification.link) void navigate(notification.link);
  }

  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-2xl text-left transition-colors outline-none hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-focus',
        compact ? 'px-3 py-2.5' : 'px-4 py-3.5',
      )}
    >
      <span
        aria-hidden
        className={cn('flex size-8 shrink-0 items-center justify-center rounded-xl ring-1', tile)}
      >
        <Icon className='size-4' />
      </span>
      <span className='min-w-0 flex-1'>
        <span
          className={cn(
            'block text-[13px] leading-snug',
            unread ? 'font-semibold text-fg' : 'font-medium text-white/75',
          )}
        >
          {notification.title}
        </span>
        {notification.body && (
          <span
            className={cn(
              'mt-0.5 block text-xs leading-relaxed text-fg-muted',
              compact && 'line-clamp-2',
            )}
          >
            {notification.body}
          </span>
        )}
        <time
          dateTime={notification.createdAt}
          title={formatDateTime(notification.createdAt)}
          className='mt-1 block text-xs text-fg-muted'
        >
          {formatRelative(notification.createdAt)}
        </time>
      </span>
      {unread && (
        <span className='mt-1.5 flex shrink-0 items-center'>
          <span aria-hidden className='size-2 rounded-full bg-brand-400' />
          <span className='sr-only'>Não lida</span>
        </span>
      )}
    </button>
  );
}

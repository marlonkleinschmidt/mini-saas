import { X } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

import { useModalDialog } from './dialog';
import { IconButton } from './icon-button';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Esconde o título visualmente (continua como nome acessível). */
  hideTitle?: boolean;
  side?: 'left' | 'right';
  /** Conteúdo ao lado do botão fechar (ex.: logo). */
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Painel lateral modal (sidebar no mobile, lista de conversas) sobre `<dialog>` nativo. */
export function Drawer({
  open,
  onClose,
  title,
  hideTitle = false,
  side = 'left',
  header,
  children,
  className,
}: DrawerProps) {
  const { ref, dialogProps } = useModalDialog(open, onClose);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...dialogProps}
      className={cn(
        'fixed inset-y-0 m-0 h-dvh max-h-none w-[min(20rem,85vw)] max-w-none overflow-visible bg-transparent p-0 text-fg',
        side === 'left' ? 'left-0' : 'right-0 left-auto',
      )}
    >
      {open && (
        <div
          className={cn(
            'flex h-full flex-col border-white/10 bg-night-900/95 shadow-panel backdrop-blur-xl transition-transform duration-400 ease-expressive',
            side === 'left'
              ? 'border-r starting:-translate-x-full'
              : 'border-l starting:translate-x-full',
            className,
          )}
        >
          <div className='flex items-center justify-between gap-3 px-4 pt-4 pb-2'>
            <h2
              id={titleId}
              className={cn('text-[15px] font-semibold text-fg', hideTitle && 'sr-only')}
            >
              {title}
            </h2>
            {header}
            <IconButton label='Fechar menu' variant='ghost' className='ml-auto' onClick={onClose}>
              <X />
            </IconButton>
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto'>{children}</div>
        </div>
      )}
    </dialog>
  );
}

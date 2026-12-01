import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from 'react';

import { cn } from '../../lib/cn';

import { IconButton } from './icon-button';

/**
 * Liga um `<dialog>` nativo a um estado `open`. `showModal()` dá o focus trap (o resto da página
 * fica inerte), a camada superior e o `Esc`; o foco volta ao elemento de origem ao fechar.
 */
export function useModalDialog(
  open: boolean,
  onClose: () => void,
): {
  ref: RefObject<HTMLDialogElement | null>;
  dialogProps: {
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
    onClick: (event: MouseEvent<HTMLDialogElement>) => void;
  };
} {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Desmontar aberto (ex.: troca de rota) não pode deixar a página inerte.
  useEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  return {
    ref,
    dialogProps: {
      // `Esc`: o estado é a fonte da verdade, então o fechamento passa pelo `onClose`.
      onCancel: (event) => {
        event.preventDefault();
        onClose();
      },
      // Clique no backdrop (o próprio <dialog>, fora do conteúdo).
      onClick: (event) => {
        if (event.target === event.currentTarget) onClose();
      },
    },
  };
}

const sizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' } as const;

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Ações (alinhadas à direita; empilham no mobile). */
  footer?: ReactNode;
  size?: keyof typeof sizes;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: DialogProps) {
  const { ref, dialogProps } = useModalDialog(open, onClose);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      {...dialogProps}
      className={cn(
        'm-auto w-[calc(100%-2rem)] overflow-visible bg-transparent p-0 text-fg backdrop:transition-opacity',
        sizes[size],
      )}
    >
      {open && (
        <div
          className={cn(
            'max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-white/10 bg-night-900/95 shadow-panel backdrop-blur-xl transition-all duration-400 ease-expressive starting:scale-95 starting:opacity-0',
            className,
          )}
        >
          <div className='flex items-start justify-between gap-4 px-6 pt-6'>
            <div className='min-w-0'>
              <h2
                id={titleId}
                className='text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg'
              >
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className='mt-2 text-[13.5px] leading-relaxed text-fg-muted'>
                  {description}
                </p>
              )}
            </div>
            <IconButton label='Fechar' variant='ghost' className='-mt-1 -mr-2' onClick={onClose}>
              <X />
            </IconButton>
          </div>
          {children && <div className='px-6 pt-5'>{children}</div>}
          {footer ? (
            <div className='flex flex-col-reverse gap-3 p-6 sm:flex-row sm:justify-end'>
              {footer}
            </div>
          ) : (
            <div className='pb-6' />
          )}
        </div>
      )}
    </dialog>
  );
}

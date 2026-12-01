import { useCallback, useId, useRef, useState, type ReactNode, type Ref } from 'react';

import { cn } from '../../lib/cn';

import { useDismiss } from './use-dismiss';

export interface PopoverTriggerProps {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  'aria-expanded': boolean;
  'aria-controls': string;
  'aria-haspopup': 'dialog';
}

export interface PopoverProps {
  /** Renderiza o gatilho com as props de acessibilidade (ex.: `<IconButton {...props} />`). */
  trigger: (props: PopoverTriggerProps) => ReactNode;
  /** Conteúdo; recebe `close` para links/ações que fecham o painel. */
  children: (close: () => void) => ReactNode;
  /** Nome acessível do painel. */
  label: string;
  align?: 'start' | 'end';
  className?: string;
}

/** Painel flutuante não modal ancorado no gatilho (ex.: notificações). */
export function Popover({ trigger, children, label, align = 'end', className }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, containerRef, triggerRef);

  return (
    <div ref={containerRef} className='relative inline-flex'>
      {trigger({
        ref: triggerRef,
        onClick: () => setOpen((value) => !value),
        'aria-expanded': open,
        'aria-controls': panelId,
        'aria-haspopup': 'dialog',
      })}
      <div
        id={panelId}
        role='dialog'
        aria-label={label}
        hidden={!open}
        className={cn(
          'absolute top-full z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-white/10 bg-night-900/95 shadow-float backdrop-blur-xl',
          align === 'end' ? 'right-0' : 'left-0',
          className,
        )}
      >
        {open && children(close)}
      </div>
    </div>
  );
}

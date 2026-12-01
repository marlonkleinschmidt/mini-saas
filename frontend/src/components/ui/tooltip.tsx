import { cloneElement, useId, useState, type ReactElement, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface TooltipProps {
  content: ReactNode;
  /** Elemento focável que recebe `aria-describedby`. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * Dica no hover e no foco, dispensável com `Esc` (WCAG 1.4.13). Para explicar uma ação
 * indisponível, use `aria-disabled` no botão (um `disabled` nativo não recebe foco).
 */
export function Tooltip({ content, children, side = 'top', className }: TooltipProps) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const visible = (hovered || focused) && !dismissed;

  return (
    <span
      className='relative inline-flex'
      onMouseEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => {
        setFocused(true);
        setDismissed(false);
      }}
      onBlur={() => setFocused(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && visible) setDismissed(true);
      }}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        role='tooltip'
        className={cn(
          'pointer-events-none absolute left-1/2 z-50 w-max max-w-64 -translate-x-1/2 rounded-xl border border-white/10 bg-night-900/95 px-3 py-2 text-xs leading-snug text-white/85 shadow-float backdrop-blur-md transition-opacity duration-150',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          visible ? 'opacity-100' : 'invisible opacity-0',
          className,
        )}
      >
        {content}
      </span>
    </span>
  );
}

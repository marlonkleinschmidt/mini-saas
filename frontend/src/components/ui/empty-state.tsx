import { cn } from '../../lib/cn';

import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** CTA (ex.: "Cadastrar produto") ou "Limpar filtros". */
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-3xl border border-dashed border-white/10 px-6 py-14 text-center',
        className,
      )}
    >
      {icon && (
        <span
          aria-hidden
          className='flex size-12 items-center justify-center rounded-2xl bg-brand-400/10 text-brand-400 ring-1 ring-brand-400/20 [&_svg]:size-5'
        >
          {icon}
        </span>
      )}
      <h2 className='mt-5 text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg'>
        {title}
      </h2>
      {description && (
        <p className='mt-2 max-w-md text-[13.5px] leading-relaxed text-fg-muted'>{description}</p>
      )}
      {action && <div className='mt-6 flex flex-wrap justify-center gap-3'>{action}</div>}
    </div>
  );
}

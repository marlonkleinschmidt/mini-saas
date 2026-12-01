import { cn } from '../../lib/cn';

import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  /** Eyebrow do DS (caixa alta, tracking largo, brand-400/80). */
  eyebrow?: string;
  description?: ReactNode;
  /** Botões de ação (empilham no mobile). */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6',
        className,
      )}
    >
      <div className='min-w-0'>
        {eyebrow && (
          <p className='mb-2 text-[11px] font-semibold tracking-[0.28em] text-brand-400 uppercase'>
            {eyebrow}
          </p>
        )}
        <h1 className='text-[26px] leading-[1.15] font-bold tracking-[-0.03em] text-fg sm:text-[30px]'>
          {title}
        </h1>
        {description && (
          <p className='mt-2 text-[15px] leading-relaxed text-fg-muted'>{description}</p>
        )}
      </div>
      {actions && <div className='flex flex-wrap items-center gap-3'>{actions}</div>}
    </header>
  );
}

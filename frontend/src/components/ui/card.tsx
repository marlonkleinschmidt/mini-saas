import { cn } from '../../lib/cn';

import type { ComponentProps } from 'react';

// Famílias de card do DS (§6 "Cards"): `panel` = painel translúcido (white/[0.02], borda /[0.07]),
// `surface` = item compacto (night-900/70, rounded-2xl), `feature` = destaque brand (rounded-3xl).
const variants = {
  panel: 'rounded-2xl border border-white/[0.07] bg-white/[0.02]',
  surface: 'rounded-2xl border border-white/[0.06] bg-night-900/70',
  feature:
    'rounded-3xl border border-brand-400/[0.14] bg-night-800/70 bg-[linear-gradient(145deg,rgba(0,150,137,0.1)_0%,rgba(0,150,137,0.03)_46%,transparent_100%)]',
} as const;

export interface CardProps extends ComponentProps<'div'> {
  variant?: keyof typeof variants;
  /** Hover do DS: elevação + borda brand (para cards clicáveis). */
  interactive?: boolean;
}

export function Card({ variant = 'panel', interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        variants[variant],
        interactive &&
          'transition-all duration-500 ease-card hover:-translate-y-0.5 hover:border-brand-400/25 hover:bg-night-850 hover:shadow-card-hover',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-start justify-between gap-3 p-5 pb-0', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn(
        'text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg',
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-[13.5px] leading-relaxed text-fg-muted', className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] p-5',
        className,
      )}
      {...props}
    />
  );
}

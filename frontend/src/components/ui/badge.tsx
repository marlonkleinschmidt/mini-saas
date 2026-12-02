import { cn } from '../../lib/cn';

import type { ComponentProps } from 'react';

// §6.2 do DS — selo sólido, selo outline em caixa alta e tag neutra; estados de sucesso/ativo
// usam a escala brand (§2.2). `danger`/`warning` seguem D-22.
const variants = {
  solid: 'bg-brand-400 font-semibold text-primary-foreground',
  brand: 'bg-brand-400/15 font-medium text-accent ring-1 ring-brand-400/25',
  neutral: 'bg-ink/[0.04] font-medium text-ink/60 ring-1 ring-ink/[0.06]',
  outline: 'border border-ink/12 font-semibold tracking-[0.14em] text-ink/60 uppercase',
  warning: 'bg-warning/10 font-medium text-warning ring-1 ring-warning/25',
  danger: 'bg-danger/10 font-medium text-danger ring-1 ring-danger/25',
} as const;

export type BadgeVariant = keyof typeof variants;

export interface BadgeProps extends ComponentProps<'span'> {
  variant?: BadgeVariant;
  /** Ponto colorido antes do texto (status). */
  dot?: boolean;
}

export function Badge({
  variant = 'neutral',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] leading-none whitespace-nowrap',
        variant === 'outline' && 'text-[10px]',
        variants[variant],
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden className='size-1.5 rounded-full bg-current' />}
      {children}
    </span>
  );
}

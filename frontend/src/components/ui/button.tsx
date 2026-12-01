import { cn } from '../../lib/cn';

import { Spinner } from './spinner';

import type { ComponentProps } from 'react';

// §6.1 do DS: pílula, transition-all 300 ms, foco ring brand-400 com offset night-950 e
// active:scale-[0.98]. Disabled/loading e danger não existem no DS: usam opacidade e o tom de estado.
const base =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-all duration-300 outline-none select-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-busy:pointer-events-none [&_svg]:shrink-0';

const variants = {
  primary:
    'bg-primary text-primary-foreground shadow-primary-rest hover:bg-primary-hover hover:shadow-primary',
  secondary:
    'border border-white/15 bg-white/[0.03] text-fg backdrop-blur-sm hover:border-brand-400/60 hover:bg-white/[0.07] hover:text-brand-200',
  ghost: 'text-fg-muted hover:bg-white/5 hover:text-fg',
  danger:
    'border border-danger/40 bg-danger/10 text-danger hover:border-danger/70 hover:bg-danger/15',
} as const;

// Alvos de toque ≥ 44 px (§21.4): `sm` cresce para h-11 em ponteiros grossos.
const sizes = {
  sm: 'h-9 px-4 text-[13px] pointer-coarse:h-11',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[15px] sm:h-[52px] sm:px-7',
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

interface ButtonVariantOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/** Classes do botão para outros elementos (ex.: `<Link className={buttonVariants()}>`). */
export function buttonVariants({
  variant = 'primary',
  size = 'md',
  className,
}: ButtonVariantOptions = {}): string {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps
  extends ComponentProps<'button'>, Omit<ButtonVariantOptions, 'className'> {
  /** Mostra spinner, marca `aria-busy` e bloqueia cliques (o texto continua visível). */
  loading?: boolean;
}

export function Button({
  variant,
  size,
  loading = false,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      className={buttonVariants({ variant, size, className })}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

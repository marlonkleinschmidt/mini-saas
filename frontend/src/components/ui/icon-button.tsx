import { cn } from '../../lib/cn';

import { Spinner } from './spinner';

import type { ComponentProps } from 'react';

// §6.1 do DS — "Botões de ícone": circular h-9 w-9 com borda white/10. Em ponteiros grossos cresce
// para 44 px (§21.4).
const variants = {
  outline: 'border border-white/10 text-white/80 hover:bg-white/5 hover:text-fg',
  ghost: 'text-fg-muted hover:bg-white/5 hover:text-fg',
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover hover:shadow-primary-sm',
} as const;

export interface IconButtonProps extends ComponentProps<'button'> {
  /** Nome acessível obrigatório: o botão só tem ícone. */
  label: string;
  variant?: keyof typeof variants;
  loading?: boolean;
}

export function IconButton({
  label,
  variant = 'outline',
  loading = false,
  className,
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 pointer-coarse:size-11 [&_svg]:size-4',
        variants[variant],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

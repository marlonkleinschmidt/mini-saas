import { CircleCheck, Info, TriangleAlert } from 'lucide-react';

import { cn } from '../../lib/cn';

import type { ReactNode } from 'react';

// Mesma composição do ErrorState/Toast (tile de ícone + texto), em linha, para mensagens de
// formulário (erro geral do backend) e confirmações.
const variants = {
  danger: {
    box: 'border-danger/25 bg-danger/[0.06]',
    icon: <TriangleAlert />,
    tile: 'text-danger',
  },
  success: {
    box: 'border-brand-400/25 bg-brand-400/[0.06]',
    icon: <CircleCheck />,
    tile: 'text-brand-300',
  },
  info: { box: 'border-white/10 bg-white/[0.03]', icon: <Info />, tile: 'text-white/80' },
} as const;

export interface AlertProps {
  variant?: keyof typeof variants;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Alert({ variant = 'danger', title, children, className }: AlertProps) {
  const style = variants[variant];
  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-2xl border px-4 py-3', style.box, className)}
    >
      <span aria-hidden className={cn('mt-0.5 shrink-0 [&_svg]:size-4', style.tile)}>
        {style.icon}
      </span>
      <div className='min-w-0 text-[13.5px] leading-relaxed text-white/85'>
        {title && <p className='font-semibold text-fg'>{title}</p>}
        {children}
      </div>
    </div>
  );
}

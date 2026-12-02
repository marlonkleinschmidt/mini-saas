import { useId, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

/** `role="switch"` com estado em `aria-checked`; ativo em brand-400 (estado "ativo" do DS). */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  className,
}: SwitchProps) {
  const id = useId();
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
      <div className='grid gap-0.5'>
        <span id={`${id}-label`} className='text-sm text-ink/85'>
          {label}
        </span>
        {description && (
          <span id={`${id}-description`} className='text-xs leading-relaxed text-fg-muted'>
            {description}
          </span>
        )}
      </div>
      <button
        type='button'
        role='switch'
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-description` : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-300 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-brand-400' : 'bg-ink/10 ring-1 ring-ink/15',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'inline-block size-[18px] rounded-full transition-transform duration-300 ease-expressive',
            // Exceção da §22.4: o botão desligado é branco nos dois temas; no claro ganha borda
            // ink/15 para não sumir sobre o trilho claro.
            checked
              ? 'translate-x-[23px] bg-primary-foreground'
              : 'translate-x-[3px] bg-white/80 light:ring-1 light:ring-ink/15',
          )}
        />
      </button>
    </div>
  );
}

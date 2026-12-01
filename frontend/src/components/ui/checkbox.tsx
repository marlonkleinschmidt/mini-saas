import { useId, type ComponentProps, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
}

/** Checkbox nativo (teclado/leitor de tela do navegador); a linha inteira é o alvo de toque. */
export function Checkbox({ label, description, className, id, ...props }: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-description` : undefined;
  return (
    <div className={cn('flex min-h-11 items-start gap-3 py-2.5', className)}>
      <input
        id={inputId}
        type='checkbox'
        aria-describedby={descriptionId}
        className='mt-0.5 size-4 shrink-0 cursor-pointer accent-brand-400 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50'
        {...props}
      />
      <div className='grid gap-0.5'>
        <label htmlFor={inputId} className='cursor-pointer text-sm leading-snug text-white/85'>
          {label}
        </label>
        {description && (
          <p id={descriptionId} className='text-xs leading-relaxed text-fg-muted'>
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

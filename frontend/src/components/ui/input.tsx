import { cn } from '../../lib/cn';

import { controlClasses } from './control-styles';
import { useFormFieldControl } from './form-field';

import type { ComponentProps, ReactNode } from 'react';

export interface InputProps extends ComponentProps<'input'> {
  /** Ícone decorativo à esquerda (ex.: lupa). */
  leadingIcon?: ReactNode;
  /** Elemento à direita (ex.: botão mostrar senha). */
  trailing?: ReactNode;
}

export function Input({ className, leadingIcon, trailing, ...props }: InputProps) {
  const fieldProps = useFormFieldControl(props);
  const input = (
    <input
      {...props}
      {...fieldProps}
      className={cn(
        controlClasses,
        'h-11',
        leadingIcon && 'pl-10',
        trailing && 'pr-12',
        !leadingIcon && !trailing && className,
      )}
    />
  );
  if (!leadingIcon && !trailing) return input;
  return (
    <div className={cn('relative', className)}>
      {leadingIcon && (
        <span
          aria-hidden
          className='pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-white/50 [&_svg]:size-4'
        >
          {leadingIcon}
        </span>
      )}
      {input}
      {trailing && (
        <span className='absolute top-1/2 right-1 flex -translate-y-1/2 items-center'>
          {trailing}
        </span>
      )}
    </div>
  );
}

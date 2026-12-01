import { ChevronDown } from 'lucide-react';

import { cn } from '../../lib/cn';

import { controlClasses } from './control-styles';
import { useFormFieldControl } from './form-field';

import type { ComponentProps } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<ComponentProps<'select'>, 'children'> {
  options: SelectOption[];
  /** Primeira opção vazia (ex.: "Todas as categorias"). */
  placeholder?: string;
}

/** `<select>` nativo (teclado e leitores de tela do navegador) com o visual do gatilho do DS. */
export function Select({ options, placeholder, className, ...props }: SelectProps) {
  const fieldProps = useFormFieldControl(props);
  return (
    <div className={cn('relative', className)}>
      <select
        {...props}
        {...fieldProps}
        className={cn(controlClasses, 'h-11 cursor-pointer appearance-none pr-10')}
      >
        {placeholder !== undefined && <option value=''>{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className='pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-white/60'
      />
    </div>
  );
}

import { cn } from '../../lib/cn';

import { controlClasses } from './control-styles';
import { useFormFieldControl } from './form-field';

import type { ComponentProps } from 'react';

export function Textarea({ className, rows = 4, ...props }: ComponentProps<'textarea'>) {
  const fieldProps = useFormFieldControl(props);
  return (
    <textarea
      rows={rows}
      {...props}
      {...fieldProps}
      className={cn(controlClasses, 'min-h-24 py-3 leading-relaxed', className)}
    />
  );
}

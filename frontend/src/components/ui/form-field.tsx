import { createContext, useContext, useId, type AriaAttributes, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

interface FormFieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FormFieldContext = createContext<FormFieldContextValue | null>(null);

/** Usado pelos controles (`Input`, `Select`...) para herdar id, aria-describedby e invalid. */
export function useFormFieldControl(props: {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: AriaAttributes['aria-invalid'];
  required?: boolean;
}) {
  const field = useContext(FormFieldContext);
  const describedBy = [field?.describedBy, props['aria-describedby']].filter(Boolean).join(' ');
  return {
    id: props.id ?? field?.id,
    'aria-describedby': describedBy || undefined,
    'aria-invalid': props['aria-invalid'] ?? (field?.invalid || undefined),
    required: props.required ?? field?.required,
  };
}

export interface FormFieldProps {
  label: ReactNode;
  /** Erro do Zod (cliente) ou do `details` do backend. */
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  /** Oculta o rótulo visualmente (continua acessível). */
  hideLabel?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
}

/** Label visível + controle + dica/erro ligados por `aria-describedby` (§21.3). */
export function FormField({
  label,
  error,
  hint,
  required = false,
  hideLabel = false,
  id,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <FormFieldContext.Provider
      value={{ id: controlId, describedBy, invalid: Boolean(error), required }}
    >
      <div className={cn('grid content-start gap-2', className)}>
        <label
          htmlFor={controlId}
          className={cn('text-sm font-medium text-white/80', hideLabel && 'sr-only')}
        >
          {label}
          {required && (
            <span aria-hidden className='ml-0.5 text-brand-300'>
              *
            </span>
          )}
        </label>
        {children}
        {hint && !error && (
          <p id={hintId} className='text-xs leading-relaxed text-fg-muted'>
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} className='text-xs leading-relaxed font-medium text-danger'>
            {error}
          </p>
        )}
      </div>
    </FormFieldContext.Provider>
  );
}

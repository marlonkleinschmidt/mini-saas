import { formatBRL } from '../../lib/format';

import { Input, type InputProps } from './input';

// Até R$ 99.999.999,99 (11 dígitos): mantém o valor como inteiro seguro.
const MAX_DIGITS = 11;

export interface PriceInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type'> {
  /** Valor em centavos (D-08); `null` = vazio. */
  value: number | null;
  onValueChange: (cents: number | null) => void;
}

/** Máscara BRL "da direita para a esquerda": digitar 1, 2, 9, 9, 0 mostra R$ 129,90 (12990). */
export function PriceInput({ value, onValueChange, ...props }: PriceInputProps) {
  return (
    <Input
      {...props}
      type='text'
      inputMode='numeric'
      autoComplete='off'
      value={value === null ? '' : formatBRL(value)}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '');
        if (!digits) {
          onValueChange(null);
          return;
        }
        onValueChange(Number(digits.replace(/^0+/, '').slice(0, MAX_DIGITS) || '0'));
      }}
    />
  );
}

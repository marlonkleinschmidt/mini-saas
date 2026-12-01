import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { cn } from '../../lib/cn';

import { controlClasses } from './control-styles';
import { useFormFieldControl } from './form-field';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Texto secundário à direita (ex.: contagem de produtos). */
  hint?: string;
}

export interface ComboboxProps {
  value: string;
  /** Recebe o texto digitado (valor livre) ou o `value` da opção escolhida. */
  onValueChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  disabled?: boolean;
  maxLength?: number;
  id?: string;
  className?: string;
  'aria-describedby'?: string;
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Autocomplete com valor livre (padrão combobox ARIA 1.2: lista + `aria-activedescendant`). */
export function Combobox({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  maxLength,
  className,
  ...props
}: ComboboxProps) {
  const fieldProps = useFormFieldControl(props);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);

  const filtered = useMemo(() => {
    const query = normalize(value.trim());
    return query ? options.filter((option) => normalize(option.label).includes(query)) : options;
  }, [options, value]);

  const expanded = open && filtered.length > 0;
  const optionId = (index: number) => `${listId}-option-${index}`;

  function select(option: ComboboxOption) {
    onValueChange(option.value);
    setOpen(false);
    setActiveIndex(-1);
  }

  function moveActive(delta: number) {
    if (!filtered.length) return;
    setOpen(true);
    const next = (activeIndex + delta + filtered.length) % filtered.length;
    setActiveIndex(next);
    listRef.current
      ?.querySelector(`#${CSS.escape(optionId(next))}`)
      ?.scrollIntoView({ block: 'nearest' });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveActive(-1);
        break;
      case 'Enter': {
        const option = expanded ? filtered[activeIndex] : undefined;
        if (option) {
          event.preventDefault();
          select(option);
        }
        break;
      }
      case 'Escape':
        if (expanded) {
          event.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
        }
        break;
    }
  }

  return (
    <div className={cn('relative', className)}>
      <input
        {...fieldProps}
        type='text'
        role='combobox'
        autoComplete='off'
        aria-autocomplete='list'
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className={cn(controlClasses, 'h-11')}
      />
      <ul
        ref={listRef}
        id={listId}
        role='listbox'
        hidden={!expanded}
        className='absolute inset-x-0 top-full z-40 mt-2 max-h-60 overflow-auto rounded-2xl border border-white/10 bg-night-900/95 p-1.5 shadow-float backdrop-blur-xl'
      >
        {filtered.map((option, index) => (
          <li
            key={option.value}
            id={optionId(index)}
            role='option'
            aria-selected={option.value === value}
            // `mousedown` evita o blur do input antes da seleção.
            onMouseDown={(event) => {
              event.preventDefault();
              select(option);
            }}
            onMouseEnter={() => setActiveIndex(index)}
            className={cn(
              'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-sm text-white/80',
              index === activeIndex && 'bg-white/5 text-fg',
              option.value === value && 'text-brand-300',
            )}
          >
            <span className='truncate'>{option.label}</span>
            {option.hint && <span className='shrink-0 text-xs text-fg-muted'>{option.hint}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

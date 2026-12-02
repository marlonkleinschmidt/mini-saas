import { Check } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';

import { cn } from '../../lib/cn';

import { useDismiss } from './use-dismiss';

export interface DropdownItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  /** Ação destrutiva (ex.: Sair, Excluir). */
  danger?: boolean;
  /**
   * Item de escolha única (ex.: tema): com valor definido vira `menuitemradio` com `aria-checked`
   * e mostra o ícone `Check` quando marcado.
   */
  checked?: boolean;
}

export interface DropdownTriggerProps {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  'aria-expanded': boolean;
  'aria-controls': string;
  'aria-haspopup': 'menu';
}

export interface DropdownProps {
  trigger: (props: DropdownTriggerProps) => ReactNode;
  items: DropdownItem[];
  /** Conteúdo fixo acima dos itens (ex.: nome, empresa e papel no menu do usuário). */
  header?: ReactNode;
  label: string;
  align?: 'start' | 'end';
  className?: string;
}

/** Menu (`role="menu"`) navegável por setas, Home/End e `Esc`; Tab fecha o menu. */
export function Dropdown({
  trigger,
  items,
  header,
  label,
  align = 'end',
  className,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, containerRef, triggerRef);

  const enabled = items.flatMap((item, index) => (item.disabled ? [] : [index]));

  useEffect(() => {
    if (open) itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  function openAt(position: 'first' | 'last') {
    // Num menu de escolha única o foco abre na opção marcada.
    const checked = enabled.find((index) => items[index]?.checked);
    const index = position === 'first' ? (checked ?? enabled[0]) : enabled.at(-1);
    if (index === undefined) return;
    setFocusIndex(index);
    setOpen(true);
  }

  function move(delta: number) {
    const current = enabled.indexOf(focusIndex);
    const next = enabled[(current + delta + enabled.length) % enabled.length];
    if (next !== undefined) setFocusIndex(next);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Home':
        event.preventDefault();
        setFocusIndex(enabled[0] ?? 0);
        break;
      case 'End':
        event.preventDefault();
        setFocusIndex(enabled.at(-1) ?? 0);
        break;
      case 'Tab':
        close();
        break;
    }
  }

  return (
    <div ref={containerRef} className='relative inline-flex'>
      {trigger({
        ref: triggerRef,
        onClick: () => (open ? close() : openAt('first')),
        onKeyDown: (event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            openAt(event.key === 'ArrowDown' ? 'first' : 'last');
          }
        },
        'aria-expanded': open,
        'aria-controls': menuId,
        'aria-haspopup': 'menu',
      })}
      <div
        hidden={!open}
        className={cn(
          'absolute top-full z-40 mt-2 min-w-56 rounded-2xl border border-ink/10 bg-surface/95 p-1.5 shadow-float backdrop-blur-xl',
          align === 'end' ? 'right-0' : 'left-0',
          className,
        )}
      >
        {header && <div className='mb-1 border-b border-ink/[0.08] px-3 pt-2 pb-3'>{header}</div>}
        <div id={menuId} role='menu' aria-label={label} onKeyDown={onMenuKeyDown}>
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={(element) => {
                itemRefs.current[index] = element;
              }}
              type='button'
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              tabIndex={index === focusIndex ? 0 : -1}
              disabled={item.disabled}
              onClick={() => {
                close();
                triggerRef.current?.focus();
                item.onSelect();
              }}
              className={cn(
                'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
                item.danger
                  ? 'text-danger hover:bg-danger/10 focus-visible:bg-danger/10'
                  : 'text-ink/80 hover:bg-ink/5 hover:text-fg focus-visible:bg-ink/5 focus-visible:text-fg',
              )}
            >
              {item.icon}
              {item.label}
              {item.checked && <Check aria-hidden className='ml-auto text-accent' />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

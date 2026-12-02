import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  /** Contador opcional ao lado do rótulo. */
  count?: number;
  content: ReactNode;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Nome acessível da lista de abas. */
  label: string;
  className?: string;
}

/** Abas segmentadas do DS (§3.4) com o padrão ARIA tabs: setas/Home/End trocam de aba. */
export function Tabs<T extends string>({
  items,
  value,
  onValueChange,
  label,
  className,
}: TabsProps<T>) {
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  const active = items[activeIndex];

  function activate(index: number) {
    const item = items[index];
    if (!item) return;
    onValueChange(item.value);
    tabRefs.current[index]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = items.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: activeIndex === last ? 0 : activeIndex + 1,
      ArrowLeft: activeIndex === 0 ? last : activeIndex - 1,
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    activate(target);
  }

  return (
    <div className={className}>
      <div
        role='tablist'
        aria-label={label}
        onKeyDown={onKeyDown}
        className='flex items-center gap-1 overflow-x-auto border-b border-ink/[0.07] pb-2.5'
      >
        {items.map((item, index) => {
          const selected = index === activeIndex;
          return (
            <button
              key={item.value}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              id={`${baseId}-tab-${item.value}`}
              type='button'
              role='tab'
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.value}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onValueChange(item.value)}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg pointer-coarse:min-h-11',
                selected
                  ? 'bg-brand-400 text-primary-foreground'
                  : 'text-ink/60 hover:bg-ink/5 hover:text-ink/85',
              )}
            >
              {item.label}
              {item.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-[11px] tabular-nums',
                    selected ? 'bg-primary-foreground/15' : 'bg-ink/[0.06]',
                  )}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {active && (
        <div
          role='tabpanel'
          id={`${baseId}-panel-${active.value}`}
          aria-labelledby={`${baseId}-tab-${active.value}`}
          tabIndex={0}
          className='pt-5 outline-none'
        >
          {active.content}
        </div>
      )}
    </div>
  );
}

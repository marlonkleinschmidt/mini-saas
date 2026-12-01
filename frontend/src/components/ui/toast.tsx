import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';

import { cn } from '../../lib/cn';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  title: string;
  description?: string;
}

// Store mínima fora do React: qualquer módulo (hooks, interceptors) pode disparar um toast.
let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const MAX_VISIBLE = 4;

function emit() {
  listeners.forEach((listener) => listener());
}

function push(variant: ToastVariant, title: string, description?: string): number {
  const id = nextId++;
  items = [...items, { id, variant, title, description }].slice(-MAX_VISIBLE);
  emit();
  return id;
}

function dismiss(id: number) {
  items = items.filter((item) => item.id !== id);
  emit();
}

export const toast = {
  success: (title: string, description?: string) => push('success', title, description),
  error: (title: string, description?: string) => push('error', title, description),
  info: (title: string, description?: string) => push('info', title, description),
  dismiss,
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const icons = {
  success: <CircleCheck className='size-4' />,
  error: <TriangleAlert className='size-4' />,
  info: <Info className='size-4' />,
};

const tileClasses = {
  success: 'bg-brand-400/15 text-brand-300 ring-brand-400/30',
  error: 'bg-danger/10 text-danger ring-danger/30',
  info: 'bg-white/[0.06] text-white/80 ring-white/15',
};

// Erros ficam mais tempo na tela; o usuário também pode fechar.
const DURATION_MS = { success: 5_000, info: 5_000, error: 8_000 };

function ToastCard({ item }: { item: ToastItem }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(item.id), DURATION_MS[item.variant]);
    return () => window.clearTimeout(timer);
  }, [item.id, item.variant]);

  return (
    // "Card de evento flutuante" do DS (§6.2).
    <li
      // Erros interrompem (alert); os demais entram pela região polite da lista.
      role={item.variant === 'error' ? 'alert' : undefined}
      className='pointer-events-auto flex items-start gap-2.5 rounded-[1.15rem] border border-white/10 bg-night-900/95 px-3 py-2.5 shadow-float backdrop-blur-md transition-all duration-400 ease-expressive starting:translate-y-2 starting:opacity-0'
    >
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl ring-1',
          tileClasses[item.variant],
        )}
      >
        {icons[item.variant]}
      </span>
      <div className='min-w-0 flex-1 py-1'>
        <p className='text-[13px] font-semibold text-fg'>{item.title}</p>
        {item.description && (
          <p className='mt-0.5 text-xs leading-relaxed text-fg-muted'>{item.description}</p>
        )}
      </div>
      <button
        type='button'
        aria-label='Fechar aviso'
        onClick={() => dismiss(item.id)}
        className='flex size-8 shrink-0 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/5 hover:text-fg pointer-coarse:size-11'
      >
        <X className='size-4' />
      </button>
    </li>
  );
}

/** Região dos toasts (montada uma vez em `providers.tsx`). */
export function Toaster() {
  const current = useSyncExternalStore(
    subscribe,
    () => items,
    () => items,
  );
  return (
    <section
      aria-label='Avisos'
      className='pointer-events-none fixed inset-x-0 bottom-0 z-[60] p-4'
    >
      <ol aria-live='polite' className='ml-auto grid w-full max-w-md gap-2'>
        {current.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </ol>
    </section>
  );
}

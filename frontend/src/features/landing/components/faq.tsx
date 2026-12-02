import { Plus } from 'lucide-react';
import { useId, useState } from 'react';

import { cn } from '../../../lib/cn';
import { FAQ } from '../content';

import { LandingSection } from './section';

/**
 * §21.5 — acordeão do DS (§"Componentes"): `<h3><button aria-expanded aria-controls>` + painel em
 * `grid-rows-[0fr→1fr]`; vários podem ficar abertos e o primeiro começa aberto. Painel fechado
 * fica `inert` (fora do leitor de tela e do foco).
 */
export function Faq() {
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set([0]));

  function toggle(index: number) {
    setOpen((current) => {
      const nextOpen = new Set(current);
      if (!nextOpen.delete(index)) nextOpen.add(index);
      return nextOpen;
    });
  }

  return (
    <LandingSection id='perguntas' eyebrow='Perguntas frequentes' title='Dúvidas comuns'>
      <ul className='grid max-w-3xl gap-3'>
        {FAQ.map((item, index) => {
          const expanded = open.has(index);
          const panelId = `${baseId}-faq-${index}`;
          return (
            <li key={item.question} className='reveal'>
              <div
                className={cn(
                  'overflow-hidden rounded-2xl border transition-all duration-400',
                  expanded
                    ? 'border-brand-400/25 bg-ink/[0.045]'
                    : 'border-ink/[0.07] bg-ink/[0.02] hover:border-ink/15',
                )}
              >
                <h3>
                  <button
                    type='button'
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => toggle(index)}
                    className='flex min-h-11 w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset sm:px-6 sm:py-5'
                  >
                    <span
                      className={cn(
                        'text-[14px] font-medium transition-colors sm:text-[15px]',
                        expanded ? 'text-fg' : 'text-ink/75',
                      )}
                    >
                      {item.question}
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full transition-all duration-400',
                        expanded
                          ? 'rotate-45 bg-primary text-primary-foreground'
                          : 'bg-ink/[0.06] text-fg-muted',
                      )}
                    >
                      <Plus className='size-3.5' />
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  inert={!expanded}
                  className={cn(
                    'grid transition-all duration-400 ease-expressive',
                    expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                  )}
                >
                  <div className='overflow-hidden'>
                    <p className='px-5 pb-5 text-[14px] leading-relaxed text-fg-muted sm:px-6 sm:pb-6'>
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </LandingSection>
  );
}

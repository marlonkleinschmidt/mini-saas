import { STEPS } from '../content';

import { LandingSection } from './section';

/** §21.5 — três passos numerados (em linha ≥ 1024 px, empilhados abaixo). */
export function HowItWorks() {
  return (
    <LandingSection id='como-funciona' eyebrow='Como funciona' title='Comece em três passos'>
      <ol className='grid gap-4 lg:grid-cols-3'>
        {STEPS.map((step, index) => (
          <li key={step.title} className='reveal'>
            <div className='flex h-full gap-4 rounded-2xl border border-ink/[0.07] bg-ink/[0.02] p-6 lg:flex-col'>
              <span
                aria-hidden
                className='flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-primary-foreground shadow-primary-sm'
              >
                {index + 1}
              </span>
              <div>
                <h3 className='text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg'>
                  {step.title}
                </h3>
                <p className='mt-2 text-[14px] leading-relaxed text-fg-muted'>{step.description}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </LandingSection>
  );
}

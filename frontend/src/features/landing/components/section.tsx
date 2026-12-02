import { cn } from '../../../lib/cn';

import type { ReactNode } from 'react';

interface LandingSectionProps {
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Seção do DS (§"Layout"): divisor `border-t`, glow no topo, cabeçalho `max-w-2xl` com eyebrow,
 * título e descrição, e conteúdo `mt-14`.
 */
export function LandingSection({
  id,
  eyebrow,
  title,
  description,
  children,
  className,
}: LandingSectionProps) {
  const titleId = `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn('relative overflow-hidden border-t border-ink/5 py-20 sm:py-28', className)}
    >
      <div
        aria-hidden
        className='pointer-events-none absolute inset-x-0 -top-24 h-[440px] glow-section'
      />
      <div className='relative mx-auto w-full max-w-6xl px-5 sm:px-8'>
        <SectionHeading
          eyebrow={eyebrow}
          title={title}
          titleId={titleId}
          description={description}
        />
        <div className='mt-14'>{children}</div>
      </div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  titleId,
  description,
}: {
  eyebrow: string;
  title: string;
  titleId?: string;
  description?: string;
}) {
  return (
    <div className='reveal max-w-2xl'>
      <p className='mb-4 text-[11px] font-semibold tracking-[0.28em] text-accent uppercase'>
        {eyebrow}
      </p>
      <h2
        id={titleId}
        className='text-[30px] leading-[1.1] font-bold tracking-[-0.03em] text-balance text-fg sm:text-[40px] lg:text-[46px]'
      >
        {title}
      </h2>
      {description && (
        <p className='mt-5 text-[15px] leading-relaxed text-pretty text-fg-muted sm:text-base'>
          {description}
        </p>
      )}
    </div>
  );
}

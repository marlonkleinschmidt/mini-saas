import type { ReactNode } from 'react';

/** Título e subtítulo dos cards das telas públicas (§21.3). */
export function AuthHeading({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className='mb-6'>
      <h1 className='text-[26px] leading-[1.15] font-bold tracking-[-0.03em] text-fg'>{title}</h1>
      {description && (
        <p className='mt-2 text-[15px] leading-relaxed text-fg-muted'>{description}</p>
      )}
    </div>
  );
}

/** Link entre as telas públicas (rodapé do card). */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className='mt-6 text-center text-[13.5px] text-fg-muted'>{children}</p>;
}

export const authLinkClasses =
  'font-medium text-brand-300 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus';

import { TriangleAlert } from 'lucide-react';

import { cn } from '../../lib/cn';

import { Button } from './button';

export interface ErrorStateProps {
  title?: string;
  /** Mensagem do `ApiError` (já em pt-BR) ou texto próprio da tela. */
  description?: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Não foi possível carregar',
  description = 'Ocorreu um erro inesperado. Tente novamente.',
  onRetry,
  retrying = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role='alert'
      className={cn(
        'flex flex-col items-center rounded-3xl border border-danger/20 bg-danger/[0.04] px-6 py-14 text-center',
        className,
      )}
    >
      <span
        aria-hidden
        className='flex size-12 items-center justify-center rounded-2xl bg-danger/10 text-danger ring-1 ring-danger/25'
      >
        <TriangleAlert className='size-5' />
      </span>
      <h2 className='mt-5 text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg'>
        {title}
      </h2>
      <p className='mt-2 max-w-md text-[13.5px] leading-relaxed text-fg-muted'>{description}</p>
      {onRetry && (
        <Button variant='secondary' className='mt-6' loading={retrying} onClick={onRetry}>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}

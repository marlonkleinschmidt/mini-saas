import { cn } from '../../lib/cn';

/** Bloco de carregamento. O DS não tem skeleton nem animação de pulso: bloco estático white/[0.06]. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-xl bg-white/[0.06]', className)} />;
}

/** Esqueleto genérico de página: cabeçalho + linhas. Anuncia o carregamento uma vez. */
export function PageSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div role='status' aria-label='Carregando' className='grid gap-6'>
      <div className='grid gap-3'>
        <Skeleton className='h-8 w-48' />
        <Skeleton className='h-4 w-72 max-w-full' />
      </div>
      <div className='grid gap-3'>
        {Array.from({ length: rows }, (_, index) => (
          <Skeleton key={index} className='h-14 w-full rounded-2xl' />
        ))}
      </div>
    </div>
  );
}

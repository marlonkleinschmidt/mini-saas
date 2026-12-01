import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';

import { cn } from '../../lib/cn';
import { formatNumber } from '../../lib/format';

import { IconButton } from './icon-button';

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Total de registros (mostrado como "1–20 de 340"). */
  total?: number;
  pageSize?: number;
  /** Com `onPageSizeChange`, mostra o seletor de tamanho de página. */
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  className?: string;
}

/** Janela de páginas com reticências: 1 … 4 5 6 … 20. */
function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  return sorted.flatMap((value, index) => {
    const previous = sorted[index - 1];
    return previous !== undefined && value - previous > 1 ? ['gap' as const, value] : [value];
  });
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  total,
  pageSize,
  pageSizeOptions = [10, 20, 50, 100],
  onPageSizeChange,
  className,
}: PaginationProps) {
  const pageSizeId = useId();
  const pages = Math.max(1, totalPages);
  const range =
    total !== undefined && pageSize !== undefined && total > 0
      ? `${formatNumber((page - 1) * pageSize + 1)}–${formatNumber(Math.min(page * pageSize, total))} de ${formatNumber(total)}`
      : null;

  return (
    <nav
      aria-label='Paginação'
      className={cn('flex flex-wrap items-center justify-between gap-4', className)}
    >
      <div className='flex items-center gap-3 text-[13px] text-fg-muted'>
        {range && <span className='tabular-nums'>{range}</span>}
        {onPageSizeChange && pageSize !== undefined && (
          <label htmlFor={pageSizeId} className='flex items-center gap-2'>
            <span className='max-sm:sr-only'>Por página</span>
            <select
              id={pageSizeId}
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className='h-9 cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-3 text-[13px] text-fg outline-none hover:border-white/20 focus-visible:ring-2 focus-visible:ring-focus pointer-coarse:h-11'
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className='flex items-center gap-1'>
        <IconButton
          label='Página anterior'
          variant='ghost'
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft />
        </IconButton>
        <span className='px-2 text-[13px] text-fg-muted tabular-nums sm:hidden'>
          {page} de {pages}
        </span>
        <ul className='hidden items-center gap-1 sm:flex'>
          {pageWindow(page, pages).map((item, index) =>
            item === 'gap' ? (
              <li key={`gap-${index}`} aria-hidden className='px-1 text-white/40'>
                …
              </li>
            ) : (
              <li key={item}>
                <button
                  type='button'
                  aria-label={`Página ${item}`}
                  aria-current={item === page ? 'page' : undefined}
                  onClick={() => onPageChange(item)}
                  className={cn(
                    'inline-flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-[13px] font-medium tabular-nums transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
                    item === page
                      ? 'bg-brand-400 text-night-950'
                      : 'text-white/60 hover:bg-white/5 hover:text-fg',
                  )}
                >
                  {item}
                </button>
              </li>
            ),
          )}
        </ul>
        <IconButton
          label='Próxima página'
          variant='ghost'
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight />
        </IconButton>
      </div>
    </nav>
  );
}

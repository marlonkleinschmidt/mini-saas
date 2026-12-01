import { cn } from '../../lib/cn';

import type { ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Classes da célula na tabela (alinhamento, largura). */
  className?: string;
  /** Oculta o rótulo no card mobile (ex.: coluna de ações ou imagem). */
  hideLabelOnCard?: boolean;
}

export interface DataTableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Legenda acessível da tabela. */
  caption: string;
  /** Conteúdo do card mobile; padrão: pares rótulo/valor de cada coluna. */
  renderCard?: (row: T) => ReactNode;
  className?: string;
}

/**
 * Tabela ≥ 640 px e lista de cards abaixo disso (§21.2). O DS não tem tabela: usa o painel
 * translúcido (white/[0.02], borda /[0.07]) com divisores /[0.06].
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  renderCard,
  className,
}: DataTableProps<T>) {
  return (
    <div className={className}>
      <div className='hidden overflow-x-auto rounded-2xl border border-white/[0.07] bg-white/[0.02] sm:block'>
        <table className='w-full text-left text-sm'>
          <caption className='sr-only'>{caption}</caption>
          <thead>
            <tr className='border-b border-white/[0.07]'>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope='col'
                  className={cn(
                    'px-4 py-3 text-[11px] font-semibold tracking-[0.22em] whitespace-nowrap text-white/60 uppercase',
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className='divide-y divide-white/[0.06]'>
            {rows.map((row) => (
              <tr key={rowKey(row)} className='transition-colors hover:bg-white/[0.03]'>
                {columns.map((column) => (
                  <td key={column.key} className={cn('px-4 py-3 text-white/85', column.className)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label={caption} className='grid gap-3 sm:hidden'>
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className='rounded-2xl border border-white/[0.06] bg-night-900/70 p-4'
          >
            {renderCard ? (
              renderCard(row)
            ) : (
              <dl className='grid gap-2.5'>
                {columns.map((column) => (
                  <div key={column.key} className='flex items-start justify-between gap-4'>
                    <dt
                      className={cn(
                        'shrink-0 text-xs text-fg-muted',
                        column.hideLabelOnCard && 'sr-only',
                      )}
                    >
                      {column.header}
                    </dt>
                    <dd className='min-w-0 text-right text-sm text-white/85'>{column.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

import { ChevronDown, FileText, Sparkles } from 'lucide-react';

import { buttonVariants, Dropdown, Spinner, type DropdownItem } from '../../../components/ui';
import { useAuth } from '../../auth/components/auth-provider';
import { startCatalogSummary, startProductsPdfReport } from '../../tasks/api/tasks';
import { useStartTask } from '../../tasks/hooks/use-tasks';

import type { ProductListQuery } from '@mini-saas/shared';

interface CatalogActionsProps {
  /** Filtros atuais da listagem: o PDF sai com eles; o resumo usa a categoria. */
  filters: Partial<ProductListQuery>;
}

/**
 * §21.3 — menu "Mais ações" de /produtos (owner/admin): relatório PDF e resumo por IA em segundo
 * plano. O botão fica em loading só até o 202 (RNF-04); o resultado chega por notificação.
 */
export function CatalogActions({ filters }: CatalogActionsProps) {
  const { can } = useAuth();
  const pdf = useStartTask(startProductsPdfReport, {
    title: 'Estamos gerando seu relatório.',
    errorTitle: 'Não foi possível gerar o relatório',
  });
  const summary = useStartTask(startCatalogSummary, {
    title: 'Estamos preparando o resumo do catálogo.',
    errorTitle: 'Não foi possível gerar o resumo',
  });

  const items: DropdownItem[] = [];
  if (can('reports:products_pdf')) {
    items.push({
      label: 'Gerar PDF do catálogo',
      icon: <FileText />,
      disabled: pdf.isPending,
      onSelect: () =>
        pdf.mutate({
          ...(filters.category && { category: filters.category }),
          ...(filters.status && { status: filters.status }),
          ...(filters.q && { q: filters.q }),
        }),
    });
  }
  if (can('ai:catalog_summary')) {
    items.push({
      label: 'Resumo do catálogo por IA',
      icon: <Sparkles />,
      disabled: summary.isPending,
      onSelect: () => summary.mutate(filters.category ? { category: filters.category } : {}),
    });
  }
  if (items.length === 0) return null;

  const pending = pdf.isPending || summary.isPending;
  return (
    <Dropdown
      label='Mais ações do catálogo'
      align='start'
      className='min-w-64'
      items={items}
      trigger={(props) => (
        <button
          {...props}
          type='button'
          aria-busy={pending || undefined}
          className={buttonVariants({ variant: 'secondary' })}
        >
          {pending && <Spinner />}
          Mais ações
          <ChevronDown aria-hidden className='size-4' />
        </button>
      )}
    />
  );
}

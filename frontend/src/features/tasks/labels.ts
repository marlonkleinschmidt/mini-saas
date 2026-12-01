import type { BadgeVariant } from '../../components/ui';
import type { TaskStatus, TaskType } from '@mini-saas/shared';

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  'report.products_pdf': 'Relatório PDF do catálogo',
  'import.products_csv': 'Importação de produtos (CSV)',
  'ai.catalog_summary': 'Resumo do catálogo por IA',
};

export const TASK_STATUS: Record<TaskStatus, { label: string; variant: BadgeVariant }> = {
  queued: { label: 'Na fila', variant: 'neutral' },
  running: { label: 'Em andamento', variant: 'warning' },
  completed: { label: 'Concluída', variant: 'brand' },
  failed: { label: 'Falhou', variant: 'danger' },
};

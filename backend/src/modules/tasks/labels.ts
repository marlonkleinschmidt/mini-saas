// Nomes das tarefas nas notificações (pt-BR).
import type { TaskType } from '@mini-saas/shared';

export const TASK_LABELS: Record<TaskType, string> = {
  'report.products_pdf': 'Relatório PDF do catálogo',
  'import.products_csv': 'Importação de produtos (CSV)',
  'ai.catalog_summary': 'Resumo do catálogo por IA',
};

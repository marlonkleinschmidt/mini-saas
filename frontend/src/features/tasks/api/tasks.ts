// §14.12 — tarefas em segundo plano do usuário da sessão.
import { api } from '../../../lib/api';

import type {
  CatalogSummaryInput,
  MediaDisposition,
  Paginated,
  ProductsPdfReportInput,
  SignedUrlDTO,
  TaskDTO,
  TaskListQuery,
} from '@mini-saas/shared';

export async function listTasks(query: Partial<TaskListQuery>): Promise<Paginated<TaskDTO>> {
  const response = await api.get<Paginated<TaskDTO>>('/tasks', { params: query });
  return response.data;
}

export async function getTask(id: string): Promise<TaskDTO> {
  const response = await api.get<{ data: TaskDTO }>(`/tasks/${id}`);
  return response.data.data;
}

type TaskStarted = { data: { task: TaskDTO } };

/** §20.1 — relatório PDF do catálogo com os filtros da listagem (202). */
export async function startProductsPdfReport(filters: ProductsPdfReportInput): Promise<TaskDTO> {
  const response = await api.post<TaskStarted>('/reports/products-pdf', filters);
  return response.data.data.task;
}

/** §17.5 — resumo do catálogo por IA (202). */
export async function startCatalogSummary(input: CatalogSummaryInput): Promise<TaskDTO> {
  const response = await api.post<TaskStarted>('/ai/catalog-summary', input);
  return response.data.data.task;
}

/** §18.3 — URL assinada do arquivo resultante (ex.: PDF para baixar). */
export async function getSignedUrl(
  mediaFileId: string,
  disposition: MediaDisposition,
): Promise<SignedUrlDTO> {
  const response = await api.get<{ data: SignedUrlDTO }>(`/media/${mediaFileId}/signed-url`, {
    params: { disposition },
  });
  return response.data.data;
}

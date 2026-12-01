// §14.12 — tarefas em segundo plano do usuário da sessão.
import { api } from '../../../lib/api';

import type { Paginated, TaskDTO, TaskListQuery } from '@mini-saas/shared';

export async function listTasks(query: Partial<TaskListQuery>): Promise<Paginated<TaskDTO>> {
  const response = await api.get<Paginated<TaskDTO>>('/tasks', { params: query });
  return response.data;
}

export async function getTask(id: string): Promise<TaskDTO> {
  const response = await api.get<{ data: TaskDTO }>(`/tasks/${id}`);
  return response.data.data;
}

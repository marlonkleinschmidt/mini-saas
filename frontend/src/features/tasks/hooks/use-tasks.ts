import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { toast } from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { taskKeys } from '../api/keys';
import { getTask, listTasks } from '../api/tasks';

import type { TaskDTO, TaskListQuery } from '@mini-saas/shared';

// §21.4 — tarefas refazem a busca ao voltar para a janela; o `task:updated` do socket mantém o
// cache atualizado enquanto a aba está aberta.
export function useTasks(query: Partial<TaskListQuery>) {
  return useQuery({
    queryKey: taskKeys.list(query),
    queryFn: () => listTasks(query),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
}

export function useTask(id: string) {
  return useQuery({
    queryKey: taskKeys.detail(id),
    queryFn: () => getTask(id),
    refetchOnWindowFocus: true,
  });
}

interface StartTaskMessages {
  /** Toast após o 202 (ex.: "Estamos gerando seu relatório."). */
  title: string;
  /** Toast de erro (o detalhe vem do backend); sem ele, a tela mostra o erro no próprio campo. */
  errorTitle?: string;
}

/**
 * §21.4 / RNF-04 — disparo de tarefa em segundo plano: o botão fica em loading só até o 202, o toast
 * avisa que haverá notificação e nenhuma tela é bloqueada. O resultado chega por `task:updated` e
 * pela notificação.
 */
export function useStartTask<TInput>(
  start: (input: TInput) => Promise<TaskDTO>,
  messages: StartTaskMessages,
) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: start,
    onSuccess: (task) => {
      queryClient.setQueryData(taskKeys.detail(task.id), task);
      void queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      toast.info(messages.title, 'Você será notificado quando ficar pronto.', {
        action: { label: 'Acompanhar', onClick: () => void navigate(`/tarefas/${task.id}`) },
      });
    },
    onError: (error) => {
      if (messages.errorTitle) toast.error(messages.errorTitle, errorMessage(error));
    },
  });
}

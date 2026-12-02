import { objectIdSchema, type TaskDTO } from '@mini-saas/shared';
import { ArrowLeft, SearchX } from 'lucide-react';
import { Link, useParams } from 'react-router';

import {
  Alert,
  buttonVariants,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import { formatDateTime } from '../../../lib/format';
import { TaskResult } from '../components/task-result';
import { TaskProgress, TaskStatusBadge } from '../components/task-status';
import { useTask } from '../hooks/use-tasks';
import { TASK_TYPE_LABELS } from '../labels';

import type { ReactNode } from 'react';

const backLink = (
  <Link to='/tarefas' className={buttonVariants({ variant: 'secondary' })}>
    <ArrowLeft className='size-4' />
    Voltar para tarefas
  </Link>
);

function TaskNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title='Tarefa não encontrada'
      description='Ela pode ter sido removida ou pertencer a outra pessoa.'
      action={backLink}
    />
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='grid gap-1'>
      <dt className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>
        {label}
      </dt>
      <dd className='text-sm text-white/85'>{children}</dd>
    </div>
  );
}

function TaskDetail({ task }: { task: TaskDTO }) {
  const inProgress = task.status === 'queued' || task.status === 'running';
  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Tarefa'
        title={TASK_TYPE_LABELS[task.type]}
        description={
          inProgress
            ? 'Em processamento. Você será notificado quando ficar pronto.'
            : 'Processamento finalizado.'
        }
        actions={backLink}
      />
      <Card>
        <CardContent className='grid gap-6'>
          <div className='flex flex-wrap items-center gap-3'>
            <TaskStatusBadge task={task} />
          </div>
          <TaskProgress task={task} className='max-w-md' />
          <dl className='grid gap-5 sm:grid-cols-2'>
            <Detail label='Iniciada em'>
              <time dateTime={task.createdAt}>{formatDateTime(task.createdAt)}</time>
            </Detail>
            <Detail label='Finalizada em'>
              {task.finishedAt ? (
                <time dateTime={task.finishedAt}>{formatDateTime(task.finishedAt)}</time>
              ) : (
                '—'
              )}
            </Detail>
          </dl>
          {task.status === 'failed' && task.error && (
            <Alert title='Não foi possível concluir'>{task.error.message}</Alert>
          )}
        </CardContent>
      </Card>
      <TaskResult task={task} />
    </div>
  );
}

function LoadedTask({ id }: { id: string }) {
  const task = useTask(id);
  if (task.isPending) return <PageSkeleton rows={4} />;
  if (task.isError) {
    if (task.error instanceof ApiError && task.error.status === 404) return <TaskNotFound />;
    return (
      <ErrorState
        description={task.error.message}
        onRetry={() => void task.refetch()}
        retrying={task.isFetching}
      />
    );
  }
  return <TaskDetail task={task.data} />;
}

/**
 * §21.3 — /tarefas/:id: status, progresso em tempo real, erro e o resultado de cada tipo (baixar
 * PDF, resumo por IA, estatísticas e erros da importação).
 */
export function TaskDetailPage() {
  const { id } = useParams();
  if (!id || !objectIdSchema.safeParse(id).success) return <TaskNotFound />;
  return <LoadedTask id={id} />;
}

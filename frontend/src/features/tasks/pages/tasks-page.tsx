import {
  TASK_STATUSES,
  TASK_TYPES,
  type TaskDTO,
  type TaskStatus,
  type TaskType,
} from '@mini-saas/shared';
import { ListChecks } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FormField,
  PageHeader,
  PageSkeleton,
  Pagination,
  Select,
  type TableColumn,
} from '../../../components/ui';
import { formatDateTime, formatRelative } from '../../../lib/format';
import { TaskProgress, TaskStatusBadge } from '../components/task-status';
import { useTasks } from '../hooks/use-tasks';
import { TASK_STATUS, TASK_TYPE_LABELS } from '../labels';

function RelativeTime({ iso }: { iso: string | null }) {
  if (!iso) return <span className='text-fg-muted'>—</span>;
  return (
    <time dateTime={iso} title={formatDateTime(iso)}>
      {formatRelative(iso)}
    </time>
  );
}

const columns: TableColumn<TaskDTO>[] = [
  {
    key: 'type',
    header: 'Tarefa',
    cell: (task) => (
      <Link
        to={`/tarefas/${task.id}`}
        className='font-medium text-fg underline-offset-4 hover:text-brand-300 hover:underline'
      >
        {TASK_TYPE_LABELS[task.type]}
      </Link>
    ),
  },
  { key: 'status', header: 'Status', cell: (task) => <TaskStatusBadge task={task} /> },
  {
    key: 'progress',
    header: 'Progresso',
    className: 'min-w-40',
    cell: (task) => <TaskProgress task={task} />,
  },
  { key: 'createdAt', header: 'Iniciada', cell: (task) => <RelativeTime iso={task.createdAt} /> },
  {
    key: 'finishedAt',
    header: 'Finalizada',
    cell: (task) => <RelativeTime iso={task.finishedAt} />,
  },
];

/** §21.3 — tarefas em segundo plano do usuário (atualizadas em tempo real por `task:updated`). */
export function TasksPage() {
  const [status, setStatus] = useState<TaskStatus | ''>('');
  const [type, setType] = useState<TaskType | ''>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const tasks = useTasks({ page, pageSize, ...(status && { status }), ...(type && { type }) });
  const filtered = status !== '' || type !== '';

  function clearFilters() {
    setStatus('');
    setType('');
    setPage(1);
  }

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Segundo plano'
        title='Tarefas'
        description='Relatórios, importações e resumos por IA que você disparou.'
      />

      <div className='grid gap-5'>
        <div className='grid gap-3 sm:grid-cols-2 lg:max-w-xl'>
          <FormField label='Tipo de tarefa' hideLabel>
            <Select
              placeholder='Todos os tipos'
              value={type}
              options={TASK_TYPES.map((value) => ({ value, label: TASK_TYPE_LABELS[value] }))}
              onChange={(event) => {
                setType(event.target.value as TaskType | '');
                setPage(1);
              }}
            />
          </FormField>
          <FormField label='Status da tarefa' hideLabel>
            <Select
              placeholder='Todos os status'
              value={status}
              options={TASK_STATUSES.map((value) => ({ value, label: TASK_STATUS[value].label }))}
              onChange={(event) => {
                setStatus(event.target.value as TaskStatus | '');
                setPage(1);
              }}
            />
          </FormField>
        </div>

        {tasks.isPending ? (
          <PageSkeleton rows={5} />
        ) : tasks.isError ? (
          <ErrorState
            description={tasks.error.message}
            onRetry={() => void tasks.refetch()}
            retrying={tasks.isFetching}
          />
        ) : tasks.data.data.length === 0 ? (
          <EmptyState
            icon={<ListChecks />}
            title={filtered ? 'Nenhuma tarefa encontrada' : 'Nenhuma tarefa ainda'}
            description={
              filtered
                ? 'Altere ou limpe os filtros.'
                : 'Relatórios, importações e resumos por IA aparecem aqui enquanto são processados.'
            }
            action={
              filtered ? (
                <Button variant='secondary' onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={tasks.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}>
            <DataTable
              caption='Tarefas em segundo plano'
              columns={columns}
              rows={tasks.data.data}
              rowKey={(task) => task.id}
            />
            <Pagination
              className='mt-5'
              page={tasks.data.meta.page}
              totalPages={tasks.data.meta.totalPages}
              total={tasks.data.meta.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

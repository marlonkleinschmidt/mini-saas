import { Badge, ProgressBar } from '../../../components/ui';
import { TASK_STATUS, TASK_TYPE_LABELS } from '../labels';

import type { TaskDTO } from '@mini-saas/shared';

export function TaskStatusBadge({ task }: { task: TaskDTO }) {
  const status = TASK_STATUS[task.status];
  return (
    <Badge variant={status.variant} dot>
      {status.label}
    </Badge>
  );
}

/** Barra de progresso (§21.3); concluída/falhou mostram o valor final. */
export function TaskProgress({ task, className }: { task: TaskDTO; className?: string }) {
  return (
    <ProgressBar
      value={task.status === 'completed' ? 100 : task.progress}
      label={`Progresso: ${TASK_TYPE_LABELS[task.type]}`}
      showValue
      className={className}
    />
  );
}

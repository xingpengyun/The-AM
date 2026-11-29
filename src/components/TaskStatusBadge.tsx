import { Badge } from '@/components/ui/badge'
import { taskStatusLabels } from '@/data/tasks'
import type { TaskStatus } from '@/types/domain'

export default function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <Badge className={`status-badge is-${status}`}>
      <span className="status-dot" />
      {taskStatusLabels[status]}
    </Badge>
  )
}

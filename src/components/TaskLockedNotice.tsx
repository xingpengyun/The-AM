import Ico from '@/components/Ico'
import { departmentByKey, displayStageOf, formatStageLabel } from '@/data/org'
import type { StandardTask } from '@/types/domain'

export interface TaskLockedNoticeProps {
  task: StandardTask
  /* 当前账号在本部门已获授权的任务节点，方便一键跳转至可操作节点 */
  authorizedTasks?: StandardTask[]
  onSelectTask?: (task: StandardTask) => void
  onBack?: () => void
  backLabel?: string
  compact?: boolean
}

export default function TaskLockedNotice({
  task,
  authorizedTasks = [],
  onSelectTask,
  onBack,
  backLabel = '返回上一页',
  compact = false
}: TaskLockedNoticeProps) {
  const stage = displayStageOf(task.dept, task.stage)
  const dept = departmentByKey[task.dept]

  return (
    <div className={`task-locked-panel${compact ? ' is-compact' : ''}`} role="region" aria-label="无权限锁定提示">
      <div className="task-locked-emblem" aria-hidden="true">
        <Ico name="lock" size={22} />
      </div>

      <div className="task-locked-badges">
        <span className="task-locked-code">{task.code}</span>
        {stage ? (
          <span className="task-locked-meta">
            {formatStageLabel(stage)}
          </span>
        ) : null}
        {dept ? <span className="task-locked-meta">{dept.name}</span> : null}
      </div>

      <h3 className="task-locked-title">
        「{task.code} {task.name}」无操作权限
      </h3>

      <p className="task-locked-desc">
        当前账号未被授予该任务流程节点的权限，界面已锁定为灰色且不展示表单内容。如需开通此节点，请联系
        <b>{dept ? `${dept.name}管理员` : '本部门管理员'}</b>或<b>原始管理员</b>在「系统设置 → 人员权限管理」中配置。
      </p>

      {authorizedTasks.length > 0 && onSelectTask ? (
        <div className="task-locked-Quick">
          <span className="task-locked-quick-label">您当前可操作的本部门任务节点：</span>
          <div className="task-locked-quick-list">
            {authorizedTasks.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                className="task-locked-jump"
                onClick={() => onSelectTask(item)}
              >
                <span className="font-mono font-bold">{item.code}</span>
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : authorizedTasks.length === 0 ? (
        <div className="task-locked-empty-tip">
          当前账号在本阶段 / 部门暂未分配任何可操作节点
        </div>
      ) : null}

      {onBack ? (
        <div className="mt-5">
          <button type="button" className="min-pill-btn" onClick={onBack}>
            {backLabel}
          </button>
        </div>
      ) : null}
    </div>
  )
}

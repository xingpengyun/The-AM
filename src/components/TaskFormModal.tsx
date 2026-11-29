import { useEffect } from 'react'
import TaskFormContent from '@/components/TaskFormContent'
import TaskStatusBadge from '@/components/TaskStatusBadge'
import { getTaskRecord } from '@/data/task-records'
import { taskTriggerLabels, triggerTypeOf } from '@/data/tasks'
import type { Department, Stage, StandardTask } from '@/types/domain'

export interface TaskFormModalProps {
  task: StandardTask | null
  stage: Stage | null
  dept: Department
  onClose: () => void
  onSaved: () => void
}

export default function TaskFormModal({
  task,
  stage,
  dept,
  onClose,
  onSaved
}: TaskFormModalProps) {
  useEffect(() => {
    if (!task) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [task, onClose])

  if (!task || !stage) return null

  const record = getTaskRecord(task.id)
  const trigger = triggerTypeOf(task)
  const hasPartner = Boolean(task.partner && task.partner !== '—')

  return (
    <div
      className="min-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${task.code} ${task.name}`}
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-[940px] overflow-y-auto rounded-[16px] bg-[var(--min-flow-surface,#FFFFFF)] p-6 shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--min-black)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--min-black-ink)]">
                {task.code}
              </span>
              <span className="rounded-full bg-[var(--min-pod)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-ink-2)]">
                {stage.no} {stage.name}
              </span>
              <TaskStatusBadge status={record?.status ?? 'todo'} />
            </div>
            <h2 className="mt-2 text-[22px] font-bold tracking-[-0.02em] text-[var(--min-ink)]">
              {task.name}
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--min-ink-2)]">
              {dept.name}
              {hasPartner ? ` · 协同 ${task.partner}` : ''}
              {trigger ? ` · ${taskTriggerLabels[trigger]}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--min-pod)] text-[18px] text-[var(--min-ink-2)] shadow-[var(--min-shadow-pod)] transition hover:bg-[var(--min-black)] hover:text-[var(--min-black-ink)]"
          >
            ×
          </button>
        </div>

        <TaskFormContent
          key={task.id}
          task={task}
          stage={stage}
          dept={dept}
          compact
          onSubmitted={() => {
            onSaved()
            onClose()
          }}
        />
      </div>
    </div>
  )
}

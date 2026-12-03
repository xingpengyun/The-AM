import { useEffect } from 'react'
import TaskFormContent from '@/components/TaskFormContent'
import TaskLockedNotice from '@/components/TaskLockedNotice'
import { displayStageOf, formatStageLabel } from '@/data/org'
import { taskTriggerLabels, triggerTypeOf } from '@/data/tasks'
import { canAccessTask } from '@/utils/auth'
import type { Department, Stage, StandardTask } from '@/types/domain'

export interface TaskFormModalProps {
  /* 传入门店时，记录按门店独立保存 */
  storeId?: string
  task: StandardTask | null
  stage: Stage | null
  dept: Department
  onClose: () => void
  onSaved: () => void
}

export default function TaskFormModal({
  storeId,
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

  const trigger = triggerTypeOf(task)
  const hasPartner = Boolean(task.partner && task.partner !== '—')
  const stageDisplay = displayStageOf(dept.key, stage.key)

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
                {formatStageLabel(stageDisplay)}
              </span>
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

        {canAccessTask(task.id, dept.key) ? (
          <TaskFormContent
            key={`${storeId ?? 'task'}:${task.id}`}
            storeId={storeId}
            task={task}
            stage={stage}
            dept={dept}
            compact
            onSubmitted={() => {
              onSaved()
              onClose()
            }}
          />
        ) : (
          <TaskLockedNotice task={task} compact onBack={onClose} backLabel="关闭窗口" />
        )}
      </div>
    </div>
  )
}

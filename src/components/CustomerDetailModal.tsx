import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { CustomerCase, CustomerStepData } from '@/data/customer-pipeline'
import { canAccessTask } from '@/utils/auth'
import type { StandardTask } from '@/types/domain'

export interface CustomerDetailModalProps {
  customerCase: CustomerCase | null
  allTasks: StandardTask[]
  onClose: () => void
  onReturnCurrentStage?: (item: CustomerCase) => void
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function stepFieldLabels(task: StandardTask): { a: string; b: string; c: string; note: string } {
  if (task.dept === 'zhaoshang' && task.code === 'L1') {
    return { a: '电话登记', b: '字段 B', c: '字段 C', note: '线索卡（备注）' }
  }
  if (task.dept === 'zhaoshang' && task.code === 'L2') {
    return { a: '沟通要点', b: '需求澄清', c: '初步意向结论', note: '备注' }
  }
  if (task.dept === 'zhaoshang' && task.code === 'L3') {
    return { a: '意向评级', b: '评级依据', c: '后续跟进计划', note: '备注' }
  }
  return { a: '字段 A', b: '字段 B', c: '字段 C', note: '备注' }
}

export default function CustomerDetailModal({
  customerCase,
  allTasks,
  onClose,
  onReturnCurrentStage
}: CustomerDetailModalProps) {
  useEffect(() => {
    if (!customerCase) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [customerCase, onClose])

  const currentTask = useMemo(
    () => (customerCase ? allTasks.find((t) => t.id === customerCase.currentTaskId) ?? null : null),
    [customerCase, allTasks]
  )

  const filledSteps = useMemo(() => {
    if (!customerCase) return []
    const ordered: Array<{ task: StandardTask; data: CustomerStepData }> = []
    for (const t of allTasks) {
      const data = customerCase.steps[t.id]
      if (data) ordered.push({ task: t, data })
    }
    return ordered
  }, [customerCase, allTasks])

  if (!customerCase) return null

  const curAllowed = currentTask ? canAccessTask(currentTask.id, currentTask.dept) : false

  return createPortal(
    <div
      className="min-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`客户详情：${customerCase.title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[16px] border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部：仅标题与当前阶段 + 关闭 */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-bold text-[var(--min-ink)]">
              {customerCase.title}
            </h2>
            {currentTask ? (
              <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                当前：{currentTask.code} {currentTask.name}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭客户详情"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--min-pod-soft)] text-[16px] text-[var(--min-ink-2)] transition hover:bg-[var(--min-black)] hover:text-[var(--min-black-ink)]"
          >
            ×
          </button>
        </div>

        {/* 主体：只显示各节点已填写的信息 */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {filledSteps.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
              暂无已填写信息
            </p>
          ) : (
            filledSteps.map(({ task, data }) => {
              const labels = stepFieldLabels(task)
              const isL1 = task.dept === 'zhaoshang' && task.code === 'L1'
              const rows: Array<{ label: string; value: string }> = []

              if (isL1) {
                if (data.a) rows.push({ label: labels.a, value: data.a })
                if (data.assignee) rows.push({ label: '分配人员', value: data.assignee })
                if (data.note) rows.push({ label: labels.note, value: data.note })
              } else {
                if (data.a) rows.push({ label: labels.a, value: data.a })
                if (data.b) rows.push({ label: labels.b, value: data.b })
                if (data.c) rows.push({ label: labels.c, value: data.c })
                if (data.note) rows.push({ label: labels.note, value: data.note })
              }

              return (
                <section
                  key={task.id}
                  className="rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2">
                    <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--min-ink)]">
                      <span className="font-mono text-[11px] font-bold text-[var(--min-ink-2)]">
                        {task.code}
                      </span>
                      <span>{task.name}</span>
                    </div>
                    <span className="text-[11px] tabular-nums text-[var(--min-ink-3)]">
                      {formatTime(data.updatedAt)}
                    </span>
                  </div>

                  <dl className="space-y-1.5 border-t border-[var(--line-soft)] pt-2.5 text-[12.5px]">
                    {rows.map((row) => (
                      <div key={row.label} className="flex items-baseline gap-3">
                        <dt className="w-[88px] shrink-0 text-[12px] text-[var(--min-ink-3)]">
                          {row.label}
                        </dt>
                        <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[var(--min-ink)]">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )
            })
          )}
        </div>

        {/* 底部：仅保留返回当前阶段 */}
        {onReturnCurrentStage && curAllowed ? (
          <div className="flex justify-end border-t border-[var(--line-soft)] px-5 py-3">
            <button
              type="button"
              className="min-pill-btn is-primary"
              onClick={() => {
                onReturnCurrentStage(customerCase)
                onClose()
              }}
            >
              返回当前阶段
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  )
}

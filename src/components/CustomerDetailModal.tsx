import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import StoreImportModal from '@/components/StoreImportModal'
import type { CustomerCase, CustomerStepData } from '@/data/customer-pipeline'
import {
  formatHandoverValue,
  L9A_HANDOVER_LABEL_MAP,
  L9A_HANDOVER_SECTIONS,
  YINGJIAN_DRAWING_FIELDS,
  YINGJIAN_DRAWING_LABEL_MAP
} from '@/data/handover-form'
import { useStoresStore } from '@/data/stores'
import { standardTasks } from '@/data/tasks'
import { allowedDepartmentsOf, canAccessTask, getSession, isAnyAdmin } from '@/utils/auth'
import type { StandardTask } from '@/types/domain'

export interface CustomerDetailModalProps {
  customerCase: CustomerCase | null
  allTasks: StandardTask[]
  onClose: () => void
  onReturnCurrentStage?: (item: CustomerCase) => void
  onHandoverToKefu?: (item: CustomerCase) => void
  onRejectHandover?: (item: CustomerCase, reason: string) => void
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
  onReturnCurrentStage,
  onHandoverToKefu,
  onRejectHandover
}: CustomerDetailModalProps) {
  const navigate = useNavigate()
  const session = getSession()
  const isLeader = isAnyAdmin(session)
  const stores = useStoresStore()
  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [importOpen, setImportOpen] = useState(false)

  useEffect(() => {
    setRejecting(false)
    setRejectReason('')
    setImportOpen(false)
  }, [customerCase?.id])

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
    const seen = new Set<string>()
    for (const t of allTasks) {
      const data = customerCase.steps[t.id]
      if (data) {
        ordered.push({ task: t, data })
        seen.add(t.id)
      }
    }
    for (const [taskId, data] of Object.entries(customerCase.steps)) {
      if (seen.has(taskId) || !data) continue
      const fallbackTask = standardTasks.find((t) => t.id === taskId)
      if (fallbackTask) {
        ordered.push({ task: fallbackTask, data })
      }
    }
    return ordered
  }, [customerCase, allTasks])

  if (!customerCase) return null

  const curAllowed = currentTask ? canAccessTask(currentTask.id, currentTask.dept) : false
  const isHandoverCase = customerCase.currentTaskId === 'zhaoshang:s4:L9a'
  const canLeaderAct =
    isLeader && isHandoverCase && customerCase.handoffStatus === 'pending_leader_review'
  const canCreateStore =
    customerCase.dept === 'kefu' &&
    (customerCase.handoffFrom === 'zhaoshang' || Boolean(customerCase.steps['zhaoshang:s4:L9a']))
  const existingStore = canCreateStore
    ? stores.find((s) => s.sourceCaseId === customerCase.id)
    : undefined
  const canSeeGlobalStores = !allowedDepartmentsOf()

  return createPortal(
    <div
      className="min-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`客户详情：${customerCase.title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[16px] border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] shadow-[var(--elevation-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-bold text-[var(--min-ink)]">
              {customerCase.title}
            </h2>
            {currentTask ? (
              <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                当前：
                {currentTask.id === 'zhaoshang:s4:L9a'
                  ? currentTask.name
                  : `${currentTask.code} ${currentTask.name}`}
                {customerCase.submittedBy ? ` · 提交人：${customerCase.submittedBy}` : ''}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭客户详情"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-ink)]"
          >
            ×
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {customerCase.handoffStatus === 'rejected' && customerCase.rejectReason ? (
            <div className="rounded-xl border border-[var(--min-coral-soft)] bg-[var(--min-coral-soft)] px-4 py-2.5 text-[12px] text-[var(--min-coral-ink)]">
              <b>驳回原因：</b>
              {customerCase.rejectReason}
            </div>
          ) : null}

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
              } else if (data.extra && Object.keys(data.extra).length > 0) {
                if (task.id === 'yingjian:s5:4') {
                  for (const f of YINGJIAN_DRAWING_FIELDS) {
                    const val = data.extra[f.key]
                    if (val) {
                      rows.push({
                        label: YINGJIAN_DRAWING_LABEL_MAP[f.key] ?? f.label,
                        value: val
                      })
                    }
                  }
                } else {
                  const visibleFields = L9A_HANDOVER_SECTIONS.flatMap((s) => s.fields).filter(
                    (f) =>
                      !f.visibleWhen ||
                      data.extra?.[f.visibleWhen.key] === f.visibleWhen.equals ||
                      Boolean(data.extra?.[f.key])
                  )
                  for (const field of visibleFields) {
                    const val = data.extra[field.key]
                    rows.push({
                      label: L9A_HANDOVER_LABEL_MAP[field.key] ?? field.label,
                      value: val ? formatHandoverValue(field.key, val) : '—'
                    })
                  }
                }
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
                        {task.id === 'zhaoshang:s4:L9a' ? '移交' : task.code}
                      </span>
                      <span>{task.name}</span>
                    </div>
                    <span className="text-[11px] tabular-nums text-[var(--min-ink-3)]">
                      {formatTime(data.updatedAt)}
                    </span>
                  </div>

                  <dl className="grid gap-x-4 gap-y-1.5 border-t border-[var(--line-soft)] pt-2.5 text-[12px] sm:grid-cols-2">
                    {rows.map((row) => (
                      <div key={row.label} className="flex items-baseline gap-2">
                        <dt className="w-[104px] shrink-0 text-[11.5px] text-[var(--min-ink-3)]">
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

          {canLeaderAct && rejecting ? (
            <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--min-pod)] p-3">
              <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink)]">
                驳回修改原因
              </label>
              <textarea
                className="min-h-[68px] w-full resize-y rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod-soft)] px-3 py-2 text-[12.5px] text-[var(--min-ink)] outline-none focus:border-[var(--min-ink)]"
                placeholder="请填写需补充或修改的内容（如：请补充合作期限与店铺租金）"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line-soft)] px-5 py-3">
          {canLeaderAct ? (
            <>
              {rejecting ? (
                <>
                  <button
                    type="button"
                    className="min-pill-btn"
                    onClick={() => setRejecting(false)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="min-pill-btn border-[var(--min-coral-ink)] text-[var(--min-coral-ink)]"
                    onClick={() => {
                      onRejectHandover?.(
                        customerCase,
                        rejectReason.trim() || '信息需补充修改后重新提交'
                      )
                      onClose()
                    }}
                  >
                    确认驳回给专员
                  </button>
                </>
              ) : (
                <>
                  {onRejectHandover ? (
                    <button
                      type="button"
                      className="min-pill-btn"
                      onClick={() => setRejecting(true)}
                    >
                      驳回修改
                    </button>
                  ) : null}
                  {onHandoverToKefu ? (
                    <button
                      type="button"
                      className="min-pill-btn is-primary"
                      onClick={() => {
                        onHandoverToKefu(customerCase)
                        onClose()
                      }}
                    >
                      移交客服 →
                    </button>
                  ) : null}
                </>
              )}
            </>
          ) : (
            <>
              {canCreateStore ? (
                existingStore ? (
                  <>
                    <span className="rounded-full bg-[var(--min-mint-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--min-mint-ink)]">
                      ✓ 已入全门店管理：{existingStore.name}
                    </span>
                    {canSeeGlobalStores ? (
                      <button
                        type="button"
                        className="min-pill-btn"
                        onClick={() => {
                          onClose()
                          navigate('/stores')
                        }}
                      >
                        查看全门店管理 →
                      </button>
                    ) : null}
                  </>
                ) : (
                  <button
                    type="button"
                    className="min-pill-btn is-primary"
                    onClick={() => setImportOpen(true)}
                  >
                    + 一键新增门店
                  </button>
                )
              ) : null}
              {onReturnCurrentStage && curAllowed ? (
                <button
                  type="button"
                  className={canCreateStore && !existingStore ? 'min-pill-btn' : 'min-pill-btn is-primary'}
                  onClick={() => {
                    onReturnCurrentStage(customerCase)
                    onClose()
                  }}
                >
                  返回当前阶段
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <StoreImportModal
        customerCase={importOpen ? customerCase : null}
        onClose={() => setImportOpen(false)}
      />
    </div>,
    document.body
  )
}

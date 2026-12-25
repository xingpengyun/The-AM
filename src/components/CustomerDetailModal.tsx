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

  const btnSecondary =
    'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-black/[0.05] px-4 text-[13px] font-medium text-[var(--neutral-12)] transition-all hover:bg-black/[0.09] active:scale-[0.985] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]'
  const btnPrimary =
    'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--primary)] px-4 text-[13px] font-medium text-[var(--primary-foreground)] shadow-[0_6px_18px_-6px_rgba(79,70,229,0.55)] transition-all hover:brightness-105 active:scale-[0.985]'
  const btnDanger =
    'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-rose-500 px-4 text-[13px] font-medium text-white shadow-[0_6px_18px_-6px_rgba(244,63,94,0.45)] transition-all hover:brightness-105 active:scale-[0.985]'

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/36 p-4 backdrop-blur-[10px]"
      role="dialog"
      aria-modal="true"
      aria-label={`客户详情：${customerCase.title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-[700px] flex-col overflow-hidden rounded-[22px] bg-[#f8f9fb]/92 ring-1 ring-inset ring-white/80 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_32px_72px_-16px_rgba(15,23,42,0.28)] dark:bg-[#141418]/92 dark:ring-white/10 dark:shadow-[0_32px_72px_-12px_rgba(0,0,0,0.82)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between gap-4 border-b border-black/[0.06] bg-white/70 px-6 py-4.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
          <div className="min-w-0">
            <h2 className="truncate text-[18px] font-semibold tracking-[-0.02em] text-[var(--neutral-12)]">
              {customerCase.title}
            </h2>
            {currentTask ? (
              <p className="mt-1 truncate text-[12px] text-[var(--neutral-11)]">
                {currentTask.name}
                {customerCase.submittedBy ? ` · ${customerCase.submittedBy}` : ''}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭客户详情"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-black/[0.045] text-[15px] text-[var(--neutral-11)] transition-all hover:bg-black/[0.09] hover:text-[var(--neutral-12)] active:scale-[0.96] dark:bg-white/[0.07] dark:hover:bg-white/[0.13]"
          >
            ×
          </button>
        </div>

        {/* 正文内容区 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {customerCase.handoffStatus === 'rejected' && customerCase.rejectReason ? (
            <div className="rounded-[14px] bg-rose-500/10 px-4 py-3 text-[12.5px] leading-relaxed text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              <span className="font-semibold">驳回原因：</span>
              {customerCase.rejectReason}
            </div>
          ) : null}

          {filledSteps.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-[var(--neutral-11)]">
              暂无已填写信息
            </p>
          ) : (
            filledSteps.map(({ task, data }) => {
              const labels = stepFieldLabels(task)
              const isL1 = task.dept === 'zhaoshang' && task.code === 'L1'
              const isHandoverForm =
                Boolean(data.extra && Object.keys(data.extra).length > 0) &&
                task.id !== 'yingjian:s5:4'

              /* 签约移交表：顶部 4 项核心指标 + 按业务语义分组 + 上下结构防折行 */
              if (isHandoverForm && data.extra) {
                const extra = data.extra
                const heroMetrics = [
                  { label: '签约金额', val: extra.contractAmount ? formatHandoverValue('contractAmount', extra.contractAmount) : '—', accent: true },
                  { label: '保证金', val: extra.deposit ? formatHandoverValue('deposit', extra.deposit) : '—', accent: false },
                  { label: '实用面积', val: extra.storeArea ? formatHandoverValue('storeArea', extra.storeArea) : '—', accent: false },
                  { label: '店铺租金', val: extra.rent ? formatHandoverValue('rent', extra.rent) : '—', accent: false }
                ]
                const WIDE_KEYS = new Set([
                  'storeAddress',
                  'deliveryInfo',
                  'concerns',
                  'remark',
                  'coopTerm',
                  'partnerInfo'
                ])

                return (
                  <div key={task.id} className="space-y-4">
                    <div className="flex items-center justify-between px-0.5 text-[12px]">
                      <span className="font-semibold text-[var(--neutral-12)]">{task.name}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--neutral-11)]">
                        {formatTime(data.updatedAt)}
                      </span>
                    </div>

                    {/* 顶部 4 项核心商业指标 */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {heroMetrics.map((m) => (
                        <div
                          key={m.label}
                          className="rounded-[14px] bg-white/90 px-4 py-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] dark:bg-white/[0.045] dark:shadow-none"
                        >
                          <div className="text-[11px] font-medium text-[var(--neutral-11)]">
                            {m.label}
                          </div>
                          <div
                            className={`mt-1.5 truncate font-mono text-[16px] font-semibold tracking-[-0.02em] tabular-nums ${
                              m.accent && m.val !== '—'
                                ? 'text-[var(--primary)]'
                                : 'text-[var(--neutral-12)]'
                            }`}
                          >
                            {m.val}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 按原始分组清晰展示 */}
                    {L9A_HANDOVER_SECTIONS.map((sec) => {
                      const visibleFields = sec.fields.filter(
                        (f) =>
                          !f.visibleWhen ||
                          extra[f.visibleWhen.key] === f.visibleWhen.equals ||
                          Boolean(extra[f.key])
                      )
                      if (visibleFields.length === 0) return null
                      return (
                        <section
                          key={sec.title}
                          className="rounded-[16px] bg-white/85 p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] dark:bg-white/[0.035] dark:shadow-none"
                        >
                          <h3 className="mb-3.5 border-b border-black/[0.05] pb-2.5 text-[12px] font-semibold tracking-[0.01em] text-[var(--neutral-12)] dark:border-white/[0.06]">
                            {sec.title}
                          </h3>
                          <dl className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                            {visibleFields.map((field) => {
                              const rawVal = extra[field.key]
                              const formatted = rawVal
                                ? formatHandoverValue(field.key, rawVal)
                                : '—'
                              const isWide =
                                WIDE_KEYS.has(field.key) || formatted.length > 18
                              return (
                                <div
                                  key={field.key}
                                  className={isWide ? 'sm:col-span-2 lg:col-span-3' : ''}
                                >
                                  <dt className="text-[11px] font-medium text-[var(--neutral-11)]">
                                    {L9A_HANDOVER_LABEL_MAP[field.key] ?? field.label}
                                  </dt>
                                  <dd
                                    className={`mt-1 text-[13.5px] leading-relaxed break-words tabular-nums ${
                                      formatted === '—'
                                        ? 'text-[var(--neutral-11)]/50'
                                        : 'font-medium text-[var(--neutral-12)]'
                                    }`}
                                  >
                                    {formatted}
                                  </dd>
                                </div>
                              )
                            })}
                          </dl>
                        </section>
                      )
                    })}
                  </div>
                )
              }

              const rows: Array<{ label: string; value: string }> = []
              if (isL1) {
                if (data.a) rows.push({ label: labels.a, value: data.a })
                if (data.assignee) rows.push({ label: '分配人员', value: data.assignee })
                if (data.note) rows.push({ label: labels.note, value: data.note })
              } else if (data.extra && Object.keys(data.extra).length > 0) {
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
                if (data.a) rows.push({ label: labels.a, value: data.a })
                if (data.b) rows.push({ label: labels.b, value: data.b })
                if (data.c) rows.push({ label: labels.c, value: data.c })
                if (data.note) rows.push({ label: labels.note, value: data.note })
              }

              return (
                <section
                  key={task.id}
                  className="rounded-[16px] bg-white/85 p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] dark:bg-white/[0.035] dark:shadow-none"
                >
                  <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-black/[0.05] pb-2.5 dark:border-white/[0.06]">
                    <span className="text-[12.5px] font-semibold text-[var(--neutral-12)]">
                      {task.name}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--neutral-11)]">
                      {formatTime(data.updatedAt)}
                    </span>
                  </div>

                  <dl className="grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-2">
                    {rows.map((row) => (
                      <div key={row.label} className={row.value.length > 22 ? 'sm:col-span-2' : ''}>
                        <dt className="text-[11px] font-medium text-[var(--neutral-11)]">
                          {row.label}
                        </dt>
                        <dd className="mt-1 text-[13.5px] font-medium leading-relaxed break-words text-[var(--neutral-12)]">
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
            <div className="rounded-[16px] bg-white/90 p-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] dark:bg-white/[0.04]">
              <label className="mb-2 block text-[12px] font-semibold text-[var(--neutral-12)]">
                驳回修改原因
              </label>
              <textarea
                className="min-h-[76px] w-full resize-y rounded-[12px] border border-black/[0.1] bg-black/[0.02] px-3.5 py-2.5 text-[13px] text-[var(--neutral-12)] outline-none transition-colors focus:border-[var(--primary)] focus:bg-white dark:border-white/[0.12] dark:bg-white/[0.03] dark:focus:bg-white/[0.06]"
                placeholder="请填写需补充或修改的内容（如：请补充合作期限与店铺租金）"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        {/* 底部操作栏 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] bg-white/75 px-6 py-4 dark:border-white/[0.07] dark:bg-white/[0.02]">
          {canLeaderAct ? (
            <div className="ml-auto flex items-center gap-2.5">
              {rejecting ? (
                <>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => setRejecting(false)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className={btnDanger}
                    onClick={() => {
                      onRejectHandover?.(
                        customerCase,
                        rejectReason.trim() || '信息需补充修改后重新提交'
                      )
                      onClose()
                    }}
                  >
                    确认驳回
                  </button>
                </>
              ) : (
                <>
                  {onRejectHandover ? (
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => setRejecting(true)}
                    >
                      驳回修改
                    </button>
                  ) : null}
                  {onHandoverToKefu ? (
                    <button
                      type="button"
                      className={btnPrimary}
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
            </div>
          ) : (
            <>
              {canCreateStore && existingStore ? (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1.5 text-[12px] font-medium text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <path
                      d="M3.5 8.5L6.5 11.5L12.5 4.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="truncate max-w-[240px]">已入台账 · {existingStore.name}</span>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {canCreateStore ? (
                  existingStore ? (
                    canSeeGlobalStores ? (
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => {
                          onClose()
                          navigate('/stores')
                        }}
                      >
                        前往门店台账 →
                      </button>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => setImportOpen(true)}
                    >
                      + 一键新增门店
                    </button>
                  )
                ) : null}
                {onReturnCurrentStage && curAllowed ? (
                  <button
                    type="button"
                    className={canCreateStore && !existingStore ? btnSecondary : btnPrimary}
                    onClick={() => {
                      onReturnCurrentStage(customerCase)
                      onClose()
                    }}
                  >
                    返回当前阶段
                  </button>
                ) : null}
              </div>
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

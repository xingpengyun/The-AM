import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  buildOverdueFineNoticeScript,
  completeOverdueRectifyTask,
  formatDeadlineCountdown,
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import {
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolAccessScope,
  type PatrolCategory,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { toast } from '@/lib/toast'
import { allowedDepartmentsOf, getSession } from '@/utils/auth'

export interface ComplianceOverdueSpecialSectionProps {
  className?: string
  activeCategory?: PatrolCategory | null
  scopeOverride?: Pick<PatrolAccessScope, 'label' | 'matchesReport'>
  hideWhenEmpty?: boolean
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fallback below */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function ComplianceOverdueSpecialSection({
  className = 'dept-node-info',
  activeCategory,
  scopeOverride,
  hideWhenEmpty = false
}: ComplianceOverdueSpecialSectionProps) {
  const session = getSession()
  const rawScope = usePatrolAccessScope()
  const scope = useMemo(
    () => (scopeOverride ? { ...rawScope, ...scopeOverride } : rawScope),
    [rawScope, scopeOverride]
  )
  const allReports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()

  const allowedDepts = allowedDepartmentsOf(session)
  const canAudit = Boolean(
    session &&
      (session.role === 'admin' ||
        allowedDepts === null ||
        allowedDepts.includes('compliance'))
  )
  const operatorName = session?.displayName || session?.username || '合规稽核'

  const [keyword, setKeyword] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 10
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [resolutionType, setResolutionType] = useState<'rectified' | 'fined'>('fined')
  const [resolutionNote, setResolutionNote] = useState('')

  useEffect(() => {
    setCurrentPage(1)
  }, [keyword, activeCategory])

  const reportById = useMemo(
    () => new Map<string, PatrolReportRecord>(allReports.map((r) => [r.id, r])),
    [allReports]
  )

  const overdueRows = useMemo(() => {
    const list: Array<{
      task: PatrolRectifyTask
      report?: PatrolReportRecord
    }> = []

    for (const task of rectifyTasks) {
      const status = getEffectiveRectifyStatus(task)
      if (status !== 'overdue_pending_audit' && status !== 'escalated_special') continue
      const report = reportById.get(task.reportId)
      if (report) {
        if (!scope.matchesReport(report)) continue
        if (activeCategory && report.category !== activeCategory) continue
      } else if (scope.level !== 'all') {
        if (!scope.matchesStoreName(task.storeName, task.inspectorName)) continue
      }
      list.push({ task, report })
    }

    return list.sort((a, b) => b.task.updatedAt.localeCompare(a.task.updatedAt))
  }, [rectifyTasks, reportById, scope, activeCategory])

  const filteredRows = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return overdueRows
    return overdueRows.filter(({ task }) => {
      const hay = [task.storeName, task.region, task.inspectorName, ...task.issues]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [overdueRows, keyword])

  const selectedRow = useMemo(
    () => overdueRows.find((r) => r.task.id === selectedTaskId) ?? null,
    [overdueRows, selectedTaskId]
  )

  useEffect(() => {
    if (!selectedRow) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTaskId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedRow])

  const openDetail = (taskId: string) => {
    setSelectedTaskId(taskId)
    setResolutionType('fined')
    setResolutionNote('')
  }

  const handleCopyScript = async (row: { task: PatrolRectifyTask; report?: PatrolReportRecord }) => {
    const countdown = formatDeadlineCountdown(row.task.deadlineAt)
    const script = buildOverdueFineNoticeScript({
      storeName: row.task.storeName,
      patrolDate: row.report?.patrolDate,
      overdueLabel: countdown.label,
      issues: row.task.issues
    })
    const ok = await copyText(script)
    toast(ok ? '已复制话术，可直接粘贴发送' : '复制失败，请手动复制', ok ? 'success' : 'warning')
  }

  const handleComplete = () => {
    if (!selectedRow) return
    const updated = completeOverdueRectifyTask(
      selectedRow.task.reportId,
      operatorName,
      resolutionType,
      resolutionNote
    )
    if (updated) {
      setSelectedTaskId(null)
      setResolutionNote('')
      toast('已完成闭环，7 天后自动生成线上巡检', 'success')
    }
  }

  if (hideWhenEmpty && overdueRows.length === 0) return null

  const detailModal = (
    <AnimatePresence>
      {selectedRow ? (
        <motion.div
          key="overdue-detail-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={() => setSelectedTaskId(null)}
          className="fixed inset-0 z-[130] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key="overdue-detail-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedRow.task.storeName}超期处理详情`}
            className="flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-[24px] bg-[var(--surface)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] sm:rounded-[22px] dark:bg-[#1a1a1d]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--line-soft)] px-5 pt-4 pb-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[16px] font-bold text-[var(--ink)]">
                    {selectedRow.task.storeName}
                  </h3>
                  <span className="rounded-full bg-[var(--min-coral-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                    {formatDeadlineCountdown(selectedRow.task.deadlineAt).label}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[12px] tabular-nums text-[var(--ink-3)]">
                  <span>{selectedRow.task.region}</span>
                  <span>督导：{selectedRow.task.inspectorName}</span>
                  {selectedRow.report?.patrolDate ? (
                    <span>巡检：{selectedRow.report.patrolDate}</span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)]"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[var(--ink-2)]">
                    未整改项（{selectedRow.task.issues.length}）
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyScript(selectedRow)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--min-amber-soft)] px-3 text-[11.5px] font-semibold text-[var(--min-amber-ink)] transition hover:opacity-90 active:scale-95"
                  >
                    <Ico name="file" size={12} />
                    <span>一键发话术</span>
                  </button>
                </div>
                <ol className="list-decimal space-y-1.5 rounded-2xl bg-[var(--neutral-1)] py-3 pr-4 pl-8 text-[12.5px] leading-relaxed text-[var(--ink-2)] dark:bg-white/[0.04]">
                  {selectedRow.task.issues.length > 0 ? (
                    selectedRow.task.issues.map((issue, idx) => <li key={idx}>{issue}</li>)
                  ) : (
                    <li>请查看巡检报告中的不合规项</li>
                  )}
                </ol>
              </div>

              {canAudit ? (
                <div className="space-y-3 border-t border-[var(--line-soft)] pt-3.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-bold text-[var(--ink-2)]">处理结果</span>
                    <div className="inline-flex rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold">
                      {(
                        [
                          { key: 'fined', label: '已缴罚款' },
                          { key: 'rectified', label: '已补整改' }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setResolutionType(opt.key)}
                          className={`rounded-full px-3 py-1 transition ${
                            resolutionType === opt.key
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="填写整改核实或罚款收款备注…"
                    className="w-full resize-none rounded-2xl bg-[var(--neutral-1)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25 dark:bg-white/[0.05]"
                  />
                </div>
              ) : null}
            </div>

            <footer
              className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--line-soft)] px-5 pt-3"
              style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
            >
              <button
                type="button"
                onClick={() => setSelectedTaskId(null)}
                className="h-9 rounded-full bg-[var(--neutral-3)] px-4 text-[12.5px] font-semibold text-[var(--ink)] transition hover:opacity-90"
              >
                关闭
              </button>
              {canAudit ? (
                <button
                  type="button"
                  onClick={handleComplete}
                  className="h-9 cursor-pointer rounded-full bg-[var(--primary)] px-5 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-95"
                >
                  完成闭环
                </button>
              ) : null}
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  return (
    <>
      <aside className={className} aria-label="超期未整改门店">
        <div className="dept-rec-head">
          <div>
            <span className="dept-info-kicker">超期未整改门店</span>
            <div className="dept-rec-sub">
              {overdueRows.length === 0 ? '暂无超期未整改门店' : `共 ${overdueRows.length} 家`}
            </div>
          </div>
        </div>

        <div className="dept-rec-search">
          <Ico name="search" size={13} />
          <input
            type="search"
            value={keyword}
            placeholder="搜索门店 / 区域 / 督导…"
            aria-label="搜索超期未整改门店"
            onChange={(e) => setKeyword(e.target.value)}
          />
          {keyword ? (
            <button
              type="button"
              className="dept-rec-search-clear"
              aria-label="清空搜索"
              onClick={() => setKeyword('')}
            >
              ×
            </button>
          ) : null}
        </div>

        <div className="dept-rec-list">
          {filteredRows.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] font-medium text-[var(--ink-3)]">
              {overdueRows.length === 0 ? '暂无超期未整改门店' : '未匹配到相关门店'}
            </div>
          ) : (
            <div className="space-y-3 p-3 sm:p-4">
              <div className="space-y-2">
                {(() => {
                  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
                  const safePage = Math.min(currentPage, totalPages)
                  return filteredRows
                    .slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
                    .map(({ task, report }) => {
                      const countdown = formatDeadlineCountdown(task.deadlineAt)
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => openDetail(task.id)}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-[var(--neutral-2)] px-4 py-3 text-left shadow-[var(--shadow-sm)] transition hover:shadow-md active:scale-[0.99]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[14px] font-bold text-[var(--ink)]">
                                {task.storeName}
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                                {countdown.label}
                              </span>
                              <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--ink-2)]">
                                {Math.max(task.issues.length, 1)} 项未改
                              </span>
                            </div>
                            <div className="mt-1 truncate text-[11.5px] tabular-nums text-[var(--ink-3)]">
                              {[task.region, task.inspectorName, report?.patrolDate]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[var(--ink-3)]">
                            <span>详情</span>
                            <Ico name="chevron-right" size={14} />
                          </span>
                        </button>
                      )
                    })
                })()}
              </div>

              {(() => {
                const totalPages = Math.ceil(filteredRows.length / PAGE_SIZE)
                if (totalPages <= 1) return null
                const safePage = Math.min(currentPage, totalPages)
                const pages: Array<number | 'ellipsis'> = []
                for (let p = 1; p <= totalPages; p++) {
                  if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) {
                    pages.push(p)
                  } else if (pages[pages.length - 1] !== 'ellipsis') {
                    pages.push('ellipsis')
                  }
                }
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-[12px] tabular-nums text-[var(--ink-3)]">
                      共 {filteredRows.length} 家 · 第 {safePage} / {totalPages} 页
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="inline-flex h-8 items-center rounded-lg bg-[var(--neutral-2)] px-3 text-[12px] font-semibold text-[var(--ink)] shadow-[var(--shadow-sm)] transition hover:text-[var(--primary)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                      >
                        上一页
                      </button>
                      {pages.map((p, idx) =>
                        p === 'ellipsis' ? (
                          <span
                            key={`el-${idx}`}
                            className="px-1.5 font-mono text-[12px] text-[var(--ink-3)]"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCurrentPage(p)}
                            className={`grid h-8 min-w-[32px] place-items-center rounded-lg px-2 font-mono text-[12px] font-semibold tabular-nums transition active:scale-[0.96] ${
                              p === safePage
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                : 'bg-[var(--neutral-2)] text-[var(--ink-2)] shadow-[var(--shadow-sm)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="inline-flex h-8 items-center rounded-lg bg-[var(--neutral-2)] px-3 text-[12px] font-semibold text-[var(--ink)] shadow-[var(--shadow-sm)] transition hover:text-[var(--primary)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                )
              })()}
            </div>
          )}
        </div>
      </aside>

      {typeof document !== 'undefined' ? createPortal(detailModal, document.body) : null}
    </>
  )
}

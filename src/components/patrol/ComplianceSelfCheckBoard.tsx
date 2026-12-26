import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  deletePatrolReport,
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { toast } from '@/lib/toast'

export type SelfCheckFilterKey = 'all' | 'passed' | 'issues'

export function isSelfCheckHasIssue(rep: PatrolReportRecord): boolean {
  const failedItems = rep.checklist?.filter((c) => !c.passed).length ?? 0
  return failedItems > 0 || Boolean(rep.issues?.trim()) || (rep.score !== undefined && rep.score < 80)
}

export function useScopedSelfCheckCounts() {
  const reports = usePatrolReports()
  return useMemo(() => {
    const list = reports.filter(isSelfCheckReport)
    const issues = list.filter(isSelfCheckHasIssue).length
    const passed = list.length - issues
    return { total: list.length, passed, issues }
  }, [reports])
}

export function ComplianceSelfCheckBoard({
  filter = 'all',
  headerRight
}: {
  filter?: SelfCheckFilterKey
  headerRight?: ReactNode
}) {
  const scope = usePatrolAccessScope()
  const allReports = usePatrolReports()
  const [searchQuery, setSearchQuery] = useState('')
  const [viewingReport, setViewingReport] = useState<PatrolReportRecord | null>(null)

  useEffect(() => {
    if (!viewingReport) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewingReport(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [viewingReport])

  const selfCheckReports = useMemo(
    () => allReports.filter(isSelfCheckReport),
    [allReports]
  )

  const visibleReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return selfCheckReports.filter((rep) => {
      const hasIssue = isSelfCheckHasIssue(rep)
      if (filter === 'passed' && hasIssue) return false
      if (filter === 'issues' && !hasIssue) return false
      if (!q) return true
      return (
        rep.storeName.toLowerCase().includes(q) ||
        rep.inspectorName.toLowerCase().includes(q) ||
        rep.region.toLowerCase().includes(q) ||
        rep.summary.toLowerCase().includes(q)
      )
    })
  }, [selfCheckReports, filter, searchQuery])

  const handleDelete = (rep: PatrolReportRecord) => {
    deletePatrolReport(rep.id)
    if (viewingReport?.id === rep.id) setViewingReport(null)
    toast(`已删除「${rep.storeName}」自检记录`, 'info')
  }

  const filterTitle =
    filter === 'passed'
      ? '全项合格'
      : filter === 'issues'
        ? '待整改异常'
        : '全部门店自检'

  const modalContent = (
    <AnimatePresence>
      {viewingReport ? (
        <motion.div
          key="selfcheck-detail-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={() => setViewingReport(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="selfcheck-detail-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${viewingReport.storeName}门店自检详情`}
            className="flex max-h-[84vh] w-full max-w-[660px] flex-col overflow-hidden rounded-[22px] bg-[var(--surface)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] dark:bg-[#1a1a1d] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--line-soft)] px-6 pt-5 pb-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[16px] font-bold text-[var(--min-ink)]">
                    {viewingReport.storeName}
                  </h3>
                  {viewingReport.score !== undefined ? (
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                        isSelfCheckHasIssue(viewingReport)
                          ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                          : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                      }`}
                    >
                      {viewingReport.score} 分
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[12px] tabular-nums text-[var(--min-ink-3)]">
                  <span>提交人：{viewingReport.inspectorName}</span>
                  <span>·</span>
                  <span>{viewingReport.submittedAt}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingReport(null)}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <p className="text-[13px] font-medium text-[var(--min-ink)]">
                {viewingReport.summary}
              </p>

              {viewingReport.checklist && viewingReport.checklist.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                    自检核查明细（{viewingReport.checklist.filter((c) => c.passed).length}/
                    {viewingReport.checklist.length} 项合格）
                  </h4>
                  <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                    {viewingReport.checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-3 py-2.5 text-[12.5px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-[var(--min-ink)]">
                            <span className="mr-1.5 text-[11px] font-semibold text-[var(--min-ink-3)]">
                              [{item.group}]
                            </span>
                            {item.title}
                          </div>
                          {item.note ? (
                            <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                              说明：{item.note}
                            </p>
                          ) : null}
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            item.passed
                              ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                              : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                          }`}
                        >
                          {item.passed ? '合格' : '异常'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {viewingReport.issues ? (
                <div className="space-y-1 border-t border-[var(--line-soft)] pt-3">
                  <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">异常与整改说明</h4>
                  <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--min-ink)]">
                    {viewingReport.issues}
                  </p>
                </div>
              ) : null}

              {viewingReport.photos.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--line-soft)] pt-3">
                  <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                    自检现场照片（{viewingReport.photos.length}）
                  </h4>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {viewingReport.photos.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`自检照片 ${idx + 1}`}
                        className="aspect-square w-full rounded-xl object-cover"
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-6 py-3">
              <div>
                {scope.canApproveBypass ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(viewingReport)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Ico name="trash" size={13} />
                    <span>删除记录</span>
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setViewingReport(null)}
                className="inline-flex h-8 items-center rounded-full bg-[var(--neutral-3)] px-4 text-[12px] font-semibold text-[var(--min-ink)] transition hover:opacity-90"
              >
                关闭
              </button>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  return (
    <>
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{filterTitle}</h2>
            <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-ink-2)]">
              {visibleReports.length} 份
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-[220px]">
              <Ico
                name="search"
                size={13}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--min-ink-3)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索门店或提交人…"
                className="h-8.5 w-full rounded-full border border-[var(--neutral-7)] bg-transparent pr-7 pl-8 text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[12px] text-[var(--min-ink-3)]"
                >
                  ×
                </button>
              ) : null}
            </div>
            {headerRight}
          </div>
        </header>

        {visibleReports.length === 0 ? (
          <div className="rounded-2xl bg-[var(--neutral-2)] py-14 text-center shadow-[var(--shadow-sm)]">
            <p className="text-[13.5px] font-semibold text-[var(--min-ink)]">暂无门店自检记录</p>
            <p className="mt-1 text-[12px] text-[var(--min-ink-3)]">
              门店管理层在阿蛮学院提交「门店自检」后将自动同步至此
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleReports.map((rep) => {
              const passed = rep.checklist?.filter((c) => c.passed).length ?? 0
              const total = rep.checklist?.length ?? 0
              const hasIssue = isSelfCheckHasIssue(rep)

              return (
                <article
                  key={rep.id}
                  onClick={() => setViewingReport(rep)}
                  className="group cursor-pointer rounded-2xl bg-[var(--neutral-2)] px-4 py-3.5 shadow-[var(--shadow-sm)] transition hover:shadow-md"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[14px] font-bold text-[var(--min-ink)] transition-colors group-hover:text-[var(--primary)]">
                          {rep.storeName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            hasIssue
                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                              : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                          }`}
                        >
                          {hasIssue ? '待整改' : '全项合格'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                        <span>提交人：{rep.inspectorName}</span>
                        <span>日期：{rep.patrolDate}</span>
                        <span>提交时间：{rep.submittedAt}</span>
                        {total > 0 ? (
                          <span>
                            核查 {passed}/{total} 项合格
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      {rep.score !== undefined ? (
                        <span
                          className={`font-mono text-[14px] font-bold tabular-nums ${
                            hasIssue
                              ? 'text-[var(--min-coral-ink)]'
                              : 'text-[var(--min-mint-ink)]'
                          }`}
                        >
                          {rep.score} 分
                        </span>
                      ) : null}
                      <span className="text-[12px] font-semibold text-[var(--primary)]">
                        查看详情
                      </span>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null}
    </>
  )
}

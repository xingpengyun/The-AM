import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { PatrolDeleteConfirmModal } from '@/components/patrol/PatrolDeleteConfirmModal'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { buildSelfCheckChecklistFromConfig } from '@/data/patrol-config'
import {
  confirmSelfCheckReport,
  deletePatrolReport,
  isSelfCheckArchivedNextDay,
  isSelfCheckReport,
  localTodayIso,
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolChecklistItem,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { getSession } from '@/utils/auth'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { toast } from '@/lib/toast'

export type SelfCheckFilterKey = 'all' | 'passed' | 'issues'
export type SelfCheckShiftFilterKey = 'all' | 'open' | 'close'

export function isSelfCheckHasIssue(rep: PatrolReportRecord): boolean {
  const failedItems =
    rep.checklist?.filter(
      (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
    ).length ?? 0
  const usesCustomScoring = Boolean(rep.checklist?.some((c) => c.selectedScore !== undefined))
  if (usesCustomScoring) {
    return failedItems > 0 || Boolean(rep.issues?.trim()) || (rep.score !== undefined && rep.score < 0)
  }
  const passingScore = getPatrolPassingScore()
  return (
    failedItems > 0 ||
    Boolean(rep.issues?.trim()) ||
    (rep.score !== undefined && rep.score < passingScore)
  )
}

function resolveReportShift(rep: PatrolReportRecord): 'open' | 'close' {
  if (rep.selfCheckShift === 'close') return 'close'
  if (rep.selfCheckShift === 'open') return 'open'
  const text = `${rep.summary} ${rep.issues ?? ''}`
  return /周清|收档|闭店/.test(text) ? 'close' : 'open'
}

function resolveDisplayChecklist(rep: PatrolReportRecord): PatrolChecklistItem[] {
  if (rep.checklist && rep.checklist.length > 0) return rep.checklist
  const shift = resolveReportShift(rep)
  const base = buildSelfCheckChecklistFromConfig(shift)
  const hasIssue = isSelfCheckHasIssue(rep)
  return base.map((item, idx) => ({
    ...item,
    passed: hasIssue && idx === 0 ? false : true,
    note: hasIssue && idx === 0 && rep.issues?.trim() ? rep.issues.trim() : undefined
  }))
}

export function useScopedSelfCheckCounts() {
  const reports = usePatrolReports()
  const scope = usePatrolAccessScope()
  return useMemo(() => {
    const list = reports.filter((r) => isSelfCheckReport(r) && scope.matchesSelfCheck(r))
    const issues = list.filter(isSelfCheckHasIssue).length
    const passed = list.length - issues
    return { total: list.length, passed, issues }
  }, [reports, scope])
}

export function ComplianceSelfCheckBoard({
  filter = 'all',
  headerRight,
  scopeOverride,
  focusStoreTarget = null,
  rightPanel
}: {
  filter?: SelfCheckFilterKey
  headerRight?: ReactNode
  scopeOverride?: {
    label: string
    matchesSelfCheck: (r: PatrolReportRecord) => boolean
  }
  focusStoreTarget?: { storeName: string; reportId?: string; openDrawer?: boolean; nonce: number } | null
  rightPanel?: ReactNode
}) {
  const scope = usePatrolAccessScope()
  const effectiveScopeLabel = scopeOverride?.label ?? scope.label
  const allReports = usePatrolReports()
  const [searchQuery, setSearchQuery] = useState('')
  const [shiftFilter, setShiftFilter] = useState<SelfCheckShiftFilterKey>('all')
  const [dataMode, setDataMode] = useState<'active' | 'all'>('active')
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 10
  const [viewingReport, setViewingReport] = useState<PatrolReportRecord | null>(null)
  const [pendingDeleteReport, setPendingDeleteReport] = useState<PatrolReportRecord | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null)

  const effectiveFilter = filter
  const todayIso = useMemo(() => localTodayIso(), [])

  useEffect(() => {
    setCurrentPage(1)
  }, [effectiveFilter, shiftFilter, dataMode, searchQuery])

  useEffect(() => {
    if (!viewingReport && !lightboxPhoto) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPhoto) setLightboxPhoto(null)
        else setViewingReport(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [viewingReport, lightboxPhoto])

  const selfCheckReports = useMemo(() => {
    const matcher = scopeOverride?.matchesSelfCheck ?? scope.matchesSelfCheck
    return allReports.filter((r) => isSelfCheckReport(r) && matcher(r))
  }, [allReports, scope, scopeOverride])

  const activeSelfCheckReports = useMemo(
    () => selfCheckReports.filter((r) => !isSelfCheckArchivedNextDay(r, todayIso)),
    [selfCheckReports, todayIso]
  )

  const visibleReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const sourceReports = dataMode === 'all' ? selfCheckReports : activeSelfCheckReports
    return sourceReports.filter((rep) => {
      const hasIssue = isSelfCheckHasIssue(rep)
      if (effectiveFilter === 'passed' && hasIssue) return false
      if (effectiveFilter === 'issues' && !hasIssue) return false
      const shift = resolveReportShift(rep)
      if (shiftFilter === 'open' && shift === 'close') return false
      if (shiftFilter === 'close' && shift !== 'close') return false
      if (!q) return true
      return (
        rep.storeName.toLowerCase().includes(q) ||
        rep.inspectorName.toLowerCase().includes(q) ||
        rep.region.toLowerCase().includes(q) ||
        rep.summary.toLowerCase().includes(q)
      )
    })
  }, [selfCheckReports, activeSelfCheckReports, dataMode, effectiveFilter, shiftFilter, searchQuery])

  useEffect(() => {
    if (!focusStoreTarget) return
    const matched =
      (focusStoreTarget.reportId
        ? selfCheckReports.find((r) => r.id === focusStoreTarget.reportId)
        : undefined) ??
      (focusStoreTarget.storeName
        ? selfCheckReports.find((r) => r.storeName === focusStoreTarget.storeName)
        : undefined)
    if (!matched) return
    if (isSelfCheckArchivedNextDay(matched, todayIso)) {
      setDataMode('all')
    }
    setShiftFilter('all')
    setSearchQuery(matched.storeName)
    if (focusStoreTarget.openDrawer) {
      setViewingReport(matched)
    }
  }, [focusStoreTarget, selfCheckReports, todayIso])

  const handleDelete = (rep: PatrolReportRecord) => {
    setPendingDeleteReport(rep)
  }

  const confirmDeleteSelfCheck = () => {
    if (!pendingDeleteReport) return
    const target = pendingDeleteReport
    setPendingDeleteReport(null)
    deletePatrolReport(target.id)
    if (viewingReport?.id === target.id) setViewingReport(null)
    toast(`已删除「${target.storeName}」自检记录`, 'info')
  }

  const filterTitle =
    effectiveFilter === 'passed'
      ? '全项合格'
      : effectiveFilter === 'issues'
        ? '待整改异常'
        : '门店自检'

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
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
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
            className="flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-t-[24px] bg-[var(--surface)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] sm:max-h-[84vh] sm:rounded-[22px] dark:bg-[#1a1a1d] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--line-soft)] px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-3.5">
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

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {(() => {
                const detailChecklist = resolveDisplayChecklist(viewingReport)
                const shiftLabel =
                  resolveReportShift(viewingReport) === 'close' ? '周清' : '自检表'
                const passedCnt = detailChecklist.filter((c) => c.passed).length
                return (
                  <>
                    {/* 基础信息概览 */}
                    <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--neutral-1)] p-3 text-[12px] sm:grid-cols-4 dark:bg-[#141416]">
                      <div>
                        <div className="text-[11px] text-[var(--min-ink-3)]">自检班次</div>
                        <div className="mt-0.5 font-semibold text-[var(--min-ink)]">{shiftLabel}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[var(--min-ink-3)]">所属区域</div>
                        <div className="mt-0.5 truncate font-semibold text-[var(--min-ink)]">
                          {viewingReport.region || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[var(--min-ink-3)]">自检日期</div>
                        <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--min-ink)]">
                          {viewingReport.patrolDate}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[var(--min-ink-3)]">核查通过</div>
                        <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--min-ink)]">
                          {passedCnt} / {detailChecklist.length} 项
                        </div>
                      </div>
                    </div>

                    {viewingReport.summary ? (
                      <p className="text-[13px] leading-relaxed text-[var(--min-ink-2)]">
                        {viewingReport.summary}
                      </p>
                    ) : null}

                    {/* 逐项自检核查明细 */}
                    <div className="space-y-1.5">
                      <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                        自检核查明细（{passedCnt}/{detailChecklist.length} 项合格）
                      </h4>
                      <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                        {detailChecklist.map((item, idx) => (
                          <div
                            key={item.id}
                            className="space-y-2 py-2.5 text-[12.5px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--min-ink-3)]">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <span className="truncate text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                                  {item.group}
                                </span>
                              </div>
                              {item.notApplicable ? (
                                <span className="shrink-0 rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                                  不适用
                                </span>
                              ) : item.selectedScore !== undefined ? (
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                    item.selectedScore < 0
                                      ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                      : item.selectedScore > 0
                                        ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                        : 'bg-[var(--neutral-3)] text-[var(--min-ink-2)]'
                                  }`}
                                >
                                  {item.selectedScore > 0 ? `+${item.selectedScore}分` : `${item.selectedScore}分`}
                                </span>
                              ) : (
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                    item.passed
                                      ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                      : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                  }`}
                                >
                                  {item.passed ? '合格' : '异常'}
                                </span>
                              )}
                            </div>
                            <p className="whitespace-pre-line text-[13px] leading-[1.55] font-medium text-[var(--min-ink)]">
                              {item.title}
                            </p>
                            {item.note ? (
                              <p className="text-[12px] text-[var(--min-coral-ink)]">
                                说明：{item.note}
                              </p>
                            ) : null}
                            {item.photos && item.photos.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-2">
                                {item.photos.map((src, pIdx) => (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => setLightboxPhoto(src)}
                                    className="relative h-14 w-14 overflow-hidden rounded-lg bg-[var(--neutral-3)] transition hover:opacity-90"
                                  >
                                    <img
                                      src={src}
                                      alt={`${item.group}现场照 ${pIdx + 1}`}
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )
              })()}

              {viewingReport.issues ? (
                <div className="space-y-1 border-t border-[var(--line-soft)] pt-3">
                  <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">自检备注</h4>
                  <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--min-ink)]">
                    {viewingReport.issues}
                  </p>
                </div>
              ) : null}

              {(() => {
                const checklistPhotoSet = new Set(
                  (viewingReport.checklist ?? []).flatMap((c) => c.photos ?? [])
                )
                const extraPhotos = viewingReport.photos.filter(
                  (src) => !checklistPhotoSet.has(src)
                )
                if (extraPhotos.length === 0) return null
                return (
                  <div className="space-y-2 border-t border-[var(--line-soft)] pt-3">
                    <h4 className="text-[12px] font-bold text-[var(--min-ink-2)]">
                      其他现场附件（{extraPhotos.length}）
                    </h4>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {extraPhotos.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightboxPhoto(src)}
                          className="group relative aspect-square overflow-hidden rounded-xl"
                        >
                          <img
                            src={src}
                            alt={`自检照片 ${idx + 1}`}
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>

            <footer
              className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-4 pt-3 sm:px-6 sm:py-3"
              style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
            >
              <div>
                {scope.canDeleteReport ? (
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
              <div className="flex items-center gap-2">
                {viewingReport.supervisorConfirmedAt ? (
                  <span className="inline-flex h-8 items-center rounded-full bg-[var(--min-mint-soft)] px-3 text-[11.5px] font-semibold text-[var(--min-mint-ink)]">
                    已由 {viewingReport.supervisorConfirmedBy ?? '督导'} 确认
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const s = getSession()
                      const updated = confirmSelfCheckReport(
                        viewingReport.id,
                        s?.displayName || s?.username || '区域督导'
                      )
                      if (updated) {
                        setViewingReport(updated)
                        toast('已确认本次门店自检', 'success')
                      }
                    }}
                    className="inline-flex h-8 items-center rounded-full bg-[var(--primary)] px-4 text-[12px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-95"
                  >
                    督导确认
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingReport(null)}
                  className="inline-flex h-8 items-center rounded-full bg-[var(--neutral-3)] px-4 text-[12px] font-semibold text-[var(--min-ink)] transition hover:opacity-90"
                >
                  关闭
                </button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  return (
    <>
      <div
        className={
          rightPanel
            ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_520px] xl:items-stretch xl:gap-5'
            : 'space-y-4'
        }
      >
        <div
          className={
            rightPanel
              ? 'flex min-w-0 flex-col justify-between space-y-4 xl:min-h-[680px]'
              : 'space-y-4'
          }
        >
          <div className="space-y-4">
            <header className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{filterTitle}</h2>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-ink-2)]">
              {visibleReports.length} 份
            </span>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--primary)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
              {effectiveScopeLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 当前 / 全部数据切换（已确认次日自动归入全部数据） */}
            <div className="inline-flex items-center rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold dark:bg-[#242428]">
              {(
                [
                  { key: 'active', label: '当前' },
                  {
                    key: 'all',
                    label:
                      selfCheckReports.length > activeSelfCheckReports.length
                        ? `全部数据 ${selfCheckReports.length}`
                        : '全部数据'
                  }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDataMode(opt.key)}
                  className={`rounded-full px-2.5 py-1 tabular-nums transition ${
                    dataMode === opt.key
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* 自检表 / 周清筛选 */}
            <div className="inline-flex items-center rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold dark:bg-[#242428]">
              {(
                [
                  { key: 'all', label: '全部' },
                  { key: 'open', label: '自检表' },
                  { key: 'close', label: '周清' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setShiftFilter(opt.key)}
                  className={`rounded-full px-2.5 py-1 transition ${
                    shiftFilter === opt.key
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-[210px]">
              <Ico
                name="search"
                size={13}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--min-ink-3)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索门店、区域或提交人…"
                className="h-9 w-full rounded-xl bg-[var(--neutral-1)] pr-7 pl-8 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25 sm:h-8.5 sm:rounded-full sm:text-[12px] dark:bg-white/[0.06]"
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
            {dataMode === 'active' && selfCheckReports.length > 0 ? (
              <button
                type="button"
                onClick={() => setDataMode('all')}
                className="mt-3 inline-flex h-8 items-center rounded-full bg-[var(--primary)]/12 px-4 text-[12px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/20 active:scale-95"
              >
                查看全部数据（{selfCheckReports.length}）
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleReports
              .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
              .map((rep) => {
              const passed = rep.checklist?.filter((c) => c.passed).length ?? 0
              const total = rep.checklist?.length ?? 0
              const hasIssue = isSelfCheckHasIssue(rep)
              const shiftLabel = rep.selfCheckShift === 'close' ? '周清' : '自检表'

              return (
                <article
                  key={rep.id}
                  onClick={() => setViewingReport(rep)}
                  className="group cursor-pointer rounded-2xl bg-[var(--neutral-2)] px-4 py-3.5 shadow-[var(--shadow-sm)] transition hover:shadow-md"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                          <h3 className="truncate text-[14.5px] font-bold text-[var(--min-ink)] transition-colors group-hover:text-[var(--primary)] sm:text-[14px]">
                            {rep.storeName}
                          </h3>
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              rep.selfCheckShift === 'close'
                                ? 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
                                : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                            }`}
                          >
                            {shiftLabel}
                          </span>
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              hasIssue
                                ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                            }`}
                          >
                            {hasIssue ? '有异常' : '全项合格'}
                          </span>
                          {rep.region && rep.region !== '门店自检' ? (
                            <span className="text-[11.5px] text-[var(--min-ink-3)]">
                              {rep.region}
                            </span>
                          ) : null}
                        </div>
                        {rep.score !== undefined ? (
                          <span
                            className={`shrink-0 whitespace-nowrap font-mono text-[14px] font-bold tabular-nums sm:hidden ${
                              hasIssue
                                ? 'text-[var(--min-coral-ink)]'
                                : 'text-[var(--min-mint-ink)]'
                            }`}
                          >
                            {rep.score} 分
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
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

                    <div className="flex shrink-0 items-center justify-between gap-2.5 border-t border-[var(--line-soft)] pt-2.5 sm:justify-end sm:border-0 sm:pt-0">
                      {rep.supervisorConfirmedAt ? (
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-mint-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-mint-ink)]">
                          督导已确认
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            const s = getSession()
                            confirmSelfCheckReport(
                              rep.id,
                              s?.displayName || s?.username || '区域督导'
                            )
                            toast(`已确认「${rep.storeName}」本次自检`, 'success')
                          }}
                          className="inline-flex min-h-[34px] shrink-0 items-center rounded-full bg-[var(--primary)] px-3 text-[11.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-90 active:scale-95 sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-[11px]"
                        >
                          督导确认
                        </button>
                      )}
                      {rep.score !== undefined ? (
                        <span
                          className={`hidden font-mono text-[14px] font-bold tabular-nums sm:inline ${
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

                  {rep.photos.length > 0 ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {rep.photos.slice(0, 6).map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setLightboxPhoto(src)
                          }}
                          className="relative h-14 w-14 overflow-hidden rounded-xl bg-[var(--neutral-3)] transition hover:opacity-90 active:scale-95"
                        >
                          <img
                            src={src}
                            alt={`${rep.storeName}自检照片 ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                      {rep.photos.length > 6 ? (
                        <span className="grid h-14 w-14 place-items-center rounded-xl bg-[var(--neutral-3)] font-mono text-[12px] font-bold tabular-nums text-[var(--min-ink-2)]">
                          +{rep.photos.length - 6}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
          </div>

        {/* 分页栏（每页 10 条） */}
        {(() => {
          const totalPages = Math.ceil(visibleReports.length / PAGE_SIZE)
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
              <span className="font-mono text-[12px] tabular-nums text-[var(--min-ink-3)]">
                共 {visibleReports.length} 条 · 第 {safePage} / {totalPages} 页
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 items-center rounded-lg bg-[var(--neutral-2)] px-3 text-[12px] font-semibold text-[var(--min-ink)] shadow-[var(--shadow-sm)] transition hover:text-[var(--primary)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                >
                  上一页
                </button>
                {pages.map((p, idx) =>
                  p === 'ellipsis' ? (
                    <span
                      key={`el-${idx}`}
                      className="px-1.5 font-mono text-[12px] text-[var(--min-ink-3)]"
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
                          : 'bg-[var(--neutral-2)] text-[var(--min-ink-2)] shadow-[var(--shadow-sm)] hover:text-[var(--min-ink)]'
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
                  className="inline-flex h-8 items-center rounded-lg bg-[var(--neutral-2)] px-3 text-[12px] font-semibold text-[var(--min-ink)] shadow-[var(--shadow-sm)] transition hover:text-[var(--primary)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            </div>
          )
        })()}
        </div>
        {rightPanel ? (
          <div className="min-w-0 xl:h-[680px]">
            {rightPanel}
          </div>
        ) : null}
      </div>

      {typeof document !== 'undefined' && lightboxPhoto
        ? createPortal(
            <div
              onClick={() => setLightboxPhoto(null)}
              className="fixed inset-0 z-[140] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
            >
              <img
                src={lightboxPhoto}
                alt="现场照片大图"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
              />
            </div>,
            document.body
          )
        : null}

      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null}

      <PatrolDeleteConfirmModal
        open={Boolean(pendingDeleteReport)}
        title="确认删除自检记录？"
        description={
          pendingDeleteReport
            ? `删除「${pendingDeleteReport.storeName}」（${pendingDeleteReport.patrolDate}）的自检记录后无法恢复。`
            : ''
        }
        onCancel={() => setPendingDeleteReport(null)}
        onConfirm={confirmDeleteSelfCheck}
      />
    </>
  )
}

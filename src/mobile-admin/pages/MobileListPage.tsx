import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { springSnappy } from '@/lib/motion'
import { isSelfCheckHasIssue } from '@/components/patrol/ComplianceSelfCheckBoard'
import { getPatrolPassingScore } from '@/data/patrol-config'
import {
  approveRectifyTask,
  formatDeadlineCountdown,
  formatRectifyHoursSummary,
  getEffectiveRectifyStatus,
  rejectRectifyTask,
  resolveTaskItemRectifications,
  reviewItemRectify,
  usePatrolRectifyTasks
} from '@/data/patrol-rectify'
import {
  confirmSelfCheckReport,
  PATROL_CATEGORY_BY_KEY,
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { allowedDepartmentsOf, getSession } from '@/utils/auth'
import MobileBottomSheet from '../components/MobileBottomSheet'

type TodoTabKey = 'all' | 'patrol' | 'self_check'

const PAGE_SIZE = 12

function hasPatrolRectification(rep: PatrolReportRecord): boolean {
  if (isSelfCheckReport(rep)) return isSelfCheckHasIssue(rep)
  const failedItems =
    rep.checklist?.filter(
      (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
    ).length ?? 0
  const passingScore = getPatrolPassingScore()
  return (
    failedItems > 0 ||
    Boolean(rep.issues?.trim()) ||
    (rep.score !== undefined && rep.score < passingScore)
  )
}

function failedChecklistOf(rep: PatrolReportRecord) {
  return (
    rep.checklist?.filter(
      (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
    ) ?? []
  )
}

/**
 * 移动端底栏「待办」：区域整改待跟进列表（巡店异常整改 + 门店自检异常）
 * - 严格按当前账号的区域权限范围过滤（usePatrolAccessScope）
 * - 标签与状态同顶行、正文满宽，杜绝窄屏孤字换行
 */
export default function MobileListPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const isDark = useWorkspaceTheme() === 'dark'
  const scope = usePatrolAccessScope()
  const allReports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()
  const session = getSession()
  const operatorName = session?.displayName || session?.username || '督导'
  const rectifyByReportId = useMemo(
    () => new Map(rectifyTasks.map((t) => [t.reportId, t])),
    [rectifyTasks]
  )

  const initialQuery = useMemo(
    () => new URLSearchParams(location.search).get('q') ?? '',
    [location.search]
  )
  const initialReportId = useMemo(
    () => new URLSearchParams(location.search).get('reportId') ?? '',
    [location.search]
  )
  const focusNonce = useMemo(
    () => new URLSearchParams(location.search).get('_focus') ?? '',
    [location.search]
  )
  const initialTab = useMemo<TodoTabKey | null>(() => {
    const raw = new URLSearchParams(location.search).get('tab')
    if (raw === 'patrol') return 'patrol'
    if (raw === 'selfcheck' || raw === 'self_check') return 'self_check'
    return null
  }, [location.search])
  const [tab, setTab] = useState<TodoTabKey>(() => initialTab ?? 'all')
  const [keyword, setKeyword] = useState(initialQuery)

  useEffect(() => {
    if (initialQuery) setKeyword(initialQuery)
    if (initialTab) setTab(initialTab)
  }, [initialQuery, initialTab])
  const [activeReport, setActiveReport] = useState<PatrolReportRecord | null>(null)

  /* 从邮件推送携带 reportId 跳转过来时，自动定位并弹出对应门店的整改详情抽屉 */
  useEffect(() => {
    if (!initialReportId) return
    const matched = allReports.find((r) => r.id === initialReportId)
    if (matched) {
      setActiveReport(matched)
    }
  }, [initialReportId, focusNonce, allReports])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const scopedTodoItems = useMemo(() => {
    const list: Array<{
      report: PatrolReportRecord
      kind: 'patrol' | 'self_check'
      failedCount: number
      categoryLabel: string
    }> = []

    for (const rep of allReports) {
      const isSelf = isSelfCheckReport(rep)
      /* 合规管理部不需要看门店自检/周清待办 */
      if (isSelf && !scope.canSeeSelfCheck) continue
      const allowed = isSelf ? scope.matchesSelfCheck(rep) : scope.matchesReport(rep)
      if (!allowed) continue
      if (isSelf) {
        if (rep.supervisorConfirmedAt) continue
      } else {
        const wf = rectifyByReportId.get(rep.id)
        if (wf) {
          const eff = getEffectiveRectifyStatus(wf)
          if (eff === 'approved' || eff === 'audit_dismissed') continue
        }
      }
      const hasIssue = hasPatrolRectification(rep)
      const needsConfirm = isSelf && !rep.supervisorConfirmedAt
      if (!hasIssue && !needsConfirm) continue
      const failedCount = failedChecklistOf(rep).length
      const categoryLabel = isSelf
        ? hasIssue
          ? rep.selfCheckShift === 'close'
            ? '周清异常'
            : '自检异常'
          : rep.selfCheckShift === 'close'
            ? '周清待确认'
            : '自检待确认'
        : `${PATROL_CATEGORY_BY_KEY[rep.category]?.moduleLabel ?? '巡店'}整改`
      list.push({
        report: rep,
        kind: isSelf ? 'self_check' : 'patrol',
        failedCount,
        categoryLabel
      })
    }

    return list.sort((a, b) =>
      (b.report.submittedAt || b.report.patrolDate).localeCompare(
        a.report.submittedAt || a.report.patrolDate
      )
    )
  }, [allReports, scope, rectifyByReportId])

  const counts = useMemo(() => {
    let patrol = 0
    let selfCheck = 0
    for (const item of scopedTodoItems) {
      if (item.kind === 'self_check') selfCheck += 1
      else patrol += 1
    }
    return { all: scopedTodoItems.length, patrol, self_check: selfCheck }
  }, [scopedTodoItems])

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return scopedTodoItems.filter((item) => {
      if (tab !== 'all' && item.kind !== tab) return false
      if (!q) return true
      const r = item.report
      const hay = `${r.storeName} ${r.region} ${r.inspectorName} ${r.issues ?? ''} ${r.summary}`.toLowerCase()
      return hay.includes(q)
    })
  }, [scopedTodoItems, tab, keyword])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [tab, keyword])

  const hasMore = visibleCount < filteredItems.length

  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredItems.length))
        }
      },
      { rootMargin: '120px' }
    )
    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [hasMore, filteredItems.length])

  const displayList = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  )

  const cardSurface = 'm-surface-card'

  const activeFailedItems = useMemo(
    () => (activeReport ? failedChecklistOf(activeReport) : []),
    [activeReport]
  )

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2 px-0.5 pt-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">整改待办</h1>
          <span
            className={cn(
              'grid h-5 min-w-[22px] place-items-center rounded-full px-1.5 font-mono text-[11px] font-bold tabular-nums',
              isDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-500/12 text-rose-600'
            )}
          >
            {filteredItems.length}
          </span>
        </div>

        <span className="truncate rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)]">
          {scope.label}
        </span>
      </header>

      {/* 三档类型筛选（带弹簧滑动底块） */}
      <div
        className={cn(
          'grid grid-cols-3 gap-1 rounded-[14px] p-1',
          isDark ? 'bg-[#1c1c21]' : 'bg-[#E6E8EE]'
        )}
      >
        {(
          [
            { key: 'all', label: `全部 ${counts.all}` },
            { key: 'patrol', label: `巡店整改 ${counts.patrol}` },
            { key: 'self_check', label: `自检待办 ${counts.self_check}` }
          ] as const
        ).map((item) => {
          const active = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'relative h-9 cursor-pointer rounded-[11px] text-[12px] font-semibold tabular-nums transition-colors active:scale-95',
                active
                  ? isDark
                    ? 'text-white'
                    : 'text-[var(--ink)]'
                  : 'text-[var(--ink-3)]'
              )}
            >
              {active ? (
                <motion.span
                  layoutId="m-list-tab-pill"
                  transition={springSnappy}
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-0 rounded-[11px]',
                    isDark
                      ? 'bg-[var(--primary)] shadow-xs'
                      : 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                  )}
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* 搜索条 */}
      <div className={cn('flex items-center gap-2.5 rounded-[16px] px-3.5 py-2.5', cardSurface)}>
        <Ico name="search" size={15} className="shrink-0 text-[var(--primary)]" />
        <input
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索门店、区域或待整改问题…"
          className="w-full bg-transparent text-[14px] text-[var(--ink)] outline-none placeholder:text-[13px] placeholder:text-[var(--ink-3)]"
        />
      </div>

      {/* 整改待跟进列表 */}
      {displayList.length === 0 ? (
        <div
          className={cn(
            'rounded-[20px] p-10 text-center text-[13px] text-[var(--ink-3)]',
            cardSurface
          )}
        >
          当前区域暂无待跟进的整改项
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayList.map(({ report, kind, failedCount, categoryLabel }) => (
            <button
              key={report.id}
              type="button"
              onClick={() => setActiveReport(report)}
              className={cn(
                'm-virt-card w-full cursor-pointer rounded-[20px] p-4 text-left transition-transform duration-150 active:scale-[0.985]',
                cardSurface
              )}
            >
              {/* 第一行：分类标签 + 得分/异常数胶囊 */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      kind === 'self_check'
                        ? isDark
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-amber-500/12 text-amber-700'
                        : isDark
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-rose-500/12 text-rose-600'
                    )}
                  >
                    {categoryLabel}
                  </span>
                  {kind === 'self_check' ? (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                        report.supervisorConfirmedAt
                          ? isDark
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-500/12 text-emerald-700'
                          : isDark
                            ? 'bg-amber-500/18 text-amber-300'
                            : 'bg-amber-500/12 text-amber-700'
                      )}
                    >
                      {report.supervisorConfirmedAt ? '已确认' : '待督导确认'}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums">
                  {failedCount > 0 ? (
                    <span className="text-rose-500 dark:text-rose-400">
                      {failedCount} 项待改
                    </span>
                  ) : null}
                  {report.score !== undefined ? (
                    <span className={isDark ? 'text-white/75' : 'text-[#334155]'}>
                      {report.score} 分
                    </span>
                  ) : null}
                </div>
              </div>

              {/* 第二行：满宽门店名 */}
              <div className="mt-2 text-[15.5px] font-semibold tracking-[-0.01em]">
                {report.storeName}
              </div>

              {/* 第三行：满宽问题摘要 */}
              {report.issues?.trim() || report.summary ? (
                <p
                  className={cn(
                    'mt-1.5 line-clamp-2 text-[13px] leading-[1.55]',
                    isDark ? 'text-white/65' : 'text-[#475569]'
                  )}
                >
                  {report.issues?.trim() || report.summary}
                </p>
              ) : null}

              {/* 第四行：区域 + 提交人 + 日期 */}
              <div
                className={cn(
                  'mt-3 flex items-center justify-between gap-2 text-[11.5px] tabular-nums',
                  isDark ? 'text-white/45' : 'text-[#64748B]'
                )}
              >
                <span className="truncate">
                  {report.region ? `${report.region} · ` : ''}
                  {report.inspectorName}
                </span>
                <span className="shrink-0 font-mono">{report.patrolDate}</span>
              </div>
            </button>
          ))}

          {hasMore ? (
            <div
              ref={sentinelRef}
              className="py-2 text-center text-[12px] text-[#64748B] dark:text-white/45"
            >
              加载更多…
            </div>
          ) : (
            <div className="py-2 text-center text-[11.5px] text-[#64748B] dark:text-white/45">
              已显示全部 {filteredItems.length} 条待跟进
            </div>
          )}
        </div>
      )}

      {/* 底部整改详情抽屉 */}
      <MobileBottomSheet
        open={Boolean(activeReport)}
        onOpenChange={(open) => {
          if (!open) setActiveReport(null)
        }}
        title={activeReport?.storeName ?? '整改详情'}
        footer={
          activeReport ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveReport(null)}
                className={cn(
                  'h-11 rounded-[14px] text-[13.5px] font-semibold active:scale-95',
                  isDark ? 'bg-white/[0.08] text-white' : 'bg-slate-900/[0.06] text-[#1E293B]'
                )}
              >
                关闭
              </button>
              <button
                type="button"
                onClick={() => {
                  const encodedStore = encodeURIComponent(activeReport.storeName)
                  const encodedId = encodeURIComponent(activeReport.id)
                  const allowedDepts = allowedDepartmentsOf(session)
                  const canOpenQuyu = Boolean(
                    session &&
                      (session.role === 'admin' ||
                        allowedDepts === null ||
                        allowedDepts.includes('quyu'))
                  )
                  const target = isSelfCheckReport(activeReport)
                    ? `/dept/quyu?stage=self_check&store=${encodedStore}&reportId=${encodedId}&_focus=${Date.now()}`
                    : canOpenQuyu
                      ? `/dept/quyu?stage=patrol_reports&store=${encodedStore}&reportId=${encodedId}&_focus=${Date.now()}`
                      : `/dept/compliance?stage=s8&store=${encodedStore}&reportId=${encodedId}&_focus=${Date.now()}`
                  setActiveReport(null)
                  navigate(target)
                }}
                className="h-11 rounded-[14px] bg-[var(--primary)] text-[13.5px] font-semibold text-white transition-transform active:scale-95"
              >
                {isSelfCheckReport(activeReport) ? '查看自检报告' : '查看运营部报告'}
              </button>
            </div>
          ) : null
        }
      >
        {activeReport ? (
          <div className="space-y-3 pb-2 text-[13px]">
            <div
              className={cn(
                'flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-[12px]',
                isDark ? 'bg-white/[0.05]' : 'bg-slate-900/[0.04]'
              )}
            >
              <span>
                {activeReport.inspectorName} · {activeReport.patrolDate}
              </span>
              {activeReport.score !== undefined ? (
                <span className="font-mono font-bold text-rose-500">
                  {activeReport.score} 分
                </span>
              ) : null}
            </div>

            {activeReport.issues?.trim() ? (
              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold text-[var(--min-ink-3)]">异常说明</div>
                <div className="space-y-1.5">
                  {activeReport.issues
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 leading-[1.6] text-[var(--min-ink)]"
                      >
                        <span className="mt-[2px] shrink-0 font-mono text-[11px] font-semibold tabular-nums text-rose-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-line">{line}</span>
                      </div>
                    ))}
                </div>
              </div>
            ) : null}

            {activeReport && isSelfCheckReport(activeReport) ? (
              <div
                className={cn(
                  'space-y-2.5 rounded-[16px] p-3.5',
                  isDark ? 'bg-white/[0.05]' : 'bg-[#F4F4F5]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold">督导确认收到</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      activeReport.supervisorConfirmedAt
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {activeReport.supervisorConfirmedAt
                      ? `已由 ${activeReport.supervisorConfirmedBy ?? '督导'} 确认收到`
                      : '待督导确认收到'}
                  </span>
                </div>
                {!activeReport.supervisorConfirmedAt ? (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = confirmSelfCheckReport(activeReport.id, operatorName)
                      if (updated) {
                        setActiveReport(updated)
                        toast('已确认收到本次自检', 'success')
                      }
                    }}
                    className="h-10 w-full rounded-[12px] bg-[var(--primary)] text-[13px] font-semibold text-white active:scale-95"
                  >
                    督导确认收到
                  </button>
                ) : null}
              </div>
            ) : null}

            {activeReport && !isSelfCheckReport(activeReport)
              ? (() => {
                  const wf = rectifyByReportId.get(activeReport.id)
                  if (!wf) return null
                  const eff = getEffectiveRectifyStatus(wf)
                  const countdown = formatDeadlineCountdown(wf.deadlineAt)
                  const displayItems = resolveTaskItemRectifications(wf, activeReport)
                  const hoursSummary = formatRectifyHoursSummary(
                    displayItems.length > 0
                      ? displayItems.map((i) => i.rectifyHours)
                      : [wf.rectifyHours]
                  )
                  return (
                    <div
                      className={cn(
                        'space-y-2.5 rounded-[16px] p-3.5',
                        isDark ? 'bg-white/[0.05]' : 'bg-[#F4F4F5]'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[12px] font-bold">门店整改回传</span>
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                            eff === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : eff === 'submitted'
                                ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
                                : eff === 'overdue_pending_audit' || eff === 'escalated_special'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {eff === 'approved'
                            ? '整改已完成'
                            : eff === 'submitted'
                              ? '待督导确认'
                              : eff === 'escalated_special'
                                ? '稽核已转专项'
                                : eff === 'overdue_pending_audit'
                                  ? `${countdown.label} · 待稽核`
                                  : `${hoursSummary} · ${countdown.label}`}
                        </span>
                      </div>
                      {displayItems.length > 0 ? (
                        <div className="space-y-2">
                          {displayItems.map((entry, idx) => {
                            const itemCd = formatDeadlineCountdown(entry.deadlineAt)
                            const itemHourTag =
                              entry.rectifyHours <= 0 ? '立即整改' : `限${entry.rectifyHours}h`
                            const itemCls =
                              entry.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : entry.status === 'submitted'
                                  ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
                                  : entry.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                    : itemCd.overdue
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            const itemLabel =
                              entry.status === 'approved'
                                ? '已通过'
                                : entry.status === 'submitted'
                                  ? '待核验'
                                  : entry.status === 'rejected'
                                    ? '已退回'
                                    : `${itemHourTag} · ${itemCd.label}`
                            return (
                              <div
                                key={entry.itemId}
                                className={cn(
                                  'space-y-2 rounded-[12px] p-2.5',
                                  isDark ? 'bg-white/[0.04]' : 'bg-white'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-[12px] font-semibold">
                                    {String(idx + 1).padStart(2, '0')} · {entry.title}
                                  </span>
                                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums', itemCls)}>
                                    {itemLabel}
                                  </span>
                                </div>
                                {entry.storeNote ? (
                                  <p className="text-[12px] leading-relaxed text-[var(--min-ink-2)]">
                                    {entry.storeNote}
                                  </p>
                                ) : null}
                                {entry.storePhotos && entry.storePhotos.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {entry.storePhotos.map((src, pIdx) => (
                                      <img
                                        key={pIdx}
                                        src={src}
                                        alt={`整改照片 ${pIdx + 1}`}
                                        className="h-14 w-14 rounded-[8px] object-cover"
                                      />
                                    ))}
                                  </div>
                                ) : null}
                                {entry.status === 'submitted' ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        reviewItemRectify(
                                          activeReport.id,
                                          entry.itemId,
                                          'rejected',
                                          operatorName,
                                          '整改照片不符合标准，请重新整改'
                                        )
                                        toast(`已退回「${entry.title}」`, 'info')
                                      }}
                                      className={cn(
                                        'h-8.5 rounded-[10px] text-[12px] font-semibold active:scale-95',
                                        isDark ? 'bg-white/[0.08] text-white' : 'bg-[#F4F4F5] text-[#18181B]'
                                      )}
                                    >
                                      退回重改
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        reviewItemRectify(
                                          activeReport.id,
                                          entry.itemId,
                                          'approved',
                                          operatorName
                                        )
                                        toast(`已通过「${entry.title}」`, 'success')
                                      }}
                                      className="h-8.5 rounded-[10px] bg-[var(--primary)] text-[12px] font-semibold text-white active:scale-95"
                                    >
                                      确认通过
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <>
                          {wf.storeNote ? (
                            <p className="text-[12.5px] leading-relaxed text-[var(--min-ink-2)]">
                              {wf.storeNote}
                            </p>
                          ) : null}
                          {wf.storePhotos && wf.storePhotos.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {wf.storePhotos.map((src, idx) => (
                                <img
                                  key={idx}
                                  src={src}
                                  alt={`整改照片 ${idx + 1}`}
                                  className="h-16 w-16 rounded-[10px] object-cover"
                                />
                              ))}
                            </div>
                          ) : null}
                        </>
                      )}
                      {eff === 'submitted' ? (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              rejectRectifyTask(
                                activeReport.id,
                                operatorName,
                                '整改照片不符合标准，请重新整改'
                              )
                              toast('已退回门店重新整改', 'info')
                            }}
                            className={cn(
                              'h-10 rounded-[12px] text-[13px] font-semibold active:scale-95',
                              isDark ? 'bg-white/[0.08] text-white' : 'bg-white text-[#18181B]'
                            )}
                          >
                            退回重改
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              approveRectifyTask(activeReport.id, operatorName)
                              toast('已确认整改完成', 'success')
                            }}
                            className="h-10 rounded-[12px] bg-[var(--primary)] text-[13px] font-semibold text-white active:scale-95"
                          >
                            确认整改完成
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )
                })()
              : null}

            {activeFailedItems.length > 0 ? (
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-[var(--min-ink-3)]">
                  待整改明细（{activeFailedItems.length} 项）
                </div>
                <div className="space-y-2">
                  {activeFailedItems.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-[14px] px-3 py-2.5',
                        isDark ? 'bg-white/[0.04]' : 'bg-slate-900/[0.035]'
                      )}
                    >
                      <div className="text-[11px] font-semibold text-rose-500">{item.group}</div>
                      <div className="mt-0.5 text-[13px] font-medium leading-[1.5]">
                        {item.title}
                      </div>
                      {item.note ? (
                        <div className="mt-1 text-[12px] text-[var(--min-ink-3)]">
                          备注：{item.note}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </MobileBottomSheet>
    </div>
  )
}

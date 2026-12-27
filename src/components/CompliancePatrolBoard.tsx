import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { GroupedChecklistViewer } from '@/components/patrol/GroupedChecklistViewer'
import {
  OpeningStoreTimelineCard,
  type OpeningStoreGroup
} from '@/components/patrol/OpeningStoreTimelineCard'
import {
  deletePatrolReport,
  isSelfCheckReport,
  PATROL_CATEGORY_BY_KEY,
  reviewCheckInBypass,
  usePatrolAccessScope,
  usePatrolCheckIns,
  usePatrolReports,
  type OpeningDayKey,
  type PatrolCategory,
  type PatrolCheckInType,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

export interface CompliancePatrolBoardProps {
  activeCategory?: PatrolCategory
  headerRight?: ReactNode
}

type BoardViewTab = 'reports' | 'issues' | 'stores' | 'supervisors'

interface ExtractedIssue {
  id: string
  reportId: string
  storeName: string
  region: string
  category: PatrolCategory
  inspectorName: string
  date: string
  group: string
  detail: string
}

const RESOLVED_ISSUES_KEY = 'bonbon:compliance-patrol-resolved-issues:v1'

function readResolvedIssueIds(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.localStorage.getItem(RESOLVED_ISSUES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? (parsed as string[]) : [])
  } catch {
    return new Set()
  }
}

function saveResolvedIssueIds(set: Set<string>): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(RESOLVED_ISSUES_KEY, JSON.stringify(Array.from(set)))
  } catch {
    // ignore quota errors
  }
}

function checkInBadgeMeta(type: PatrolCheckInType): { label: string; className: string } {
  switch (type) {
    case 'gps':
      return {
        label: '定位打卡',
        className: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
      }
    case 'test_quick':
      return {
        label: '测试打卡',
        className: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
      }
    case 'approved_bypass':
      return {
        label: '上级特批免打卡',
        className: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
      }
    default:
      return {
        label: '线上免打卡',
        className: 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
      }
  }
}

function categoryBadgeClass(category: PatrolCategory): string {
  switch (category) {
    case 'opening':
      return 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
    case 'offline':
      return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
    case 'online':
      return 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
  }
}

export function CompliancePatrolBoard({
  activeCategory,
  headerRight
}: CompliancePatrolBoardProps) {
  const session = getSession()
  const scope = usePatrolAccessScope()
  const allReports = usePatrolReports()
  const checkInsMap = usePatrolCheckIns()

  const [viewTab, setViewTab] = useState<BoardViewTab>('reports')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStoreFilter, setSelectedStoreFilter] = useState<string | null>(null)
  const [selectedSupervisorFilter, setSelectedSupervisorFilter] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(readResolvedIssueIds)
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 10

  useEffect(() => {
    setCurrentPage(1)
  }, [viewTab, activeCategory, searchQuery, selectedStoreFilter, selectedSupervisorFilter])

  /* 1. 按当前登录账号权限裁剪报告（部门主管/稽核部看全部，区域主管看区域，区域督导看自己） */
  const scopedReports = useMemo(
    () =>
      allReports.filter((r) => {
        if (isSelfCheckReport(r)) return false
        if (!scope.matchesReport(r)) return false
        if (activeCategory && r.category !== activeCategory) return false
        return true
      }),
    [allReports, scope, activeCategory]
  )

  /* 2. 待审批免打卡申请（按权限裁剪） */
  const pendingApprovals = useMemo(() => {
    const list = Object.values(checkInsMap).filter(
      (c) => c.status === 'pending_approval' && scope.matchesCheckIn(c)
    )
    if (!activeCategory || activeCategory === 'online') return list
    return list.filter((c) => c.category === activeCategory)
  }, [checkInsMap, scope, activeCategory])

  /* 3. 提取全部问题点 */
  const allIssues = useMemo<ExtractedIssue[]>(() => {
    const list: ExtractedIssue[] = []
    for (const r of scopedReports) {
      if (r.checklist) {
        for (const item of r.checklist) {
          if (!item.passed) {
            list.push({
              id: `${r.id}:${item.id}`,
              reportId: r.id,
              storeName: r.storeName,
              region: r.region,
              category: r.category,
              inspectorName: r.inspectorName,
              date: r.patrolDate,
              group: item.group,
              detail: item.note?.trim() ? `${item.title}（${item.note.trim()}）` : item.title
            })
          }
        }
      }
      if (r.issues?.trim()) {
        list.push({
          id: `${r.id}:issues`,
          reportId: r.id,
          storeName: r.storeName,
          region: r.region,
          category: r.category,
          inspectorName: r.inspectorName,
          date: r.patrolDate,
          group: '问题清单',
          detail: r.issues.trim()
        })
      }
    }
    return list
  }, [scopedReports])

  /* 4. 参与门店汇总 */
  const storeSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        storeName: string
        region: string
        total: number
        opening: number
        offline: number
        online: number
        scoreSum: number
        scoreCount: number
        issueCount: number
        lastDate: string
      }
    >()
    for (const r of scopedReports) {
      const cur = map.get(r.storeName) ?? {
        storeName: r.storeName,
        region: r.region,
        total: 0,
        opening: 0,
        offline: 0,
        online: 0,
        scoreSum: 0,
        scoreCount: 0,
        issueCount: 0,
        lastDate: r.patrolDate
      }
      cur.total += 1
      cur[r.category] += 1
      if (r.score !== undefined) {
        cur.scoreSum += r.score
        cur.scoreCount += 1
      }
      if (r.checklist) cur.issueCount += r.checklist.filter((c) => !c.passed).length
      if (r.issues?.trim()) cur.issueCount += 1
      if (r.patrolDate > cur.lastDate) cur.lastDate = r.patrolDate
      map.set(r.storeName, cur)
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [scopedReports])

  /* 5. 参与督导汇总 */
  const supervisorSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        inspectorName: string
        total: number
        opening: number
        offline: number
        online: number
        stores: Set<string>
        scoreSum: number
        scoreCount: number
        issueCount: number
        bypassCount: number
      }
    >()
    for (const r of scopedReports) {
      const cur = map.get(r.inspectorName) ?? {
        inspectorName: r.inspectorName,
        total: 0,
        opening: 0,
        offline: 0,
        online: 0,
        stores: new Set<string>(),
        scoreSum: 0,
        scoreCount: 0,
        issueCount: 0,
        bypassCount: 0
      }
      cur.total += 1
      cur[r.category] += 1
      cur.stores.add(r.storeName)
      if (r.score !== undefined) {
        cur.scoreSum += r.score
        cur.scoreCount += 1
      }
      if (r.checklist) cur.issueCount += r.checklist.filter((c) => !c.passed).length
      if (r.issues?.trim()) cur.issueCount += 1
      if (r.checkInType === 'approved_bypass') cur.bypassCount += 1
      map.set(r.inspectorName, cur)
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [scopedReports])

  const openIssueCount = useMemo(
    () => allIssues.filter((i) => !resolvedIds.has(i.id)).length,
    [allIssues, resolvedIds]
  )

  const q = searchQuery.trim().toLowerCase()

  const visibleReports = useMemo(
    () =>
      scopedReports.filter((r) => {
        if (selectedStoreFilter && r.storeName !== selectedStoreFilter) return false
        if (selectedSupervisorFilter && r.inspectorName !== selectedSupervisorFilter) return false
        if (!q) return true
        return (
          r.storeName.toLowerCase().includes(q) ||
          r.inspectorName.toLowerCase().includes(q) ||
          r.region.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q)
        )
      }),
    [scopedReports, selectedStoreFilter, selectedSupervisorFilter, q]
  )

  /* 开店报告按门店聚合成「一店一条 5 节点进度线」，其余类型保持单条记录 */
  const displayEntries = useMemo(() => {
    const openingByStore = new Map<string, OpeningStoreGroup>()
    const singleReports: Array<{
      id: string
      report: PatrolReportRecord
      sortKey: string
    }> = []

    for (const rep of visibleReports) {
      if (rep.category !== 'opening') {
        singleReports.push({
          id: rep.id,
          report: rep,
          sortKey: rep.submittedAt
        })
        continue
      }
      const storeKey = rep.storeName
      const dayKey: OpeningDayKey = rep.openingData?.day ?? 'pre'
      const existing = openingByStore.get(storeKey)
      if (!existing) {
        const stages: Partial<Record<OpeningDayKey, PatrolReportRecord>> = { [dayKey]: rep }
        const group: OpeningStoreGroup = {
          kind: 'opening_group',
          id: `opening-store:${storeKey}`,
          storeName: rep.storeName,
          region: rep.region,
          inspectorName: rep.inspectorName,
          patrolDate: rep.patrolDate,
          latestSubmittedAt: rep.submittedAt,
          latestCheckInType: rep.checkInType,
          stages,
          submittedCount: 1
        }
        openingByStore.set(storeKey, group)
      } else {
        const prevStageRep = existing.stages[dayKey]
        if (!prevStageRep || rep.submittedAt > prevStageRep.submittedAt) {
          existing.stages[dayKey] = rep
        }
        if (rep.submittedAt > existing.latestSubmittedAt) {
          existing.latestSubmittedAt = rep.submittedAt
          existing.latestCheckInType = rep.checkInType
          existing.patrolDate = rep.patrolDate
          existing.inspectorName = rep.inspectorName
        }
        existing.submittedCount = Object.keys(existing.stages).length
      }
    }

    const combined: Array<{
      sortKey: string
      entry: OpeningStoreGroup | { kind: 'single_report'; id: string; report: PatrolReportRecord }
    }> = [
      ...Array.from(openingByStore.values()).map((g) => ({
        sortKey: g.latestSubmittedAt,
        entry: g
      })),
      ...singleReports.map((r) => ({
        sortKey: r.sortKey,
        entry: { kind: 'single_report' as const, id: r.id, report: r.report }
      }))
    ]

    combined.sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    return combined.map((c) => c.entry)
  }, [visibleReports])

  const visibleIssues = useMemo(
    () =>
      allIssues.filter((i) => {
        if (!q) return true
        return (
          i.storeName.toLowerCase().includes(q) ||
          i.inspectorName.toLowerCase().includes(q) ||
          i.detail.toLowerCase().includes(q)
        )
      }),
    [allIssues, q]
  )

  const visibleStores = useMemo(
    () =>
      !q
        ? storeSummaries
        : storeSummaries.filter(
            (s) => s.storeName.toLowerCase().includes(q) || s.region.toLowerCase().includes(q)
          ),
    [storeSummaries, q]
  )

  const visibleSupervisors = useMemo(
    () =>
      !q
        ? supervisorSummaries
        : supervisorSummaries.filter((s) => s.inspectorName.toLowerCase().includes(q)),
    [supervisorSummaries, q]
  )

  const boardTitle = activeCategory
    ? PATROL_CATEGORY_BY_KEY[activeCategory].stageName
    : '全部阶段'

  const toggleIssueResolved = (issueId: string) => {
    setResolvedIds((prev) => {
      const next = new Set(prev)
      if (next.has(issueId)) next.delete(issueId)
      else next.add(issueId)
      saveResolvedIssueIds(next)
      return next
    })
  }

  const handleReviewBypass = (key: string, storeName: string, decision: 'approved' | 'rejected') => {
    const reviewer = session?.displayName || '合规管理部领导'
    const res = reviewCheckInBypass(key, decision, reviewer)
    if (res) {
      toast(
        decision === 'approved'
          ? `已批准「${storeName}」免打卡进入巡检`
          : `已驳回「${storeName}」免打卡申请`,
        decision === 'approved' ? 'success' : 'info'
      )
    }
  }

  const handleDelete = (rep: PatrolReportRecord) => {
    deletePatrolReport(rep.id)
    if (expandedId === rep.id) setExpandedId(null)
    toast(`已移除「${rep.storeName}」巡检记录`, 'info')
  }

  const drillToReports = (opts: { store?: string; supervisor?: string }) => {
    setSelectedStoreFilter(opts.store ?? null)
    setSelectedSupervisorFilter(opts.supervisor ?? null)
    setViewTab('reports')
  }

  return (
    <div className="space-y-4">
      {/* 头部标题 + 当前数据权限范围 + 搜索栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-[16px] font-bold tracking-tight text-[var(--ink)]">{boardTitle}</h2>
          <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
            {scope.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-3)]">
              <Ico name="search" size={13} />
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索门店 / 督导 / 问题…"
              className="h-8 w-48 rounded-xl bg-[var(--neutral-3)] pr-3 pl-8 text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none"
            />
          </div>
          {headerRight}
        </div>
      </div>

      {/* 顶部 4 项核心汇总 KPI（报告数 / 参与门店 / 参与督导 / 待整改问题点） */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setViewTab('reports')}
          className="rounded-2xl bg-[var(--neutral-2)] p-3 text-left shadow-[var(--shadow-sm)] transition-transform active:scale-[0.985]"
        >
          <div className="text-[11px] font-medium text-[var(--ink-3)]">提交报告</div>
          <div className="mt-1 font-mono text-[20px] font-bold tabular-nums text-[var(--ink)]">
            {scopedReports.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('stores')}
          className="rounded-2xl bg-[var(--neutral-2)] p-3 text-left shadow-[var(--shadow-sm)] transition-transform active:scale-[0.985]"
        >
          <div className="text-[11px] font-medium text-[var(--ink-3)]">参与门店</div>
          <div className="mt-1 font-mono text-[20px] font-bold tabular-nums text-[var(--primary)]">
            {storeSummaries.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('supervisors')}
          className="rounded-2xl bg-[var(--neutral-2)] p-3 text-left shadow-[var(--shadow-sm)] transition-transform active:scale-[0.985]"
        >
          <div className="text-[11px] font-medium text-[var(--ink-3)]">参与督导</div>
          <div className="mt-1 font-mono text-[20px] font-bold tabular-nums text-[var(--min-mint-ink)]">
            {supervisorSummaries.length}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('issues')}
          className="rounded-2xl bg-[var(--neutral-2)] p-3 text-left shadow-[var(--shadow-sm)] transition-transform active:scale-[0.985]"
        >
          <div className="text-[11px] font-medium text-[var(--ink-3)]">待整改问题点</div>
          <div
            className={`mt-1 font-mono text-[20px] font-bold tabular-nums ${
              openIssueCount > 0 ? 'text-[var(--min-coral-ink)]' : 'text-[var(--ink)]'
            }`}
          >
            {openIssueCount}
          </div>
        </button>
      </div>

      {/* 四视角分段切换：巡店报告 / 问题点 / 参与门店 / 参与督导 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[var(--neutral-3)] p-1">
          {(
            [
              { key: 'reports', label: '巡店报告', count: scopedReports.length },
              { key: 'issues', label: '问题点', count: allIssues.length },
              { key: 'stores', label: '参与门店', count: storeSummaries.length },
              { key: 'supervisors', label: '参与督导', count: supervisorSummaries.length }
            ] as const
          ).map((tab) => {
            const active = viewTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewTab(tab.key)}
                className={`relative inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  active ? 'text-white' : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="compliance-patrol-view-tab"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-[9px] bg-[var(--primary)]"
                  />
                ) : null}
                <span className="relative z-10">{tab.label}</span>
                <span
                  className={`relative z-10 rounded-full px-1.5 py-0.2 font-mono text-[10.5px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--neutral-2)] text-[var(--ink-3)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {(selectedStoreFilter || selectedSupervisorFilter) && viewTab === 'reports' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedStoreFilter ? (
              <button
                type="button"
                onClick={() => setSelectedStoreFilter(null)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]"
              >
                <span>门店：{selectedStoreFilter}</span>
                <span>×</span>
              </button>
            ) : null}
            {selectedSupervisorFilter ? (
              <button
                type="button"
                onClick={() => setSelectedSupervisorFilter(null)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--min-mint-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-mint-ink)]"
              >
                <span>督导：{selectedSupervisorFilter}</span>
                <span>×</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 待审批的免打卡申请 */}
      {pendingApprovals.length > 0 ? (
        <section className="space-y-2.5 rounded-2xl bg-[var(--min-amber-soft)] p-3.5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--min-amber-ink)]">
            <Ico name="shield" size={14} />
            <span>免打卡申请待审批</span>
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] tabular-nums dark:bg-black/25">
              {pendingApprovals.length}
            </span>
          </div>

          <div className="space-y-2">
            {pendingApprovals.map((req) => (
              <div
                key={req.key}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--neutral-2)] px-3.5 py-2.5 shadow-[var(--shadow-sm)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${categoryBadgeClass(req.category)}`}
                    >
                      {PATROL_CATEGORY_BY_KEY[req.category].stageName}
                    </span>
                    <span className="text-[13px] font-bold text-[var(--ink)]">
                      {req.storeName}
                    </span>
                    <span className="text-[11.5px] text-[var(--ink-3)]">
                      督导：{req.inspectorName}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--ink-2)]">原因：{req.applyReason}</p>
                </div>

                {scope.canApproveBypass ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewBypass(req.key, req.storeName, 'rejected')}
                      className="rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink-2)] transition-transform active:scale-[0.985]"
                    >
                      驳回
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewBypass(req.key, req.storeName, 'approved')}
                      className="rounded-xl bg-[var(--primary)] px-3 py-1.5 text-[12px] font-semibold text-white transition-transform active:scale-[0.985]"
                    >
                      批准进入
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-3)]">
                    等待上级审批
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 主列表区 */}
      {viewTab === 'reports' ? (
        displayEntries.length === 0 ? (
          <EmptyCard text={`暂无${boardTitle}记录`} />
        ) : (
          <div className="space-y-3">
            {displayEntries
            .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
            .map((entry) => {
              if (entry.kind === 'opening_group') {
                return (
                  <OpeningStoreTimelineCard
                    key={entry.id}
                    group={entry}
                    canDelete={scope.canApproveBypass}
                    onDeleteReport={handleDelete}
                  />
                )
              }
              const rep = entry.report
              const expanded = expandedId === rep.id
              const cat = PATROL_CATEGORY_BY_KEY[rep.category]
              const checkBadge = checkInBadgeMeta(rep.checkInType)

              return (
                <article
                  key={rep.id}
                  className="rounded-2xl bg-[var(--neutral-2)] p-4 shadow-[var(--shadow-sm)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${categoryBadgeClass(rep.category)}`}
                        >
                          {cat.stageName}
                        </span>
                        {rep.openingData?.dayLabel ? (
                          <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)]">
                            {rep.openingData.dayLabel}
                          </span>
                        ) : null}
                        <h3 className="truncate text-[14.5px] font-bold text-[var(--ink)]">
                          {rep.storeName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${checkBadge.className}`}
                        >
                          {checkBadge.label}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] tabular-nums text-[var(--ink-3)]">
                        <span>督导：{rep.inspectorName}</span>
                        <span>区域：{rep.region}</span>
                        <span>巡检日期：{rep.patrolDate}</span>
                        <span>提交时间：{rep.submittedAt}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {rep.score !== undefined ? (
                        <span className="rounded-full bg-[var(--min-mint-soft)] px-2.5 py-1 text-[12.5px] font-bold tabular-nums text-[var(--min-mint-ink)]">
                          {rep.score} 分
                        </span>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : rep.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition-transform active:scale-[0.985]"
                      >
                        <span>{expanded ? '收起资料' : '查看资料'}</span>
                        <Ico
                          name="chevron-down"
                          size={12}
                          className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'}
                        />
                      </button>
                      {scope.canApproveBypass ? (
                        <button
                          type="button"
                          aria-label="删除记录"
                          onClick={() => handleDelete(rep)}
                          className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink-3)] hover:text-rose-500 active:scale-95"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--ink-2)]">
                    {rep.summary}
                  </p>

                  {expanded ? (
                    <div className="mt-3.5 space-y-3 border-t border-[var(--line-soft)] pt-3.5">
                      {rep.checkInType !== 'none_required' ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--neutral-3)] px-3 py-2 text-[11.5px] text-[var(--ink-2)]">
                          {rep.checkInAt ? <span>打卡时间：{rep.checkInAt}</span> : null}
                          {rep.checkInAddress ? <span>定位：{rep.checkInAddress}</span> : null}
                          {rep.bypassReason ? <span>特批原因：{rep.bypassReason}</span> : null}
                          {rep.bypassApprovedBy ? (
                            <span>批准人：{rep.bypassApprovedBy}</span>
                          ) : null}
                        </div>
                      ) : null}

                      {rep.openingData ? (
                        <div className="space-y-3">
                          {rep.openingData.day === 'pre' ? (
                            <>
                              {(
                                [
                                  { title: '基础事项核对', items: rep.openingData.basicItems },
                                  { title: '物料核对', items: rep.openingData.materialItems },
                                  { title: '提前告知事项', items: rep.openingData.noticeItems }
                                ] as const
                              ).map((group) =>
                                group.items.length > 0 ? (
                                  <div key={group.title} className="space-y-1.5">
                                    <h4 className="text-[12px] font-bold text-[var(--ink)]">
                                      {group.title}
                                    </h4>
                                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                      {group.items.map((item) => (
                                        <div
                                          key={item.id}
                                          className="flex items-start justify-between gap-2 rounded-xl bg-[var(--neutral-3)] px-3 py-2 text-[12px]"
                                        >
                                          <span className="text-[var(--ink)]">{item.title}</span>
                                          <span
                                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                              item.checked
                                                ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                                : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                            }`}
                                          >
                                            {item.checked ? '已完成' : '未完成'}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ) : null
                              )}

                              {rep.openingData.planText ? (
                                <div className="space-y-1">
                                  <h4 className="text-[12px] font-bold text-[var(--ink)]">
                                    明日下店安排
                                  </h4>
                                  <pre className="whitespace-pre-wrap rounded-xl bg-[var(--neutral-3)] p-3 font-sans text-[12px] leading-relaxed text-[var(--ink-2)]">
                                    {rep.openingData.planText}
                                  </pre>
                                </div>
                              ) : null}
                            </>
                          ) : rep.openingData.daySummary ? (
                            <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px] leading-relaxed text-[var(--ink-2)]">
                              {rep.openingData.daySummary}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {rep.checklist && rep.checklist.length > 0 ? (
                        <GroupedChecklistViewer checklist={rep.checklist} />
                      ) : null}

                      {rep.opportunities || rep.issues ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {rep.opportunities ? (
                            <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px]">
                              <div className="font-bold text-[var(--ink)]">经营机会点</div>
                              <p className="mt-1 text-[var(--ink-2)]">{rep.opportunities}</p>
                            </div>
                          ) : null}
                          {rep.issues ? (
                            <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px]">
                              <div className="font-bold text-[var(--ink)]">问题清单</div>
                              <p className="mt-1 text-[var(--ink-2)]">{rep.issues}</p>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {rep.photos.length > 0 ? (
                        <div className="space-y-1.5">
                          <h4 className="text-[12px] font-bold text-[var(--ink)]">
                            现场照片 / 截图（{rep.photos.length}）
                          </h4>
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                            {rep.photos.map((src, idx) => (
                              <img
                                key={idx}
                                src={src}
                                alt={`巡检附件 ${idx + 1}`}
                                className="aspect-square w-full rounded-xl object-cover"
                              />
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {rep.storeSignatureDataUrl ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-[12px] font-bold text-[var(--ink)]">
                              门店{rep.storeSignerRole ?? '店长'}签字确认
                            </h4>
                            {rep.storeSignedAt ? (
                              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                                {rep.storeSignedAt}
                              </span>
                            ) : null}
                          </div>
                          <div className="inline-flex items-center justify-center rounded-2xl bg-[var(--neutral-3)]/70 px-4 py-2.5">
                            <img
                              src={rep.storeSignatureDataUrl}
                              alt="门店签字凭证"
                              className="h-[88px] max-w-[260px] object-contain dark:invert"
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )
      ) : viewTab === 'issues' ? (
        visibleIssues.length === 0 ? (
          <EmptyCard text="暂无巡检问题点记录" />
        ) : (
          <div className="space-y-2.5">
            {visibleIssues
            .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
            .map((issue) => {
              const resolved = resolvedIds.has(issue.id)
              return (
                <div
                  key={issue.id}
                  className="flex items-start justify-between gap-3 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${categoryBadgeClass(issue.category)}`}
                      >
                        {PATROL_CATEGORY_BY_KEY[issue.category].stageName}
                      </span>
                      <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)]">
                        {issue.group}
                      </span>
                      <span className="text-[13px] font-bold text-[var(--ink)]">
                        {issue.storeName}
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 text-[12.5px] leading-relaxed ${
                        resolved ? 'text-[var(--ink-3)] line-through' : 'text-[var(--ink)]'
                      }`}
                    >
                      {issue.detail}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-3)]">
                      <span>督导：{issue.inspectorName}</span>
                      <span>日期：{issue.date}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleIssueResolved(issue.id)}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-[11.5px] font-semibold transition-transform active:scale-[0.985] ${
                      resolved
                        ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                        : 'bg-[var(--neutral-3)] text-[var(--ink)]'
                    }`}
                  >
                    {resolved ? '已整改' : '标记整改'}
                  </button>
                </div>
              )
            })}
          </div>
        )
      ) : viewTab === 'stores' ? (
        visibleStores.length === 0 ? (
          <EmptyCard text="暂无参与门店汇总" />
        ) : (
          <div className="space-y-2.5">
            {visibleStores
            .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
            .map((s) => {
              const avg = s.scoreCount > 0 ? (s.scoreSum / s.scoreCount).toFixed(1) : '—'
              return (
                <div
                  key={s.storeName}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="truncate text-[14px] font-bold text-[var(--ink)]">
                        {s.storeName}
                      </h4>
                      <span className="text-[11.5px] text-[var(--ink-3)]">{s.region}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] tabular-nums text-[var(--ink-2)]">
                      <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                        开店 {s.opening}
                      </span>
                      <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-amber-ink)]">
                        线下 {s.offline}
                      </span>
                      <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)]">
                        线上 {s.online}
                      </span>
                      <span>问题点 {s.issueCount}</span>
                      <span>最近 {s.lastDate}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
                        {s.total} 份
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                        均分 {avg}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => drillToReports({ store: s.storeName })}
                      className="rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition-transform active:scale-[0.985]"
                    >
                      查看报告
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : visibleSupervisors.length === 0 ? (
        <EmptyCard text="暂无参与督导汇总" />
      ) : (
        <div className="space-y-2.5">
          {visibleSupervisors
            .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
            .map((sup) => {
            const avg = sup.scoreCount > 0 ? (sup.scoreSum / sup.scoreCount).toFixed(1) : '—'
            return (
              <div
                key={sup.inspectorName}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="truncate text-[14px] font-bold text-[var(--ink)]">
                      {sup.inspectorName}
                    </h4>
                    <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--ink-2)]">
                      覆盖 {sup.stores.size} 店
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] tabular-nums text-[var(--ink-2)]">
                    <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                      开店 {sup.opening}
                    </span>
                    <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-amber-ink)]">
                      线下 {sup.offline}
                    </span>
                    <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)]">
                      线上 {sup.online}
                    </span>
                    <span>发现问题 {sup.issueCount}</span>
                    {sup.bypassCount > 0 ? <span>特批免打卡 {sup.bypassCount}</span> : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <div className="font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
                      {sup.total} 份
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                      均分 {avg}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => drillToReports({ supervisor: sup.inspectorName })}
                    className="rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition-transform active:scale-[0.985]"
                  >
                    查看报告
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* 统一分页栏（每页 10 条） */}
      {(() => {
        const totalItems =
          viewTab === 'reports'
            ? displayEntries.length
            : viewTab === 'issues'
              ? visibleIssues.length
              : viewTab === 'stores'
                ? visibleStores.length
                : visibleSupervisors.length
        const totalPages = Math.ceil(totalItems / PAGE_SIZE)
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
              共 {totalItems} 条 · 第 {safePage} / {totalPages} 页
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
  )
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-2xl bg-[var(--neutral-2)] px-6 py-10 text-center shadow-[var(--shadow-sm)]">
      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--neutral-3)] text-[var(--ink-3)]">
        <Ico name="clipboard" size={18} />
      </div>
      <p className="text-[13.5px] font-semibold text-[var(--ink)]">{text}</p>
    </div>
  )
}

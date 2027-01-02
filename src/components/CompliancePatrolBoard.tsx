import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Ico from '@/components/Ico'
import { PatrolDeleteConfirmModal } from '@/components/patrol/PatrolDeleteConfirmModal'
import { PatrolReportDetailDrawer } from '@/components/patrol/PatrolReportDetailDrawer'
import { SupervisorRatingBadge } from '@/components/patrol/SupervisorRatingModal'
import {
  OpeningStoreTimelineCard,
  type OpeningStoreGroup
} from '@/components/patrol/OpeningStoreTimelineCard'
import {
  forceOverdueRectifyTaskForTest,
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks,
  type EffectiveRectifyStatus,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import {
  buildOpeningGroupStatusMap,
  deletePatrolReport,
  getOpeningGroupKey,
  isPatrolReportArchivedNextDay,
  isSelfCheckReport,
  loadMorePatrolReports,
  PATROL_CATEGORY_BY_KEY,
  reviewCheckInBypass,
  usePatrolAccessScope,
  usePatrolCheckIns,
  usePatrolReports,
  usePatrolReportsMeta,
  type OpeningDayKey,
  type OpeningGroupStatus,
  type PatrolAccessScope,
  type PatrolCategory,
  type PatrolCheckInType,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { toast } from '@/lib/toast'
import { allowedDepartmentsOf, getSession } from '@/utils/auth'

export interface CompliancePatrolBoardProps {
  activeCategory?: PatrolCategory
  headerRight?: ReactNode
  scopeOverride?: Partial<PatrolAccessScope>
  focusStoreTarget?: {
    storeName?: string
    reportId?: string
    openDrawer?: boolean
    nonce: number
  } | null
}

type BoardViewTab = 'reports' | 'closed' | 'issues' | 'stores' | 'supervisors'

function isPatrolReportClosed(
  rep: PatrolReportRecord,
  rectifyTask?: PatrolRectifyTask,
  openingGroupMap?: Map<string, OpeningGroupStatus>
): boolean {
  if (rep.category === 'opening') {
    return Boolean(openingGroupMap?.get(getOpeningGroupKey(rep))?.isClosed)
  }
  if (rectifyTask) {
    const eff = getEffectiveRectifyStatus(rectifyTask)
    return eff === 'approved' || eff === 'audit_dismissed'
  }
  const failedCount = (rep.checklist ?? []).filter(
    (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
  ).length
  return failedCount === 0 && !rep.issues?.trim()
}

type BoardDisplayEntry =
  | OpeningStoreGroup
  | { kind: 'single_report'; id: string; report: PatrolReportRecord }

function groupBoardEntries(reports: PatrolReportRecord[]): BoardDisplayEntry[] {
  const openingByGroup = new Map<string, OpeningStoreGroup>()
  const singleReports: Array<{
    id: string
    report: PatrolReportRecord
    sortKey: string
  }> = []

  for (const rep of reports) {
    if (rep.category !== 'opening') {
      singleReports.push({
        id: rep.id,
        report: rep,
        sortKey: rep.submittedAt
      })
      continue
    }
    const groupKey = getOpeningGroupKey(rep)
    const dayKey: OpeningDayKey = rep.openingData?.day ?? 'pre'
    const existing = openingByGroup.get(groupKey)
    if (!existing) {
      const stages: Partial<Record<OpeningDayKey, PatrolReportRecord>> = { [dayKey]: rep }
      const group: OpeningStoreGroup = {
        kind: 'opening_group',
        id: `opening-store:${groupKey}`,
        storeName: rep.storeName,
        region: rep.region,
        inspectorName: rep.inspectorName,
        patrolDate: rep.patrolDate,
        latestSubmittedAt: rep.submittedAt,
        latestCheckInType: rep.checkInType,
        stages,
        submittedCount: 1
      }
      openingByGroup.set(groupKey, group)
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
    entry: BoardDisplayEntry
  }> = [
    ...Array.from(openingByGroup.values()).map((g) => ({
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
}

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

function rectifyStatusBadgeMeta(status: EffectiveRectifyStatus): {
  label: string
  className: string
} {
  switch (status) {
    case 'pending':
      return {
        label: '待门店整改',
        className: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
      }
    case 'submitted':
      return {
        label: '待督导核验',
        className: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
      }
    case 'overdue_pending_audit':
      return {
        label: '超期未整改',
        className: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
      }
    case 'escalated_special':
      return {
        label: '已转专项整改',
        className: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
      }
    case 'approved':
      return {
        label: '已整改闭环',
        className: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
      }
    case 'audit_dismissed':
      return {
        label: '稽核已核销',
        className: 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
      }
  }
}

export function CompliancePatrolBoard({
  activeCategory,
  headerRight,
  scopeOverride,
  focusStoreTarget
}: CompliancePatrolBoardProps) {
  const session = getSession()
  const rawScope = usePatrolAccessScope()
  const scope = useMemo<PatrolAccessScope>(
    () => (scopeOverride ? { ...rawScope, ...scopeOverride } : rawScope),
    [rawScope, scopeOverride]
  )
  const allReports = usePatrolReports()
  const reportsMeta = usePatrolReportsMeta()
  const checkInsMap = usePatrolCheckIns()
  const rectifyTasks = usePatrolRectifyTasks()
  const todayIso = useMemo(() => {
    const d = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }, [])
  const allowedDepts = allowedDepartmentsOf(session)
  const canAuditSpecial = Boolean(
    session &&
      (session.role === 'admin' ||
        allowedDepts === null ||
        allowedDepts.includes('compliance'))
  )
  const rectifyByReportId = useMemo(
    () => new Map(rectifyTasks.map((t) => [t.reportId, t])),
    [rectifyTasks]
  )

  const [viewTab, setViewTab] = useState<BoardViewTab>('reports')
  const [dataMode, setDataMode] = useState<'active' | 'all'>('active')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStoreFilter, setSelectedStoreFilter] = useState<string | null>(null)
  const [selectedSupervisorFilter, setSelectedSupervisorFilter] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [pendingDeleteReport, setPendingDeleteReport] = useState<PatrolReportRecord | null>(null)
  const [resolvedIds, setResolvedIds] = useState<Set<string>>(readResolvedIssueIds)
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 10

  useEffect(() => {
    setCurrentPage(1)
  }, [viewTab, dataMode, activeCategory, searchQuery, selectedStoreFilter, selectedSupervisorFilter, scopeOverride])

  /* 1. 按当前登录账号权限裁剪报告（部门主管/稽核部看全部，区域主管看区域，区域督导看自己） */
  const scopedAllReports = useMemo(
    () =>
      allReports.filter((r) => {
        if (isSelfCheckReport(r)) return false
        if (!scope.matchesReport(r)) return false
        if (activeCategory && r.category !== activeCategory) return false
        return true
      }),
    [allReports, scope, activeCategory]
  )

  const openingGroupMap = useMemo(
    () => buildOpeningGroupStatusMap(scopedAllReports),
    [scopedAllReports]
  )

  const scopedReports = useMemo(
    () =>
      dataMode === 'all'
        ? scopedAllReports
        : scopedAllReports.filter(
            (r) =>
              !isPatrolReportArchivedNextDay(
                r,
                rectifyByReportId.get(r.id),
                todayIso,
                openingGroupMap
              )
          ),
    [scopedAllReports, dataMode, rectifyByReportId, todayIso, openingGroupMap]
  )

  const openReports = useMemo(
    () =>
      scopedReports.filter(
        (r) => !isPatrolReportClosed(r, rectifyByReportId.get(r.id), openingGroupMap)
      ),
    [scopedReports, rectifyByReportId, openingGroupMap]
  )

  const openDisplayEntries = useMemo(
    () => groupBoardEntries(openReports),
    [openReports]
  )

  const scopedDisplayEntries = useMemo(
    () => groupBoardEntries(scopedReports),
    [scopedReports]
  )

  const scopedAllDisplayEntries = useMemo(
    () => groupBoardEntries(scopedAllReports),
    [scopedAllReports]
  )

  const closedEntries = useMemo(() => {
    const closed = scopedAllReports.filter((r) =>
      isPatrolReportClosed(r, rectifyByReportId.get(r.id), openingGroupMap)
    )
    return groupBoardEntries(closed)
  }, [scopedAllReports, rectifyByReportId, openingGroupMap])

  const visibleClosedEntries = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase()
    return closedEntries.filter((entry) => {
      if (entry.kind === 'opening_group') {
        if (selectedStoreFilter && entry.storeName !== selectedStoreFilter) return false
        if (selectedSupervisorFilter && entry.inspectorName !== selectedSupervisorFilter) {
          return false
        }
        if (!qLower) return true
        const stageSummaries = Object.values(entry.stages)
          .map((s) => s?.summary ?? '')
          .join(' ')
        const hay = [entry.storeName, entry.region, entry.inspectorName, stageSummaries]
          .join(' ')
          .toLowerCase()
        return hay.includes(qLower)
      }
      const rep = entry.report
      if (selectedStoreFilter && rep.storeName !== selectedStoreFilter) return false
      if (selectedSupervisorFilter && rep.inspectorName !== selectedSupervisorFilter) return false
      if (!qLower) return true
      const task = rectifyByReportId.get(rep.id)
      const hay = [
        rep.storeName,
        rep.region,
        rep.inspectorName,
        rep.summary,
        task?.reviewNote ?? '',
        task?.auditNote ?? ''
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(qLower)
    })
  }, [closedEntries, selectedStoreFilter, selectedSupervisorFilter, searchQuery, rectifyByReportId])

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
      const failedItems = (r.checklist ?? []).filter(
        (item) => !item.passed && !item.notApplicable
      )
      for (const item of failedItems) {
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
      if (failedItems.length === 0 && r.issues?.trim()) {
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
        openingKeys: Set<string>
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
        openingKeys: new Set<string>(),
        scoreSum: 0,
        scoreCount: 0,
        issueCount: 0,
        lastDate: r.patrolDate
      }
      if (r.category === 'opening') {
        const groupKey = getOpeningGroupKey(r)
        if (!cur.openingKeys.has(groupKey)) {
          cur.openingKeys.add(groupKey)
          cur.total += 1
          cur.opening += 1
        }
      } else {
        cur.total += 1
        cur[r.category] += 1
      }
      if (r.score !== undefined) {
        cur.scoreSum += r.score
        cur.scoreCount += 1
      }
      const failedCount = (r.checklist ?? []).filter((c) => !c.passed && !c.notApplicable).length
      cur.issueCount += failedCount > 0 ? failedCount : r.issues?.trim() ? 1 : 0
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
        openingKeys: Set<string>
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
        openingKeys: new Set<string>(),
        stores: new Set<string>(),
        scoreSum: 0,
        scoreCount: 0,
        issueCount: 0,
        bypassCount: 0
      }
      if (r.category === 'opening') {
        const groupKey = getOpeningGroupKey(r)
        if (!cur.openingKeys.has(groupKey)) {
          cur.openingKeys.add(groupKey)
          cur.total += 1
          cur.opening += 1
        }
      } else {
        cur.total += 1
        cur[r.category] += 1
      }
      cur.stores.add(r.storeName)
      if (r.score !== undefined) {
        cur.scoreSum += r.score
        cur.scoreCount += 1
      }
      const failedCount = (r.checklist ?? []).filter((c) => !c.passed && !c.notApplicable).length
      cur.issueCount += failedCount > 0 ? failedCount : r.issues?.trim() ? 1 : 0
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
      openReports.filter((r) => {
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
    [openReports, selectedStoreFilter, selectedSupervisorFilter, q]
  )

  /* 开店报告按门店/排班聚合成「一店一条 5 节点进度线」，其余类型保持单条记录 */
  const displayEntries = useMemo(
    () => groupBoardEntries(visibleReports),
    [visibleReports]
  )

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
    setPendingDeleteReport(rep)
  }

  const confirmDeleteReport = () => {
    if (!pendingDeleteReport) return
    const target = pendingDeleteReport
    setPendingDeleteReport(null)
    deletePatrolReport(target.id)
    if (expandedId === target.id) setExpandedId(null)
    toast(`已移除「${target.storeName}」巡检记录`, 'info')
  }

  const drillToReports = (opts: { store?: string; supervisor?: string }) => {
    setSelectedStoreFilter(opts.store ?? null)
    setSelectedSupervisorFilter(opts.supervisor ?? null)
    const matchEntry = (entry: BoardDisplayEntry) => {
      const storeName = entry.kind === 'opening_group' ? entry.storeName : entry.report.storeName
      const inspectorName =
        entry.kind === 'opening_group' ? entry.inspectorName : entry.report.inspectorName
      if (opts.store && storeName !== opts.store) return false
      if (opts.supervisor && inspectorName !== opts.supervisor) return false
      return true
    }
    const hasOpen = openDisplayEntries.some(matchEntry)
    const hasClosed = closedEntries.some(matchEntry)
    setViewTab(!hasOpen && hasClosed ? 'closed' : 'reports')
  }

  useEffect(() => {
    if (!focusStoreTarget || (!focusStoreTarget.storeName && !focusStoreTarget.reportId)) return
    const matchedReport = focusStoreTarget.reportId
      ? (scopedAllReports.find((r) => r.id === focusStoreTarget.reportId) ??
          allReports.find((r) => r.id === focusStoreTarget.reportId))
      : undefined
    const targetName = matchedReport?.storeName || focusStoreTarget.storeName || ''
    const targetIsClosed = matchedReport
      ? isPatrolReportClosed(matchedReport, rectifyByReportId.get(matchedReport.id), openingGroupMap)
      : !openReports.some((r) => r.storeName === targetName) &&
        closedEntries.some((e) =>
          (e.kind === 'opening_group' ? e.storeName : e.report.storeName) === targetName
        )
    setViewTab(targetIsClosed ? 'closed' : 'reports')
    setSelectedStoreFilter(targetName || null)
    setSelectedSupervisorFilter(null)
    setSearchQuery('')
    setCurrentPage(1)
    const hasInActive = matchedReport
      ? !isPatrolReportArchivedNextDay(
          matchedReport,
          rectifyByReportId.get(matchedReport.id),
          todayIso,
          openingGroupMap
        )
      : scopedAllReports.some(
          (r) =>
            r.storeName === targetName &&
            !isPatrolReportArchivedNextDay(
              r,
              rectifyByReportId.get(r.id),
              todayIso,
              openingGroupMap
            )
        )
    if (!hasInActive) {
      setDataMode('all')
    }
    if (focusStoreTarget.openDrawer && matchedReport) {
      setExpandedId(matchedReport.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusStoreTarget])

  return (
    <div className="min-w-0 space-y-3.5 sm:space-y-4">
      {/* 头部标题 + 当前数据权限范围 + 搜索栏 */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[16px] font-bold tracking-tight text-[var(--ink)]">{boardTitle}</h2>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-blue-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              {scope.label}
            </span>
          </div>
          {/* 移动端把“当前/全部”放在标题同行右侧，释放下方搜索行 */}
          <div className="inline-flex shrink-0 items-center rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold sm:hidden">
            {(
              [
                { key: 'active', label: '当前' },
                {
                  key: 'all',
                  label:
                    scopedAllDisplayEntries.length > scopedDisplayEntries.length
                      ? `全部 ${scopedAllDisplayEntries.length}`
                      : '全部'
                }
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDataMode(opt.key)}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 tabular-nums transition ${
                  dataMode === opt.key
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
          {/* 桌面端：当前 / 全部数据切换 */}
          <div className="hidden shrink-0 items-center rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold sm:inline-flex">
            {(
              [
                { key: 'active', label: '当前' },
                {
                  key: 'all',
                  label:
                    scopedAllDisplayEntries.length > scopedDisplayEntries.length
                      ? `全部数据 ${scopedAllDisplayEntries.length}`
                      : '全部数据'
                }
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDataMode(opt.key)}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 tabular-nums transition ${
                  dataMode === opt.key
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-3)]">
              <Ico name="search" size={14} />
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索门店 / 督导 / 问题…"
              className="h-10 w-full rounded-xl bg-[var(--neutral-2)] pr-3 pl-9 text-[16px] text-[var(--ink)] placeholder:text-[13.5px] placeholder:text-[var(--ink-3)] shadow-[var(--shadow-sm)] focus:outline-none sm:h-8 sm:bg-[var(--neutral-3)] sm:pl-8 sm:text-[12px] sm:shadow-none sm:placeholder:text-[12px]"
            />
          </div>
          {headerRight}
        </div>
      </div>

      {/* 合一 5 格 KPI 切换卡片：移动端上 2 下 3 满宽均衡布局，消除 2+2+1 空洞；桌面端 5 列 */}
      <div className="space-y-2">
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-5 sm:gap-2.5">
          {(
            [
              {
                key: 'reports',
                label: '巡店报告',
                count: openDisplayEntries.length,
                numClass: 'text-[var(--ink)]',
                mobileSpan: 'col-span-3'
              },
              {
                key: 'closed',
                label: '已闭环',
                count: closedEntries.length,
                numClass: 'text-[var(--min-mint-ink)]',
                mobileSpan: 'col-span-3'
              },
              {
                key: 'issues',
                label: '待整改',
                count: openIssueCount,
                numClass: openIssueCount > 0 ? 'text-[var(--min-coral-ink)]' : 'text-[var(--ink)]',
                mobileSpan: 'col-span-2'
              },
              {
                key: 'stores',
                label: '门店数',
                count: storeSummaries.length,
                numClass: 'text-[var(--primary)]',
                mobileSpan: 'col-span-2'
              },
              {
                key: 'supervisors',
                label: '督导数',
                count: supervisorSummaries.length,
                numClass: 'text-[var(--min-blue-ink)]',
                mobileSpan: 'col-span-2'
              }
            ] as const
          ).map((card) => {
            const active = viewTab === card.key
            return (
              <button
                key={card.key}
                type="button"
                aria-pressed={active}
                onClick={() => setViewTab(card.key)}
                className={`${card.mobileSpan} sm:col-span-1 cursor-pointer rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.985] sm:p-3 ${
                  active
                    ? 'bg-[var(--primary)]/[0.08] ring-2 ring-[var(--primary)]'
                    : 'bg-[var(--neutral-2)] shadow-[var(--shadow-sm)] hover:bg-[var(--neutral-3)]/55'
                }`}
              >
                <div
                  className={`truncate text-[11px] font-medium ${
                    active ? 'text-[var(--primary)]' : 'text-[var(--ink-3)]'
                  }`}
                >
                  {card.label}
                </div>
                <div className={`mt-1 font-mono text-[19px] font-bold tabular-nums sm:text-[20px] ${card.numClass}`}>
                  {card.count}
                </div>
              </button>
            )
          })}
        </div>

        {(selectedStoreFilter || selectedSupervisorFilter) &&
        (viewTab === 'reports' || viewTab === 'closed') ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedStoreFilter ? (
              <button
                type="button"
                onClick={() => setSelectedStoreFilter(null)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]"
              >
                <span>门店：{selectedStoreFilter}</span>
                <span>×</span>
              </button>
            ) : null}
            {selectedSupervisorFilter ? (
              <button
                type="button"
                onClick={() => setSelectedSupervisorFilter(null)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--min-mint-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-mint-ink)]"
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
          <div className="rounded-2xl bg-[var(--neutral-2)] py-12 text-center shadow-[var(--shadow-sm)]">
            <p className="text-[13.5px] font-semibold text-[var(--ink)]">暂无{boardTitle}记录</p>
            {closedEntries.length > 0 ? (
              <button
                type="button"
                onClick={() => setViewTab('closed')}
                className="mt-3 inline-flex h-8 items-center rounded-full bg-[var(--min-mint-soft)] px-4 text-[12px] font-semibold text-[var(--min-mint-ink)] transition hover:opacity-85 active:scale-95"
              >
                查看已闭环（{closedEntries.length}）
              </button>
            ) : dataMode === 'active' && scopedAllDisplayEntries.length > 0 ? (
              <button
                type="button"
                onClick={() => setDataMode('all')}
                className="mt-3 inline-flex h-8 items-center rounded-full bg-[var(--primary)]/12 px-4 text-[12px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/20 active:scale-95"
              >
                查看全部数据（{scopedAllDisplayEntries.length}）
              </button>
            ) : null}
          </div>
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
                    canDelete={scope.canDeleteReport}
                    onDeleteReport={handleDelete}
                  />
                )
              }
              const rep = entry.report
              const expanded = expandedId === rep.id
              const cat = PATROL_CATEGORY_BY_KEY[rep.category]
              const checkBadge = checkInBadgeMeta(rep.checkInType)
              const failedItems = (rep.checklist ?? []).filter(
                (c) =>
                  !c.notApplicable &&
                  (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
              )
              const isRedline =
                rep.score === 0 ||
                failedItems.some(
                  (c) => c.majorCategory === 'redline' || c.group.includes('红线')
                )
              const rectifyTask = rectifyByReportId.get(rep.id)
              const rectifyStatus = rectifyTask
                ? getEffectiveRectifyStatus(rectifyTask)
                : null
              const rectifyBadge = rectifyStatus
                ? rectifyStatusBadgeMeta(rectifyStatus)
                : null
              const score = rep.score
              const scoreBlockCls =
                isRedline || (score !== undefined && score < 80)
                  ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                  : score !== undefined && score >= 90
                    ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                    : 'bg-[var(--neutral-3)]/85 text-[var(--ink)]'
              const compactTime = (rep.submittedAt || rep.patrolDate || '')
                .replace(/^\d{4}-/, '')
                .slice(0, 11)
              const failedPreview = failedItems
                .slice(0, 2)
                .map((c) => c.title)
                .join('、')
              const isTemplateSummary = /巡检完成（\d{4}-\d{2}-\d{2}）/.test(rep.summary ?? '')

              return (
                <article
                  key={rep.id}
                  onClick={() => setExpandedId(rep.id)}
                  className={`group cursor-pointer rounded-[18px] bg-[var(--neutral-2)] px-3.5 py-3 shadow-[var(--shadow-sm)] transition active:scale-[0.99] hover:shadow-md sm:rounded-2xl sm:px-4 ${
                    expanded ? 'ring-2 ring-[var(--primary)]/35' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 sm:items-center sm:gap-3.5">
                    {score !== undefined ? (
                      <div
                        className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl sm:h-12 sm:w-13 ${scoreBlockCls}`}
                      >
                        <span className="font-mono text-[18px] leading-none font-bold tabular-nums sm:text-[20px]">
                          {score}
                        </span>
                        <span className="mt-0.5 text-[9.5px] font-semibold opacity-75 sm:text-[10px]">
                          {isRedline ? '红线' : '分'}
                        </span>
                      </div>
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                          <h3 className="truncate text-[14.5px] font-bold tracking-[-0.01em] text-[var(--ink)] sm:text-[15px]">
                            {rep.storeName}
                          </h3>
                          <SupervisorRatingBadge
                            rating={rep.supervisorRating}
                            comment={rep.supervisorRatingComment}
                            ratedBy={rep.supervisorRatedBy}
                            ratedAt={rep.supervisorRatedAt}
                            inspectorName={rep.inspectorName}
                            compact
                          />
                        </div>
                        <Ico
                          name="chevron-right"
                          size={15}
                          className="shrink-0 text-[var(--ink-3)] sm:hidden"
                        />
                      </div>

                      {(rep.openingData?.dayLabel || isRedline || failedItems.length > 0 || rectifyBadge) ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {rep.openingData?.dayLabel ? (
                            <span className="shrink-0 whitespace-nowrap rounded-md bg-[var(--neutral-3)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)]">
                              {rep.openingData.dayLabel}
                            </span>
                          ) : null}
                          {isRedline ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-coral-ink)]">
                              触发企业红线
                            </span>
                          ) : failedItems.length > 0 ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                              {failedItems.length} 项不合规
                            </span>
                          ) : null}
                          {rectifyBadge ? (
                            <span
                              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${rectifyBadge.className}`}
                            >
                              {rectifyBadge.label}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--ink-3)] sm:mt-1 sm:gap-x-2 sm:text-[12px]">
                        <span className="font-medium text-[var(--ink-2)]">{rep.inspectorName}</span>
                        <span>·</span>
                        <span>{rep.region}</span>
                        <span>·</span>
                        <span>{compactTime}</span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline">{cat.stageName}</span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline">{checkBadge.label}</span>
                      </div>

                      {failedPreview ? (
                        <div className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--ink-2)] sm:mt-1 sm:line-clamp-1">
                          <span className="font-medium text-[var(--ink-3)]">扣分项：</span>
                          <span>{failedPreview}</span>
                          {failedItems.length > 2 ? (
                            <span className="ml-1 text-[var(--ink-3)]">
                              等 {failedItems.length} 项
                            </span>
                          ) : null}
                        </div>
                      ) : !isTemplateSummary && rep.summary ? (
                        <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--ink-2)] sm:mt-1 sm:line-clamp-1">
                          {rep.summary}
                        </p>
                      ) : null}
                    </div>

                    <div
                      className="hidden shrink-0 items-center gap-1.5 sm:flex"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canAuditSpecial &&
                      rectifyTask &&
                      rectifyStatus !== 'approved' &&
                      rectifyStatus !== 'audit_dismissed' &&
                      rectifyStatus !== 'overdue_pending_audit' &&
                      rectifyStatus !== 'escalated_special' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = forceOverdueRectifyTaskForTest(rep.id, 2, rep)
                            if (updated) {
                              toast('已模拟超期 2 小时，可直接测试专项巡检流程', 'warning')
                            }
                          }}
                          className="hidden shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--ink-3)] transition hover:bg-[var(--min-amber-soft)] hover:text-[var(--min-amber-ink)] active:scale-[0.985] sm:inline-flex"
                        >
                          一键超期
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setExpandedId(rep.id)}
                        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[var(--neutral-3)]/80 px-3 text-[12px] font-semibold text-[var(--ink)] transition group-hover:bg-[var(--neutral-3)] active:scale-[0.985]"
                      >
                        <span>详情</span>
                        <Ico name="chevron-right" size={12} />
                      </button>
                      {scope.canDeleteReport ? (
                        <button
                          type="button"
                          aria-label="删除记录"
                          onClick={() => handleDelete(rep)}
                          className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-3)] transition hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)] active:scale-[0.985]"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )
      ) : viewTab === 'closed' ? (
        visibleClosedEntries.length === 0 ? (
          <EmptyCard text="暂无已闭环巡检记录" />
        ) : (
          <div className="space-y-2">
            {visibleClosedEntries
              .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
              .map((entry) => {
                if (entry.kind === 'opening_group') {
                  return (
                    <OpeningStoreTimelineCard
                      key={entry.id}
                      group={entry}
                      canDelete={scope.canDeleteReport}
                      onDeleteReport={handleDelete}
                    />
                  )
                }
                const rep = entry.report
                const expanded = expandedId === rep.id
                const cat = PATROL_CATEGORY_BY_KEY[rep.category]
                const rectifyTask = rectifyByReportId.get(rep.id)
                const effStatus = rectifyTask ? getEffectiveRectifyStatus(rectifyTask) : null
                const closedLabel =
                  effStatus === 'audit_dismissed'
                    ? '稽核已核销'
                    : effStatus === 'approved'
                      ? '已整改闭环'
                      : '全项达标'
                const closeNote = rectifyTask?.reviewNote || rectifyTask?.auditNote
                const score = rep.score
                const scoreBlockCls =
                  score !== undefined && score < 80
                    ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                    : score !== undefined && score >= 90
                      ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                      : 'bg-[var(--neutral-3)]/85 text-[var(--ink)]'
                const timeText = (rectifyTask?.reviewedAt?.slice(0, 10) || rep.patrolDate || '')
                  .replace(/^\d{4}-/, '')
                return (
                  <article
                    key={rep.id}
                    onClick={() => setExpandedId(rep.id)}
                    className={`group cursor-pointer rounded-2xl bg-[var(--neutral-2)] px-4 py-3 shadow-[var(--shadow-sm)] transition hover:shadow-md ${
                      expanded ? 'ring-2 ring-[var(--primary)]/35' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3 sm:items-center sm:gap-3.5">
                      {score !== undefined ? (
                        <div
                          className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl sm:h-12 sm:w-13 ${scoreBlockCls}`}
                        >
                          <span className="font-mono text-[18px] leading-none font-bold tabular-nums sm:text-[20px]">
                            {score}
                          </span>
                          <span className="mt-0.5 text-[9.5px] font-semibold opacity-75 sm:text-[10px]">分</span>
                        </div>
                      ) : null}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                            <h3 className="truncate text-[14.5px] font-bold tracking-[-0.01em] text-[var(--ink)] sm:text-[15px]">
                              {rep.storeName}
                            </h3>
                            <SupervisorRatingBadge
                              rating={rep.supervisorRating}
                              comment={rep.supervisorRatingComment}
                              ratedBy={rep.supervisorRatedBy}
                              ratedAt={rep.supervisorRatedAt}
                              inspectorName={rep.inspectorName}
                              compact
                            />
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-mint-ink)]">
                              {closedLabel}
                            </span>
                          </div>
                          <Ico
                            name="chevron-right"
                            size={15}
                            className="shrink-0 text-[var(--ink-3)] sm:hidden"
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--ink-3)] sm:gap-x-2 sm:text-[12px]">
                          <span className="font-medium text-[var(--ink-2)]">{rep.inspectorName}</span>
                          <span>·</span>
                          <span>{rep.region}</span>
                          <span>·</span>
                          <span>{timeText}</span>
                          <span className="hidden sm:inline">·</span>
                          <span className="hidden sm:inline">{cat.stageName}</span>
                        </div>
                        {closeNote ? (
                          <p className="mt-1 line-clamp-2 text-[12px] text-[var(--ink-2)] sm:line-clamp-1">
                            {closeNote}
                          </p>
                        ) : null}
                      </div>

                      <div
                        className="hidden shrink-0 items-center gap-1.5 sm:flex"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedId(rep.id)}
                          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[var(--neutral-3)]/80 px-3 text-[12px] font-semibold text-[var(--ink)] transition group-hover:bg-[var(--neutral-3)] active:scale-[0.985]"
                        >
                          <span>详情</span>
                          <Ico name="chevron-right" size={12} />
                        </button>
                        {scope.canApproveBypass ? (
                          <button
                            type="button"
                            aria-label="删除记录"
                            onClick={() => handleDelete(rep)}
                            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-3)] transition hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)] active:scale-[0.985]"
                          >
                            <Ico name="trash" size={13} />
                          </button>
                        ) : null}
                      </div>
                    </div>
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
              const issueRectifyTask = rectifyByReportId.get(issue.reportId)
              const issueRectifyBadge = issueRectifyTask
                ? rectifyStatusBadgeMeta(getEffectiveRectifyStatus(issueRectifyTask))
                : null
              return (
                <div
                  key={issue.id}
                  className="flex flex-col gap-2.5 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)] sm:flex-row sm:items-start sm:justify-between sm:gap-3"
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
                      {issueRectifyBadge ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${issueRectifyBadge.className}`}
                        >
                          {issueRectifyBadge.label}
                        </span>
                      ) : null}
                      <span className="text-[13px] font-bold text-[var(--ink)]">
                        {issue.storeName}
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 whitespace-pre-line text-[12.5px] leading-relaxed ${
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
                    className={`w-full shrink-0 rounded-xl px-3 py-2 text-[12px] font-semibold transition-transform active:scale-[0.985] sm:w-auto sm:py-1.5 sm:text-[11.5px] ${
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
                  className="flex flex-col gap-2.5 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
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
                className="flex flex-col gap-2.5 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)] sm:flex-row sm:items-center sm:justify-between sm:gap-3"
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
            : viewTab === 'closed'
              ? visibleClosedEntries.length
              : viewTab === 'issues'
                ? visibleIssues.length
                : viewTab === 'stores'
                  ? visibleStores.length
                  : visibleSupervisors.length
        const totalPages = Math.ceil(totalItems / PAGE_SIZE)
        const hasMoreRemote =
          dataMode === 'all' && reportsMeta.total > allReports.length
        if (totalPages <= 1 && !hasMoreRemote) return null
        const safePage = Math.min(currentPage, Math.max(1, totalPages))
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
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] tabular-nums text-[var(--ink-3)]">
                共 {totalItems} 条 · 第 {safePage} / {Math.max(1, totalPages)} 页
              </span>
              {hasMoreRemote ? (
                <button
                  type="button"
                  disabled={reportsMeta.loadingMore}
                  onClick={() => void loadMorePatrolReports()}
                  className="inline-flex h-7 items-center rounded-full bg-[var(--min-blue-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--min-blue-ink)] transition hover:opacity-85 disabled:opacity-50"
                >
                  {reportsMeta.loadingMore
                    ? '加载中…'
                    : `加载更多历史（${allReports.length}/${reportsMeta.total}）`}
                </button>
              ) : null}
            </div>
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

      {(() => {
        const sourceEntries =
          viewTab === 'closed' ? visibleClosedEntries : displayEntries
        const flatReports = sourceEntries.flatMap((entry) =>
          entry.kind === 'opening_group'
            ? Object.values(entry.stages).filter((r): r is PatrolReportRecord => Boolean(r))
            : [entry.report]
        )
        const activeIdx = expandedId ? flatReports.findIndex((r) => r.id === expandedId) : -1
        const activeDrawerReport =
          activeIdx >= 0
            ? flatReports[activeIdx]
            : expandedId
              ? (scopedAllReports.find((r) => r.id === expandedId) ?? null)
              : null
        const prevReport = activeIdx > 0 ? flatReports[activeIdx - 1] : null
        const nextReport =
          activeIdx >= 0 && activeIdx < flatReports.length - 1
            ? flatReports[activeIdx + 1]
            : null
        return (
          <PatrolReportDetailDrawer
            report={activeDrawerReport}
            rectifyTask={
              activeDrawerReport ? rectifyByReportId.get(activeDrawerReport.id) : undefined
            }
            canDelete={scope.canDeleteReport}
            hasPrev={Boolean(prevReport)}
            hasNext={Boolean(nextReport)}
            onPrev={prevReport ? () => setExpandedId(prevReport.id) : undefined}
            onNext={nextReport ? () => setExpandedId(nextReport.id) : undefined}
            onDelete={handleDelete}
            onClose={() => setExpandedId(null)}
          />
        )
      })()}

      <PatrolDeleteConfirmModal
        open={Boolean(pendingDeleteReport)}
        title="确认删除巡检报告？"
        description={
          pendingDeleteReport
            ? `删除「${pendingDeleteReport.storeName}」（${pendingDeleteReport.patrolDate}）的巡检报告后，关联的整改单也将一并清除且无法恢复。`
            : ''
        }
        onCancel={() => setPendingDeleteReport(null)}
        onConfirm={confirmDeleteReport}
      />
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

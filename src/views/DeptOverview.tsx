import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { motion, useMotionValue } from 'motion/react'
import { SPRING_PILL } from '@/lib/motion'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import Ico from '@/components/Ico'
import FlowTrackBeamOverlay from '@/components/FlowTrackBeamOverlay'
import LocationReviewModal from '@/components/LocationReviewModal'
import YunamanLineBanner from '@/components/YunamanLineBanner'
import HomeTrendShaderChart from '@/components/HomeTrendShaderChart'
import ProvinceGrowthCard from '@/components/ProvinceGrowthCard'
import { DeptPipelineForm, DeptPipelineRecords } from '@/components/DeptPipelineWorkspace'
import { KefuStoreTaskBoard, useKefuStageCounts } from '@/components/KefuStoreTaskBoard'
import { CompliancePatrolBoard } from '@/components/CompliancePatrolBoard'
import { ParticleLoader } from '@/components/ParticleLoader'
import ComplianceOnlinePendingBoard from '@/components/patrol/ComplianceOnlinePendingBoard'
import { ComplianceOverdueSpecialSection } from '@/components/patrol/ComplianceOverdueSpecialSection'
import { ComplianceSelfCheckBoard } from '@/components/patrol/ComplianceSelfCheckBoard'
import { SelfCheckSubmissionMatrix } from '@/components/patrol/SelfCheckSubmissionMatrix'
import {
  PATROL_CATEGORIES,
  useScopedPatrolReportCounts,
  type PatrolCategory,
  type PatrolCheckInRecord,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { normalizeProvinceName } from '@/data/china-regions'
import { PeixunAssessmentListSection } from '@/components/PeixunAssessmentModal'
import { QuyuIdleStaffSection } from '@/components/QuyuIdleStaffSection'
import { PeixunGanttBoard } from '@/components/PeixunGanttBoard'
import { PeixunStoreSidebar } from '@/components/PeixunStoreSidebar'
import { QuyuRoleBar } from '@/components/QuyuRoleBar'
import DeptSnowDrift from '@/components/DeptSnowDrift'
import {
  YunnanOnlineCompletedFilings,
  YunnanOnlineFilingPanel
} from '@/components/YunnanOnlineFilingPanel'

const DeptCustomerCalendar = lazy(() => import('@/components/DeptCustomerCalendar'))
const ComplianceDailyScoreBoard = lazy(() => import('@/components/ComplianceDailyScoreBoard'))
const ComplianceOpeningRevenueBoard = lazy(
  () => import('@/components/patrol/ComplianceOpeningRevenueBoard')
)
const ProvinceMap = lazy(() => import('@/components/ProvinceMap'))
import { toast } from '@/lib/toast'
import { useWorkspaceTheme } from '@/lib/theme'
import {
  customStageDisplayOf,
  departmentOfParam,
  resolveDeptStageKey,
  routeStageKeyOf,
  stages
} from '@/data/org'
import { childTasksOf, tasksOf, tasksOfDepartment } from '@/data/tasks'
import {
  canViewCustomerCase,
  getCustomerCases,
  removeCustomerCase,
  saveCustomerCases,
  upsertCustomerCase,
  type CustomerCase,
  type CustomerStepData
} from '@/data/customer-pipeline'
import {
  markCaseNotificationsRead,
  pushLeadAssignNotification
} from '@/data/notifications'
import { useLocationReviews } from '@/data/location-reviews'
import { attachDrawingsToStore, useStoresStore } from '@/data/stores'
import {
  buildSyncedQuyuLanes,
  resolveQuyuAccessContext,
  type QuyuPerspective
} from '@/lib/quyu-access'
import {
  PEIXUN_GANTT_LABELS,
  QUYU_SUPERVISOR_LABELS,
  peixunScheduleStore,
  quyuSupervisorStore
} from '@/data/peixun-gantt'
import { useQuyuInspectionPolicy } from '@/data/quyu-inspection-policy'
import { getTaskRecord } from '@/data/task-records'
import {
  canAccessTask,
  getSession,
  isAdminOnlyTask,
  isAnyAdmin,
  listQuyuAccounts,
  subscribeAccountsChanged
} from '@/utils/auth'
import type { StandardTask, TaskStatus } from '@/types/domain'
import { fmtNum } from '@/data/business'
import './DeptOverview.css'

/* ------------------------------ 看板日期与趋势工具 ------------------------------ */

function parseStoreYm(raw?: string): { year: number; month: number; ym: string } | null {
  if (!raw) return null
  const m = raw.trim().match(/^(\d{4})[-/](\d{1,2})/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null
  return { year, month, ym: `${year}-${String(month).padStart(2, '0')}` }
}

export interface DeptOverviewProps {
  global?: boolean
}

export default function DeptOverview({ global = false }: DeptOverviewProps) {
  const location = useLocation()
  const { dept: deptParam } = useParams()
  useWorkspaceTheme()
  const [formExpanded, setFormExpanded] = useState(false)
  const [trendGranularity, setTrendGranularity] = useState<'year' | 'month'>('year')

  /* 首页 = 跨部门全局视图；部门页只保留空壳，等待业务接入 */
  const isGlobal = global || location.pathname === '/home'
  const dept = isGlobal ? null : departmentOfParam(deptParam)

  /* 部门页：标准任务库决定的参与阶段与完成情况 */
  const deptTasks = dept ? tasksOfDepartment(dept.key) : []
  const deptStageKeys = new Set(deptTasks.map((task) => task.stage))
  const deptStages = stages.filter((stage) => deptStageKeys.has(stage.key))

  /* 部门页状态筛选、聚焦任务与弹窗填报 */
  const [searchParams, setSearchParams] = useSearchParams()
  const stageQuery = searchParams.get('stage')
  const caseQuery = searchParams.get('caseId')
  const locationQuery = searchParams.get('locationId')
  const reportIdQuery = searchParams.get('reportId')
  const storeQuery = searchParams.get('store')
  const focusQuery = searchParams.get('_focus')
  const defaultStageKey = deptStages[0]?.key ?? null
  const locationReviews = useLocationReviews()
  const [activeLocationModalId, setActiveLocationModalId] = useState<string | null>(null)

  const [focusedStageKey, setFocusedStageKey] = useState<string | null>(() =>
    resolveDeptStageKey(dept?.key, stageQuery, deptStages)
  )
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [recordVersion] = useState(0)
  const [customerCases, setCustomerCases] = useState<CustomerCase[]>(() =>
    dept ? getCustomerCases(dept.key) : []
  )
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)
  const [highlightedCaseId, setHighlightedCaseId] = useState<string | null>(null)

  /* 加盟商赋能培训规划（peixun S6）& 区域培训交付 / 开业督导排期（quyu S5）：左筹备中门店 + 中右甘特图排期看板 */
  const session = getSession()
  const isPeixunCertView = dept?.key === 'peixun' && focusedStageKey === 's6'
  const isQuyuSupervisorView = dept?.key === 'quyu' && focusedStageKey === 's5'
  const isGanttWorkbenchView = isPeixunCertView || isQuyuSupervisorView
  const allStores = useStoresStore()
  const preparingStores = useMemo(
    () => allStores.filter((s) => s.status === '筹备中'),
    [allStores]
  )
  const operatingStores = useMemo(
    () => allStores.filter((s) => s.status === '营业中'),
    [allStores]
  )
  const closedStores = useMemo(
    () => allStores.filter((s) => s.status === '闭店'),
    [allStores]
  )
  // 首页看板实时联动「全门店管理」台账数据（不含金钱与会员，TOP 与总览剔除闭店）
  const liveHomeStats = useMemo(() => {
    const activeStores = allStores.filter(
      (s) => s.status === '营业中' || s.status === '筹备中'
    )
    const activeTotal = activeStores.length
    const provMap = new Map<string, number>()
    let singleCount = 0
    let agencyCount = 0
    for (const st of activeStores) {
      const prov = (st.province || '')
        .replace(/(省|市|自治区|特别行政区|维吾尔|回族|壮族)/g, '')
        .trim()
      if (prov) provMap.set(prov, (provMap.get(prov) ?? 0) + 1)
      if (st.cooperationMode === '代理') {
        agencyCount += 1
      } else {
        singleCount += 1
      }
    }
    const sShare = activeTotal > 0 ? +((singleCount / activeTotal) * 100).toFixed(1) : 0
    const aShare = activeTotal > 0 ? +(100 - sShare).toFixed(1) : 0
    const sorted = Array.from(provMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
    const maxVal = sorted[0]?.[1] ?? 1
    const rows = sorted.map(([name, stores]) => ({
      name,
      stores,
      pct: Math.round((stores / maxVal) * 100)
    }))
    const topSum = rows.reduce((s, p) => s + p.stores, 0)
    const topShare = activeTotal > 0 ? ((topSum / activeTotal) * 100).toFixed(1) : '0.0'
    const prepShare = activeTotal > 0 ? +((preparingStores.length / activeTotal) * 100).toFixed(1) : 0
    const abnormalCount = allStores.filter((s) => s.status === '异常').length

    // 城市等级分布（营业中 + 筹备中）
    const tierOrder = ['一线', '新一线', '二线', '三线', '四线及以下']
    const tierCounts = new Map<string, number>()
    for (const st of activeStores) {
      const t = (st.cityTier || '').trim()
      if (!t) continue
      tierCounts.set(t, (tierCounts.get(t) ?? 0) + 1)
    }
    const maxTierVal = Math.max(1, ...Array.from(tierCounts.values()))
    const cityTierRows = tierOrder.map((name) => {
      const count = tierCounts.get(name) ?? 0
      return {
        name,
        count,
        share: activeTotal > 0 ? ((count / activeTotal) * 100).toFixed(1) : '0.0',
        pct: Math.round((count / maxTierVal) * 100)
      }
    })

    // 年度 & 月度增长趋势 + 闭店率算法（按开闭店真实日期）
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() + 1

    const openedRecords: Array<{ year: number; ym: string; isClosed: boolean }> = []
    for (const st of allStores) {
      if (st.status !== '营业中' && st.status !== '闭店') continue
      const parsed = parseStoreYm(st.openedAt || st.signDate)
      if (parsed) {
        openedRecords.push({
          year: parsed.year,
          ym: parsed.ym,
          isClosed: st.status === '闭店'
        })
      }
    }

    // 1. 年度维度：从最早有开业记录的年份到当年（至少近 3 年）
    const minYear = openedRecords.reduce(
      (min, r) => Math.min(min, r.year),
      currentYear - 2
    )
    const years: number[] = []
    for (let y = minYear; y <= currentYear; y += 1) years.push(y)

    const yearLabels = years.map((y) => `${y}年`)
    const yearOpenedSeries: number[] = []
    const yearClosedSeries: number[] = []
    const yearCumulativeSeries: number[] = []
    const yearCloseRateSeries: number[] = []
    const yearGrowthRateSeries: number[] = []
    let runningOperatingY = 0
    let currentYearOpen = 0
    let currentYearClose = 0
    let currentYearCloseRate = 0
    let currentYearGrowthRate = 0

    for (const y of years) {
      const opened = openedRecords.filter((r) => r.year === y).length
      const closed = openedRecords.filter((r) => r.year === y && r.isClosed).length
      const startOperating = runningOperatingY
      const base = startOperating + opened
      // 年度闭店率 = 当年闭店门店数 ÷ (年初在营门店数 + 当年新开门店数) × 100%
      const rate = base > 0 ? +((closed / base) * 100).toFixed(1) : 0
      // 年度增长率 = (当年新开 - 当年闭店) ÷ 年初在营门店数 × 100%
      const netDelta = opened - closed
      const gRate =
        startOperating > 0 ? +((netDelta / startOperating) * 100).toFixed(1) : netDelta > 0 ? 100 : 0
      yearOpenedSeries.push(opened)
      yearClosedSeries.push(closed)
      yearCloseRateSeries.push(rate)
      yearGrowthRateSeries.push(gRate)
      runningOperatingY = Math.max(0, base - closed)
      yearCumulativeSeries.push(runningOperatingY)
      if (y === currentYear) {
        currentYearOpen = opened
        currentYearClose = closed
        currentYearCloseRate = rate
        currentYearGrowthRate = gRate
      }
    }

    // 2. 月度维度：近 12 个月
    const monthKeys: Array<{ ym: string; label: string }> = []
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(currentYear, currentMonth - 1 - i, 1)
      const yy = d.getFullYear()
      const mm = d.getMonth() + 1
      monthKeys.push({
        ym: `${yy}-${String(mm).padStart(2, '0')}`,
        label: `${mm}月`
      })
    }
    const firstMonthYm = monthKeys[0]?.ym ?? ''
    // 月度期初基数 = 早于近 12 个月窗口期且未闭店的在营门店
    let runningOperatingM = openedRecords.filter(
      (r) => r.ym < firstMonthYm && !r.isClosed
    ).length
    const monthLabels = monthKeys.map((m) => m.label)
    const monthOpenedSeries: number[] = []
    const monthClosedSeries: number[] = []
    const monthCumulativeSeries: number[] = []
    const monthCloseRateSeries: number[] = []
    const monthGrowthRateSeries: number[] = []
    let currentMonthOpen = 0
    let currentMonthClose = 0
    let currentMonthCloseRate = 0
    let currentMonthGrowthRate = 0

    for (let idx = 0; idx < monthKeys.length; idx += 1) {
      const key = monthKeys[idx]!.ym
      const opened = openedRecords.filter((r) => r.ym === key).length
      const closed = openedRecords.filter((r) => r.ym === key && r.isClosed).length
      const startOperating = runningOperatingM
      const base = startOperating + opened
      // 月度闭店率 = 当月闭店门店数 ÷ (月初在营门店数 + 当月新开门店数) × 100%
      const rate = base > 0 ? +((closed / base) * 100).toFixed(1) : 0
      // 月度增长率 = (当月新开 - 当月闭店) ÷ 月初在营门店数 × 100%
      const netDelta = opened - closed
      const gRate =
        startOperating > 0 ? +((netDelta / startOperating) * 100).toFixed(1) : netDelta > 0 ? 100 : 0
      monthOpenedSeries.push(opened)
      monthClosedSeries.push(closed)
      monthCloseRateSeries.push(rate)
      monthGrowthRateSeries.push(gRate)
      runningOperatingM = Math.max(0, base - closed)
      monthCumulativeSeries.push(runningOperatingM)
      if (idx === monthKeys.length - 1) {
        currentMonthOpen = opened
        currentMonthClose = closed
        currentMonthCloseRate = rate
        currentMonthGrowthRate = gRate
      }
    }

    return {
      activeTotal,
      provinceCount: provMap.size,
      preparingCount: preparingStores.length,
      operatingCount: operatingStores.length,
      abnormalCount,
      closedCount: closedStores.length,
      prepShare,
      cityTierRows,
      singleStores: singleCount,
      agencyStores: agencyCount,
      singleShare: sShare,
      agencyShare: aShare,
      topRows: rows,
      topShare,
      yearTrend: {
        labels: yearLabels,
        opened: yearOpenedSeries,
        closed: yearClosedSeries,
        cumulative: yearCumulativeSeries,
        closeRates: yearCloseRateSeries,
        growthRates: yearGrowthRateSeries,
        netAdd:
          yearOpenedSeries.reduce((s, v) => s + v, 0) -
          yearClosedSeries.reduce((s, v) => s + v, 0),
        periodOpen: currentYearOpen,
        periodClose: currentYearClose,
        closeRate: currentYearCloseRate,
        growthRate: currentYearGrowthRate
      },
      monthTrend: {
        labels: monthLabels,
        opened: monthOpenedSeries,
        closed: monthClosedSeries,
        cumulative: monthCumulativeSeries,
        closeRates: monthCloseRateSeries,
        growthRates: monthGrowthRateSeries,
        netAdd:
          monthOpenedSeries.reduce((s, v) => s + v, 0) -
          monthClosedSeries.reduce((s, v) => s + v, 0),
        periodOpen: currentMonthOpen,
        periodClose: currentMonthClose,
        closeRate: currentMonthCloseRate,
        growthRate: currentMonthGrowthRate
      }
    }
  }, [allStores, preparingStores.length, operatingStores.length, closedStores.length])
  const peixunGanttItems = peixunScheduleStore.useItems()
  const peixunTrainingStores = peixunScheduleStore.useLanes()
  const quyuSupervisorItems = quyuSupervisorStore.useItems()
  const quyuSupervisors = quyuSupervisorStore.useLanes()

  const activeGanttStore = isQuyuSupervisorView
    ? quyuSupervisorStore
    : peixunScheduleStore
  const activeGanttLabels = isQuyuSupervisorView
    ? QUYU_SUPERVISOR_LABELS
    : PEIXUN_GANTT_LABELS
  const activeGanttItems = isQuyuSupervisorView
    ? quyuSupervisorItems
    : peixunGanttItems
  const activeGanttLanes = isQuyuSupervisorView
    ? quyuSupervisors
    : peixunTrainingStores

  const [selectedPeixunStoreId, setSelectedPeixunStoreId] = useState<string | null>(null)
  const quyuInspectionPolicy = useQuyuInspectionPolicy()
  const quyuOpeningDays = quyuInspectionPolicy.openingDays
  const storeLearningDays = quyuInspectionPolicy.learningDays
  const [peixunFocusReq, setPeixunFocusReq] = useState<{ date: string; seq: number } | null>(
    null
  )
  const [quyuPerspective, setQuyuPerspective] = useState<QuyuPerspective>('gm_all')
  const [quyuManagerName, setQuyuManagerName] = useState('')
  const [quyuSupervisorLaneId, setQuyuSupervisorLaneId] = useState('')
  const [quyuManagerFilterLaneId, setQuyuManagerFilterLaneId] = useState('')
  const [accountsVersion, setAccountsVersion] = useState(0)

  useEffect(() => subscribeAccountsChanged(() => setAccountsVersion((v) => v + 1)), [])

  useEffect(() => {
    if (dept?.key !== 'quyu') return
    quyuSupervisorStore.syncLanes(buildSyncedQuyuLanes(quyuSupervisors))
  }, [dept?.key, accountsVersion, quyuSupervisors])

  const selectedStoreManagerName = useMemo(() => {
    if (!selectedPeixunStoreId) return undefined
    const found = preparingStores.find((s) => s.id === selectedPeixunStoreId)
    return found?.regionalManager?.trim() || undefined
  }, [preparingStores, selectedPeixunStoreId])

  const quyuAccess = useMemo(() => {
    if (dept?.key !== 'quyu') return null
    return resolveQuyuAccessContext({
      session,
      preparingStores,
      allLanes: quyuSupervisors,
      allItems: quyuSupervisorItems,
      options: {
        perspective: quyuPerspective,
        selectedManagerName: quyuManagerName,
        selectedSupervisorLaneId: quyuSupervisorLaneId,
        managerFilterLaneId: quyuManagerFilterLaneId,
        selectedStoreManagerName
      }
    })
  }, [
    dept?.key,
    session,
    preparingStores,
    quyuSupervisors,
    quyuSupervisorItems,
    quyuPerspective,
    quyuManagerName,
    quyuSupervisorLaneId,
    quyuManagerFilterLaneId,
    selectedStoreManagerName,
    accountsVersion
  ])

  const ganttPreparingStores =
    isQuyuSupervisorView && quyuAccess ? quyuAccess.visiblePreparingStores : preparingStores
  const ganttVisibleLanes =
    isQuyuSupervisorView && quyuAccess ? quyuAccess.visibleLanes : activeGanttLanes
  const ganttVisibleItems =
    isQuyuSupervisorView && quyuAccess ? quyuAccess.visibleItems : activeGanttItems

  const quyuScheduledStoreCount = useMemo(() => {
    if (!quyuAccess) return 0
    const scheduledIds = new Set(quyuAccess.visibleItems.map((it) => it.storeId).filter(Boolean))
    return quyuAccess.visiblePreparingStores.filter((s) => scheduledIds.has(s.id)).length
  }, [quyuAccess])

  useEffect(() => {
    setSelectedPeixunStoreId(null)
    setQuyuPerspective('gm_all')
    setQuyuManagerName('')
    setQuyuSupervisorLaneId('')
    setQuyuManagerFilterLaneId('')
  }, [dept?.key, focusedStageKey])

  useEffect(() => {
    if (!isGanttWorkbenchView) return
    activeGanttStore.ensureSeed(preparingStores)
  }, [isGanttWorkbenchView, activeGanttStore, preparingStores])

  useEffect(() => {
    if (
      selectedPeixunStoreId &&
      !ganttPreparingStores.some((s) => s.id === selectedPeixunStoreId) &&
      !(isQuyuSupervisorView && operatingStores.some((s) => s.id === selectedPeixunStoreId))
    ) {
      setSelectedPeixunStoreId(null)
    }
  }, [ganttPreparingStores, operatingStores, isQuyuSupervisorView, selectedPeixunStoreId])

  /* 左侧任务流 & 中间表单独立滚动 + Motion 圆形进度指示 */
  const flowCanvasRef = useRef<HTMLDivElement | null>(null)

  const formScrollRef = useRef<HTMLElement | null>(null)
  const [formHasOverflow, setFormHasOverflow] = useState(false)
  const formScrollYProgress = useMotionValue(0)

  const syncFormScroll = () => {
    const el = formScrollRef.current
    if (!el) return
    const maxScroll = el.scrollHeight - el.clientHeight
    setFormHasOverflow(maxScroll > 6)
    formScrollYProgress.set(maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0)
  }

  /*
   * 阶段选择写入 URL（单标签页为 ?stage=index，多标签页为 ?stage=tab1/tab2...），刷新后停在同一阶段。
   * 旧的 ?stage=s1..s11 也可兼容解析，并自动规范化到 index / tab*。
   */
  useEffect(() => {
    if (isGlobal) return
    if (dept?.key === 'quyu' && (stageQuery === 'self_check' || stageQuery === 'patrol_reports')) return
    const next = resolveDeptStageKey(dept?.key, stageQuery, deptStages) ?? defaultStageKey
    const nextRoute = next ? routeStageKeyOf(dept?.key, next, deptStages) : null
    setFocusedStageKey(next)
    if (stageQuery !== nextRoute) {
      const nextParams: Record<string, string> = {}
      if (nextRoute) nextParams.stage = nextRoute
      if (caseQuery) nextParams.caseId = caseQuery
      if (locationQuery) nextParams.locationId = locationQuery
      if (reportIdQuery) nextParams.reportId = reportIdQuery
      if (storeQuery) nextParams.store = storeQuery
      if (focusQuery) nextParams._focus = focusQuery
      setSearchParams(nextParams, { replace: true })
    }
  }, [
    isGlobal,
    stageQuery,
    caseQuery,
    locationQuery,
    reportIdQuery,
    storeQuery,
    focusQuery,
    dept?.key
  ])

  /* 切换部门时重置局域选中态并加载该部门客户记录（自动清理已废弃任务节点的遗留脏数据） */
  useEffect(() => {
    setSelectedTaskId(null)
    setActiveCaseId(null)
    setFormExpanded(false)
    if (!dept) {
      setCustomerCases([])
      return
    }
    const validIds = new Set(tasksOfDepartment(dept.key).map((t) => t.id))
    const raw = getCustomerCases(dept.key)
    const valid = raw.filter((c) => validIds.has(c.currentTaskId))
    if (valid.length !== raw.length) {
      saveCustomerCases(dept.key, valid)
    }
    setCustomerCases(valid)
  }, [dept?.key])

  /* 通知跳转携带 ?caseId=... 时，切换至对应阶段与节点并在下方已记录列表中定位高亮该客户（不填入编辑表单） */
  useEffect(() => {
    if (isGlobal || !dept || !caseQuery) return
    const matched = customerCases.find((c) => c.id === caseQuery)
    if (!matched) return
    const matchedTask = deptTasks.find((t) => t.id === matched.currentTaskId)
    if (matchedTask && matchedTask.stage !== focusedStageKey) {
      setFocusedStageKey(matchedTask.stage)
    }
    setSelectedTaskId(matched.currentTaskId)
    setHighlightedCaseId(matched.id)
    const nextRoute = matchedTask
      ? routeStageKeyOf(dept.key, matchedTask.stage, deptStages)
      : stageQuery
    setSearchParams(nextRoute ? { stage: nextRoute } : {}, { replace: true })
  }, [isGlobal, dept?.key, caseQuery, customerCases])

  useEffect(() => {
    if (!highlightedCaseId) return
    const timer = window.setTimeout(() => setHighlightedCaseId(null), 6000)
    return () => window.clearTimeout(timer)
  }, [highlightedCaseId])

  /* 通知跳转携带 ?locationId=... 时，直接打开高德地图点位详情与督导留言弹窗 */
  useEffect(() => {
    if (isGlobal || !dept || !locationQuery) return
    const matched = locationReviews.find((l) => l.id === locationQuery)
    if (!matched) return
    setActiveLocationModalId(matched.id)
    const resolved =
      resolveDeptStageKey(dept.key, stageQuery, deptStages) ?? defaultStageKey
    const nextRoute = resolved ? routeStageKeyOf(dept.key, resolved, deptStages) : null
    setSearchParams(nextRoute ? { stage: nextRoute } : {}, { replace: true })
  }, [isGlobal, dept?.key, locationQuery, locationReviews])

  const selectTaskRecord = (task: StandardTask) => {
    if (!canAccessTask(task.id, task.dept)) {
      return
    }
    if (task.dept === 'zhaoshang' && task.code === 'L1') {
      setActiveCaseId(null)
    }
    setSelectedTaskId(task.id)
  }

  const taskRecordOf = (taskId: string) => {
    void recordVersion
    return getTaskRecord(taskId)
  }
  const taskStatusOf = (taskId: string): TaskStatus => taskRecordOf(taskId)?.status ?? 'todo'

  const flowStages = focusedStageKey
    ? deptStages.filter((s) => s.key === focusedStageKey)
    : deptStages

  /* 将流转阶段展平为顺序卡片流：每个顶层任务一张卡片（如 L1、L2、L3），有子任务则紧跟分支卡片（如 L2a–L2d） */
  const flowSteps = flowStages.flatMap((stage) => {
    const stageTasksAll = dept ? tasksOf(dept.key, stage.key) : []
    const topTasks = stageTasksAll.filter((t) => !t.parent)
    return topTasks.map((task) => ({
      stage,
      task,
      children: childTasksOf(task)
    }))
  })

  /* 供三栏客户流转使用的有序节点清单（含 L1、L2、L2a~L2d、L3...） */
  const pipelineTasks = flowSteps.flatMap((step) => [step.task, ...step.children])
  const deptTaskIds = new Set(deptTasks.map((t) => t.id))
  const visibleCases = customerCases.filter(
    (c) => deptTaskIds.has(c.currentTaskId) && canViewCustomerCase(c, session)
  )
  const activeCase = visibleCases.find((c) => c.id === activeCaseId) ?? null
  const kefuStageCounts = useKefuStageCounts()
  const [kefuShowAllStages, setKefuShowAllStages] = useState(true)
  const kefuTotalCount = useMemo(
    () => Object.values(kefuStageCounts).reduce((sum, n) => sum + n, 0),
    [kefuStageCounts]
  )
  const compliancePatrolCounts = useScopedPatrolReportCounts()
  const [compliancePatrolCategory, setCompliancePatrolCategory] = useState<PatrolCategory | null>(
    null
  )
  const [focusedPatrolStore, setFocusedPatrolStore] = useState<{
    storeName: string
    reportId?: string
    openDrawer?: boolean
    nonce: number
  } | null>(null)
  const isComplianceS8Board = dept?.key === 'compliance' && focusedStageKey === 's8'
  const isComplianceOpeningView = isComplianceS8Board && compliancePatrolCategory === 'opening'
  const isComplianceOnlineView = isComplianceS8Board && compliancePatrolCategory === 'online'
  const [quyuSelfCheckActive, setQuyuSelfCheckActive] = useState(
    () => dept?.key === 'quyu' && stageQuery === 'self_check'
  )
  const [quyuPatrolBoardActive, setQuyuPatrolBoardActive] = useState(
    () => dept?.key === 'quyu' && stageQuery === 'patrol_reports'
  )
  const isQuyuSelfCheckBoard = dept?.key === 'quyu' && quyuSelfCheckActive
  const isQuyuPatrolBoard = dept?.key === 'quyu' && quyuPatrolBoardActive

  /* 同步区域运营部 URL 切换（门店自检 / 巡检报告） */
  useEffect(() => {
    if (dept?.key !== 'quyu') return
    if (stageQuery === 'self_check') {
      setQuyuSelfCheckActive(true)
      setQuyuPatrolBoardActive(false)
    } else if (stageQuery === 'patrol_reports') {
      setQuyuPatrolBoardActive(true)
      setQuyuSelfCheckActive(false)
    }
  }, [dept?.key, stageQuery])

  /* 邮件通知等深链携带 ?store=...&reportId=... 时，定位门店并直接展开右侧报告详情抽屉 */
  useEffect(() => {
    if (isGlobal || !dept || (!reportIdQuery && !storeQuery)) return
    if (
      dept.key === 'compliance' ||
      (dept.key === 'quyu' && (stageQuery === 'patrol_reports' || stageQuery === 'self_check'))
    ) {
      if (dept.key === 'compliance') {
        setCompliancePatrolCategory(null)
      }
      if (dept.key === 'quyu') {
        if (stageQuery === 'self_check') {
          setQuyuSelfCheckActive(true)
          setQuyuPatrolBoardActive(false)
        } else {
          setQuyuPatrolBoardActive(true)
          setQuyuSelfCheckActive(false)
        }
      }
      setFocusedPatrolStore({
        storeName: storeQuery ?? '',
        reportId: reportIdQuery ?? undefined,
        openDrawer: true,
        nonce: Date.now()
      })
      const resolvedStage =
        resolveDeptStageKey(dept.key, stageQuery, deptStages) ?? defaultStageKey
      const nextStage =
        dept.key === 'quyu'
          ? stageQuery === 'self_check'
            ? 'self_check'
            : 'patrol_reports'
          : resolvedStage
            ? routeStageKeyOf(dept.key, resolvedStage, deptStages)
            : null
      setSearchParams(nextStage ? { stage: nextStage } : {}, { replace: true })
    }
  }, [isGlobal, dept?.key, stageQuery, reportIdQuery, storeQuery, focusQuery])

  /* 区域运营部「门店自检」联动右上角视角切换（切到区域管理/区域督导时实时过滤对应区域自检数据） */
  const quyuSelfCheckScopeOverride = useMemo(() => {
    if (dept?.key !== 'quyu' || !quyuAccess?.isPreviewingSubordinate) return undefined
    const storeById = new Map(allStores.map((s) => [s.id, s]))
    const storeByName = new Map(allStores.map((s) => [s.name, s]))
    const quyuAccounts = listQuyuAccounts()

    const matchesByManagerAndProvinces = (
      r: PatrolReportRecord,
      managerNames: Set<string>,
      provinces: Set<string>
    ): boolean => {
      const s =
        (r.storeId ? storeById.get(r.storeId) : undefined) ??
        (r.storeName ? storeByName.get(r.storeName) : undefined)
      if (s) {
        const rm = s.regionalManager?.trim()
        if (rm && managerNames.has(rm)) return true
        if (provinces.size > 0 && s.province && provinces.has(normalizeProvinceName(s.province))) {
          return true
        }
        return false
      }
      if (r.region && provinces.size > 0) {
        const normRegion = normalizeProvinceName(r.region)
        for (const p of provinces) {
          if (normRegion.includes(p)) return true
        }
      }
      return false
    }

    if (quyuPerspective === 'manager') {
      const targetMgr = (quyuManagerName || quyuAccess.managerOptions[0] || '').trim()
      const mgrAcc = quyuAccounts.find((a) => a.displayName.trim() === targetMgr)
      const mgrUser = mgrAcc?.username?.trim().toLowerCase() || ''
      const teamUsernames = new Set<string>(mgrUser ? [mgrUser] : [])
      const teamNames = new Set<string>(targetMgr ? [targetMgr] : [])
      if (mgrUser) {
        for (const acc of quyuAccounts) {
          if (acc.managerUsername?.trim().toLowerCase() === mgrUser) {
            teamUsernames.add(acc.username.trim().toLowerCase())
            teamNames.add(acc.displayName.trim())
          }
        }
      }
      const provs = new Set(
        (mgrAcc?.managedProvinces ?? []).map(normalizeProvinceName).filter(Boolean)
      )
      const mgrNames = new Set(targetMgr ? [targetMgr] : [])
      const matchTeamOrRegion = (
        inspectorUsername?: string,
        inspectorName?: string,
        storeId?: string,
        storeName?: string,
        regionText?: string
      ): boolean => {
        if (inspectorUsername && teamUsernames.has(inspectorUsername.trim().toLowerCase())) {
          return true
        }
        if (inspectorName && teamNames.has(inspectorName.trim())) {
          return true
        }
        const s =
          (storeId ? storeById.get(storeId) : undefined) ??
          (storeName ? storeByName.get(storeName) : undefined)
        if (s) {
          const rm = s.regionalManager?.trim()
          if (rm && mgrNames.has(rm)) return true
          if (provs.size > 0 && s.province && provs.has(normalizeProvinceName(s.province))) {
            return true
          }
          return false
        }
        if (regionText && provs.size > 0) {
          const normRegion = normalizeProvinceName(regionText)
          for (const p of provs) {
            if (normRegion.includes(p)) return true
          }
        }
        return false
      }
      return {
        label: `区域管理 · ${targetMgr || '未指定'}`,
        canApproveBypass: true,
        matchesReport: (r: PatrolReportRecord) =>
          matchTeamOrRegion(r.inspectorUsername, r.inspectorName, r.storeId, r.storeName, r.region),
        matchesCheckIn: (c: PatrolCheckInRecord) =>
          matchTeamOrRegion(c.inspectorUsername, c.inspectorName, c.storeId, c.storeName, c.region),
        matchesSelfCheck: (r: PatrolReportRecord) =>
          matchesByManagerAndProvinces(r, mgrNames, provs),
        matchesStore: (s: (typeof allStores)[number]) => {
          const rm = s.regionalManager?.trim()
          if (rm && mgrNames.has(rm)) return true
          return Boolean(
            provs.size > 0 && s.province && provs.has(normalizeProvinceName(s.province))
          )
        }
      }
    }

    if (quyuPerspective === 'supervisor') {
      const targetLane =
        quyuSupervisors.find((l) => l.id === quyuSupervisorLaneId) ?? quyuSupervisors[0]
      const supName = targetLane?.name?.trim() || ''
      const supUser = targetLane?.supervisorUsername?.trim().toLowerCase() || ''
      const supAcc = quyuAccounts.find(
        (a) =>
          (supUser && a.username.trim().toLowerCase() === supUser) ||
          (supName && a.displayName.trim() === supName)
      )
      const mgrAcc = supAcc?.managerUsername
        ? quyuAccounts.find(
            (a) => a.username.trim().toLowerCase() === supAcc.managerUsername!.trim().toLowerCase()
          )
        : targetLane?.managerName
          ? quyuAccounts.find((a) => a.displayName.trim() === targetLane.managerName!.trim())
          : undefined
      const provs = new Set(
        [...(supAcc?.managedProvinces ?? []), ...(mgrAcc?.managedProvinces ?? [])]
          .map(normalizeProvinceName)
          .filter(Boolean)
      )
      const mgrNames = new Set(
        [mgrAcc?.displayName?.trim(), targetLane?.managerName?.trim(), supName].filter(
          (v): v is string => Boolean(v)
        )
      )
      const matchSelfOnly = (inspectorUsername?: string, inspectorName?: string): boolean => {
        if (supUser && inspectorUsername?.trim().toLowerCase() === supUser) return true
        if (supName && inspectorName?.trim() === supName) return true
        return false
      }
      return {
        label: `区域督导 · ${supName || '未指定'}`,
        canApproveBypass: false,
        matchesReport: (r: PatrolReportRecord) =>
          matchSelfOnly(r.inspectorUsername, r.inspectorName),
        matchesCheckIn: (c: PatrolCheckInRecord) =>
          matchSelfOnly(c.inspectorUsername, c.inspectorName),
        matchesSelfCheck: (r: PatrolReportRecord) => {
          if (supUser && r.inspectorUsername?.trim().toLowerCase() === supUser) return true
          if (supName && r.inspectorName?.trim() === supName) return true
          return matchesByManagerAndProvinces(r, mgrNames, provs)
        },
        matchesStore: (s: (typeof allStores)[number]) => {
          const rm = s.regionalManager?.trim()
          if (rm && mgrNames.has(rm)) return true
          return Boolean(
            provs.size > 0 && s.province && provs.has(normalizeProvinceName(s.province))
          )
        }
      }
    }

    return undefined
  }, [
    dept?.key,
    quyuAccess,
    quyuPerspective,
    quyuManagerName,
    quyuSupervisorLaneId,
    quyuSupervisors,
    allStores
  ])

  useEffect(() => {
    setQuyuSelfCheckActive(dept?.key === 'quyu' && stageQuery === 'self_check')
    setQuyuPatrolBoardActive(dept?.key === 'quyu' && stageQuery === 'patrol_reports')
  }, [dept?.key, stageQuery])

  const handleSaveStep = (data: CustomerStepData, advanceToNext: boolean) => {
    if (!dept || !selectedTask) return
    if (!canAccessTask(selectedTask.id, dept.key)) {
      toast('当前账号无权操作该任务节点', 'warning')
      return
    }
    const now = new Date().toISOString()
    const isLeadL1 = selectedTask.dept === 'zhaoshang' && selectedTask.code === 'L1'
    const isRepeatableForm =
      selectedTask.id === 'zhaoshang:s4:L9a' || selectedTask.id === 'yingjian:s5:4'
    const idx = pipelineTasks.findIndex((t) => t.id === selectedTask.id)
    const nextTask =
      advanceToNext && idx >= 0 && idx < pipelineTasks.length - 1 ? pipelineTasks[idx + 1] : null
    const nextAllowed = nextTask ? canAccessTask(nextTask.id, dept.key) : false

    /* L1 为初始线索登记：每次提交都新建独立客户并分配流转到 L2，绝不覆盖旧客户，也不在 L1 挂载当前客户 */
    if (!isLeadL1 && activeCase) {
      const updatedTitle =
        selectedTask.id === pipelineTasks[0]?.id && data.a
          ? data.a
          : activeCase.title || data.a || `客户 #${customerCases.length + 1}`
      const updated: CustomerCase = {
        ...activeCase,
        title: updatedTitle,
        assignee: data.assignee ?? activeCase.assignee,
        currentTaskId: nextTask ? nextTask.id : activeCase.currentTaskId,
        steps: {
          ...activeCase.steps,
          [selectedTask.id]: data
        },
        updatedAt: now
      }
      setCustomerCases(upsertCustomerCase(dept.key, updated))
      if (nextTask) {
        const assignPrefix = data.assignee ? `已分配给 ${data.assignee}，` : '已保存并'
        if (nextAllowed) {
          setSelectedTaskId(nextTask.id)
          toast(`${assignPrefix}推进至 ${nextTask.code} ${nextTask.name}`, 'success')
        } else {
          toast(`${assignPrefix}移交至 ${nextTask.code}（下一节点需由对应权限成员跟进）`, 'success')
        }
      } else {
        if (isRepeatableForm) {
          setActiveCaseId(null)
        }
        toast(`已保存 ${selectedTask.code} 记录`, 'success')
      }
      return
    }

    const newId = `case-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const created: CustomerCase = {
      id: newId,
      dept: dept.key,
      title: data.a || `客户 #${customerCases.length + 1}`,
      assignee: data.assignee ?? session?.displayName,
      currentTaskId: nextTask ? nextTask.id : selectedTask.id,
      steps: {
        [selectedTask.id]: data
      },
      createdAt: now,
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, created))

    if (isLeadL1 && data.assignee) {
      pushLeadAssignNotification({
        recipientName: data.assignee,
        caseId: newId,
        customerTitle: created.title,
        note: data.note,
        assignedBy: session?.displayName ?? '管理员',
        dept: dept.key
      })
    }

    if (isLeadL1) {
      /* L1 提交后清空选中客户，流转至 L2 下方列表登记，随时可继续录下一位新客户 */
      setActiveCaseId(null)
      if (nextTask && nextAllowed) {
        setSelectedTaskId(nextTask.id)
        toast(`已分配给 ${data.assignee ?? '招商人员'}，客户已进入 ${nextTask.code} ${nextTask.name}`, 'success')
      } else {
        toast(`已登记并分配给 ${data.assignee ?? '招商人员'}`, 'success')
      }
      return
    }

    if (isRepeatableForm) {
      setActiveCaseId(null)
      toast(`已保存新记录「${created.title}」`, 'success')
      return
    }

    setActiveCaseId(newId)
    if (nextTask) {
      const assignPrefix = data.assignee ? `已分配给 ${data.assignee}，并` : '已登记并'
      if (nextAllowed) {
        setSelectedTaskId(nextTask.id)
        toast(`${assignPrefix}进入 ${nextTask.code} ${nextTask.name}`, 'success')
      } else {
        toast(`${assignPrefix}移交至 ${nextTask.code}（下一节点需由对应权限成员跟进）`, 'success')
      }
    } else {
      toast(`已登记新客户「${created.title}」`, 'success')
    }
  }

  const handleReturnCurrentStage = (item: CustomerCase) => {
    if (dept && !canAccessTask(item.currentTaskId, dept.key)) {
      return
    }
    setActiveCaseId(item.id)
    setSelectedTaskId(item.currentTaskId)
    const cur = pipelineTasks.find((t) => t.id === item.currentTaskId)
    toast(
      cur
        ? `已返回「${item.title}」当前阶段：${pipelineTasks.length > 1 ? `${cur.code} ` : ''}${cur.name}`
        : `已加载「${item.title}」`,
      'info'
    )
  }

  const handleAdvanceCase = (item: CustomerCase) => {
    if (!dept) return
    if (!canAccessTask(item.currentTaskId, dept.key)) {
      toast('当前节点不属于您的权限范围，不可推进', 'warning')
      return
    }
    const idx = pipelineTasks.findIndex((t) => t.id === item.currentTaskId)
    if (idx < 0 || idx >= pipelineTasks.length - 1) {
      toast('该客户已在当前阶段的最后一个节点', 'info')
      return
    }
    const nextTask = pipelineTasks[idx + 1]
    const nextAllowed = canAccessTask(nextTask.id, dept.key)
    const updated: CustomerCase = {
      ...item,
      currentTaskId: nextTask.id,
      updatedAt: new Date().toISOString()
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))
    setActiveCaseId(updated.id)
    if (nextAllowed) {
      setSelectedTaskId(nextTask.id)
      toast(`「${item.title}」已推进至 ${nextTask.code} ${nextTask.name}`, 'success')
    } else {
      toast(`「${item.title}」已移交至 ${nextTask.code} ${nextTask.name}`, 'success')
    }
  }

  const handleDeleteCase = (item: CustomerCase) => {
    if (!dept) return
    setCustomerCases(removeCustomerCase(dept.key, item.id))
    if (activeCaseId === item.id) setActiveCaseId(null)
    toast(`已移除记录「${item.title}」`, 'info')
  }

  const handleSubmitForReview = (item: CustomerCase) => {
    if (!dept) return
    const now = new Date().toISOString()
    const updated: CustomerCase = {
      ...item,
      handoffStatus: 'pending_leader_review',
      rejectReason: undefined,
      submittedBy: session?.displayName ?? item.assignee ?? '招商专员',
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))
    markCaseNotificationsRead(item.id, 'handover_rejected')
    pushLeadAssignNotification({
      recipientName: '招商领导',
      kind: 'handover_review',
      targetRole: 'zhaoshang_leader',
      targetPath: '/dept/zhaoshang?stage=tab2',
      caseId: updated.id,
      customerTitle: updated.title,
      note: `${updated.submittedBy} 提交了签约移交表，请审核并移交客服`,
      assignedBy: updated.submittedBy ?? '招商专员',
      dept: dept.key
    })
    toast(`已提交「${updated.title}」交由领导审核`, 'success')
  }

  const handleHandoverToKefu = (item: CustomerCase) => {
    if (!dept) return
    if (!isAnyAdmin(session)) {
      toast('仅招商领导或管理员可执行移交客服', 'warning')
      return
    }
    const now = new Date().toISOString()
    const updated: CustomerCase = {
      ...item,
      handoffStatus: 'handed_over_kefu',
      handedOverAt: now,
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))

    const kefuCase: CustomerCase = {
      ...updated,
      id: `kefu-${updated.id}`,
      dept: 'kefu',
      assignee: undefined,
      handoffFrom: 'zhaoshang',
      currentTaskId: 'kefu:s5:2',
      updatedAt: now
    }
    upsertCustomerCase('kefu', kefuCase)
    markCaseNotificationsRead(item.id, 'handover_review')

    const l9aExtra = item.steps['zhaoshang:s4:L9a']?.extra
    const regionText = l9aExtra?.signRegion ? ` · ${l9aExtra.signRegion}` : ''
    pushLeadAssignNotification({
      recipientName: '客服部',
      kind: 'kefu_handoff',
      targetRole: 'kefu_team',
      targetPath: '/dept/kefu?stage=tab1',
      caseId: kefuCase.id,
      customerTitle: updated.title,
      note: `招商中心已审核移交${regionText}，请建服务群对接`,
      assignedBy: session?.displayName ?? '招商领导',
      dept: 'kefu'
    })
    const designAssignee = l9aExtra?.designAssignee?.trim()
    if (designAssignee) {
      const yingjianCase: CustomerCase = {
        ...updated,
        id: `yingjian-${updated.id}`,
        dept: 'yingjian',
        assignee: designAssignee,
        handoffFrom: 'zhaoshang',
        handoffStatus: 'draft',
        handedOverAt: undefined,
        currentTaskId: 'yingjian:s5:4',
        updatedAt: now
      }
      upsertCustomerCase('yingjian', yingjianCase)
      pushLeadAssignNotification({
        recipientName: designAssignee,
        kind: 'lead_assign',
        targetPath: '/dept/yingjian',
        caseId: yingjianCase.id,
        customerTitle: updated.title,
        note: `招商中心已移交并指定设计${regionText}，请查收交接资料并出图`,
        assignedBy: session?.displayName ?? '招商领导',
        dept: 'yingjian'
      })
    }
    toast(
      designAssignee
        ? `已将「${updated.title}」移交至客服部，并同步推送给指定设计「${designAssignee}」`
        : `已将「${updated.title}」移交至运营中心客服部`,
      'success'
    )
  }

  const handleRejectHandover = (item: CustomerCase, reason: string) => {
    if (!dept) return
    if (!isAnyAdmin(session)) {
      toast('仅招商领导或管理员可执行驳回', 'warning')
      return
    }
    const now = new Date().toISOString()
    const updated: CustomerCase = {
      ...item,
      handoffStatus: 'rejected',
      rejectReason: reason,
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))
    markCaseNotificationsRead(item.id, 'handover_review')

    const recipient = (item.submittedBy || item.assignee || '').trim()
    if (recipient) {
      pushLeadAssignNotification({
        recipientName: recipient,
        kind: 'handover_rejected',
        targetPath: '/dept/zhaoshang?stage=tab2',
        caseId: updated.id,
        customerTitle: updated.title,
        note: `驳回原因：${reason}`,
        assignedBy: session?.displayName ?? '招商领导',
        dept: dept.key
      })
    }
    toast(`已驳回「${updated.title}」给 ${recipient || '招商专员'} 修改`, 'info')
  }

  const handlePushDrawingToKefu = (item: CustomerCase) => {
    if (!dept) return
    const now = new Date().toISOString()
    const updated: CustomerCase = {
      ...item,
      handoffStatus: 'handed_over_kefu',
      handedOverAt: now,
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))

    const kefuCase: CustomerCase = {
      ...updated,
      id: `kefu-${updated.id}`,
      dept: 'kefu',
      assignee: undefined,
      handoffFrom: 'yingjian',
      currentTaskId: 'kefu:s5:2',
      updatedAt: now
    }
    upsertCustomerCase('kefu', kefuCase)

    const drExtra = item.steps['yingjian:s5:4']?.extra
    const dateNote = drExtra?.drawingDate ? ` · 出图时间 ${drExtra.drawingDate}` : ''
    const targetStoreName = (drExtra?.storeName || updated.title || '').trim()
    const { record: syncedStore } = attachDrawingsToStore({
      storeName: targetStoreName,
      drawings: {
        constructionFile: drExtra?.constructionFile?.trim() || undefined,
        floorplanFile: drExtra?.floorplanFile?.trim() || undefined,
        renderingFile: drExtra?.renderingFile?.trim() || undefined,
        renderingLink: drExtra?.renderingLink?.trim() || undefined,
        drawingDate: drExtra?.drawingDate?.trim() || undefined,
        pushedBy: session?.displayName ?? '营建空间设计部',
        pushedAt: now,
        sourceCaseId: updated.id
      }
    })

    pushLeadAssignNotification({
      recipientName: '客服部',
      kind: 'kefu_handoff',
      targetRole: 'kefu_team',
      targetPath: `/stores?editStore=${encodeURIComponent(syncedStore.id)}`,
      caseId: kefuCase.id,
      customerTitle: syncedStore.name,
      note: `营建空间设计部已推送图纸抄送${dateNote}，图纸已自动上传至门店信息（点击「确认已读」结束提醒）`,
      assignedBy: session?.displayName ?? '营建空间设计部',
      dept: 'kefu'
    })
    toast(`已将「${syncedStore.name}」图纸推送至客服部，并自动同步到门店编辑信息`, 'success')
  }

  useEffect(() => {
    if (isGlobal) return
    const el = flowCanvasRef.current
    if (!el) return
    el.scrollTop = 0
  }, [isGlobal, dept?.key, focusedStageKey, flowSteps.length, isGanttWorkbenchView, preparingStores.length])

  const firstAccessibleTask =
    dept ? pipelineTasks.find((t) => canAccessTask(t.id, dept.key)) ?? null : null
  const selectedTask =
    (selectedTaskId
      ? pipelineTasks.find(
          (t) => t.id === selectedTaskId && (!dept || canAccessTask(t.id, dept.key))
        )
      : null) ??
    firstAccessibleTask ??
    pipelineTasks[0] ??
    null

  /* 切换任务节点时默认合上表单，可随时点击左侧把手向左展开 */
  useEffect(() => {
    setFormExpanded(false)
  }, [selectedTask?.id])

  /* 检测中间表单是否产生溢出滚动，驱动右上角圆形进度环 */
  useEffect(() => {
    if (isGlobal) return
    const el = formScrollRef.current
    if (!el) return
    el.scrollTop = 0
    syncFormScroll()
    const ro = new ResizeObserver(() => syncFormScroll())
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [isGlobal, dept?.key, focusedStageKey, selectedTask?.id, formExpanded, activeCaseId])

  return (
    <div className={`page-dense home-page${!isGlobal ? ' is-dept-subpage' : ''}`}>
      {isGlobal ? (
        <>
          <div className="mb-4">
            <YunamanLineBanner />
          </div>
          <header className="home-top">
            <div>
              <h1 className="home-title">全国门店分布看板</h1>
            </div>
          </header>

          <section className="dept-sec">
            <div className="home-panel home-panel--kpi">
              <div className="home-cards home-cards-4">
                <article className="home-card home-kpi home-kpi-clean">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="home-kpi-label truncate">全国门店总数</div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-mint-soft)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                      {liveHomeStats.yearTrend.growthRate >= 0 ? '+' : ''}
                      {liveHomeStats.yearTrend.growthRate}%
                    </span>
                  </div>
                  <div className="home-kpi-num">
                    {fmtNum(liveHomeStats.activeTotal)}
                    <small>家</small>
                  </div>
                  <div className="home-kpi-subline">
                    营业中 {liveHomeStats.operatingCount} · 筹备 {liveHomeStats.preparingCount} · {liveHomeStats.provinceCount} 省市
                  </div>
                </article>

                <article className="home-card home-kpi home-kpi-clean">
                  <div className="home-kpi-label">门店合作结构</div>
                  <div className="home-kpi-num">
                    {liveHomeStats.singleStores}/{liveHomeStats.agencyStores}
                    <small>单店/代理</small>
                  </div>
                  <div className="home-kpi-subline">
                    单店 {liveHomeStats.singleShare}% · 区域代理 {liveHomeStats.agencyShare}%
                  </div>
                </article>

                <article className="home-card home-kpi home-kpi-clean">
                  <div className="home-kpi-label">筹备中门店</div>
                  <div className="home-kpi-num">
                    {fmtNum(liveHomeStats.preparingCount)}
                    <small>家</small>
                  </div>
                  <div className="home-kpi-subline">
                    占比 {liveHomeStats.prepShare}% · 筹建推进中
                  </div>
                </article>

                <article className="home-card home-kpi home-kpi-clean">
                  <div className="home-kpi-label">年度闭店率</div>
                  <div className="home-kpi-num">
                    {liveHomeStats.yearTrend.closeRate}
                    <small>%</small>
                  </div>
                  <div className="home-kpi-subline">
                    月度 {liveHomeStats.monthTrend.closeRate}% · 累计闭店 {liveHomeStats.closedCount} 家
                  </div>
                </article>
              </div>
            </div>
          </section>

          <section className="dept-sec">
            <div className="home-panel home-panel--split">
              <div className="home-region">
                <div className="home-map-wrap home-surface-card">
                  <Suspense
                    fallback={
                      <div className="panel map-card flex min-h-[340px] items-center justify-center">
                        <ParticleLoader size={52} label="正在加载全国门店地图…" />
                      </div>
                    }
                  >
                    <ProvinceMap />
                  </Suspense>
                </div>

                <div className="home-region-side home-surface-card">
                  <article className="home-card home-rank home-card--plain">
                    <div className="home-card-head">
                      <div>
                        <div className="home-card-title">门店最多省份 TOP 10</div>
                        <div className="home-card-sub">占在营与筹备总量 {liveHomeStats.topShare}%</div>
                      </div>
                    </div>
                    {liveHomeStats.topRows.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center text-[12px] text-[var(--ink-3)]">
                        <Ico name="store" size={20} className="mb-2 opacity-40" />
                        <span>暂无省份门店数据</span>
                      </div>
                    ) : (
                      <ul className="home-rank-list">
                        {liveHomeStats.topRows.map((p, i) => (
                          <li key={p.name}>
                            <span className="home-rank-idx">{i + 1}</span>
                            <div className="home-rank-main">
                              <div className="home-rank-line">
                                <b>{p.name}</b>
                                <span>{fmtNum(p.stores)} 家</span>
                              </div>
                              <div className="home-rank-bar">
                                <i style={{ width: `${p.pct}%` }}></i>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="home-rank-foot">
                      <span>口径：营业中 + 筹备中门店</span>
                    </div>
                  </article>

                  <article className="home-card home-rings home-card--plain">
                    <div className="home-ring">
                      <div className="home-ring-g">
                        <div
                          className="home-ring-dial"
                          style={
                            {
                              '--pct': `${liveHomeStats.singleShare}%`,
                              '--ring-color': 'var(--primary)'
                            } as CSSProperties
                          }
                        ></div>
                        <b>{liveHomeStats.singleShare}%</b>
                      </div>
                      <span>单店占比</span>
                    </div>
                    <div className="home-ring">
                      <div className="home-ring-g">
                        <div
                          className="home-ring-dial"
                          style={
                            {
                              '--pct': `${liveHomeStats.agencyShare}%`,
                              '--ring-color': 'color-mix(in srgb, var(--primary) 34%, var(--neutral-3))'
                            } as CSSProperties
                          }
                        ></div>
                        <b>{liveHomeStats.agencyShare}%</b>
                      </div>
                      <span>代理占比</span>
                    </div>
                  </article>
                </div>
              </div>
            </div>
          </section>

          {(() => {
            const activeTrend =
              trendGranularity === 'year'
                ? liveHomeStats.yearTrend
                : liveHomeStats.monthTrend
            return (
              <section className="dept-sec">
                <div className="home-panel home-panel--split">
                  <div className="home-region">
                    <div className="home-surface-card flex flex-col p-5">
                      <HomeTrendShaderChart
                        labels={activeTrend.labels}
                        opened={activeTrend.opened}
                        closed={activeTrend.closed}
                        cumulative={activeTrend.cumulative}
                        closeRates={activeTrend.closeRates}
                        growthRates={activeTrend.growthRates}
                        granularity={trendGranularity}
                        onGranularityChange={setTrendGranularity}
                      />
                    </div>

                    <ProvinceGrowthCard stores={allStores} />
                  </div>
                </div>
              </section>
            )
          })()}
        </>
      ) : (
        <div className="min-dept-page">
          {/* ChronoTask 风格：页面大标题 + 下方下划线 Tab 栏 */}
          <section className="min-flow-shell">
            <header className="min-dept-header">
              <DeptSnowDrift />
              <div className="min-dept-header-row">
                <h1 className="min-dept-title">{dept?.name}</h1>
              </div>

              <div className="min-dept-tabs-bar">
                <div className="min-dept-tabs" role="tablist" aria-label="部门功能切换">
                {(() => {
                  const selfCheckTab =
                    dept?.key === 'quyu' ? (
                      <>
                        <button
                          key="quyu-self-check"
                          type="button"
                          role="tab"
                          aria-selected={isQuyuSelfCheckBoard}
                          className={`min-dept-tab${isQuyuSelfCheckBoard ? ' is-active' : ''}`}
                          onClick={() => {
                            setActiveCaseId(null)
                            setQuyuPatrolBoardActive(false)
                            setQuyuSelfCheckActive(true)
                            setSearchParams({ stage: 'self_check' }, { replace: true })
                          }}
                        >
                          <span className="min-dept-tab-label">门店自检</span>
                          {isQuyuSelfCheckBoard ? (
                            <motion.span
                              layoutId="dept-header-tab-line-quyu"
                              className="min-dept-tab-line"
                              transition={SPRING_PILL}
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                        <button
                          key="quyu-patrol-reports"
                          type="button"
                          role="tab"
                          aria-selected={isQuyuPatrolBoard}
                          className={`min-dept-tab${isQuyuPatrolBoard ? ' is-active' : ''}`}
                          onClick={() => {
                            setActiveCaseId(null)
                            setQuyuSelfCheckActive(false)
                            setQuyuPatrolBoardActive(true)
                            setSearchParams({ stage: 'patrol_reports' }, { replace: true })
                          }}
                        >
                          <span className="min-dept-tab-label">巡店报告</span>
                          {isQuyuPatrolBoard ? (
                            <motion.span
                              layoutId="dept-header-tab-line-quyu"
                              className="min-dept-tab-line"
                              transition={SPRING_PILL}
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      </>
                    ) : null

                  const stageTabs = deptStages.map((st) => {
                    const count = dept ? tasksOf(dept.key, st.key).length : 0
                    const active = !isQuyuSelfCheckBoard && !isQuyuPatrolBoard && focusedStageKey === st.key
                    const customDisplay = customStageDisplayOf(dept?.key, st.key)
                    const labelText = customDisplay ? customDisplay.name : st.no
                    const titleText = customDisplay ? customDisplay.name : `${st.no} ${st.name}`
                    return (
                      <button
                        key={st.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`min-dept-tab${active ? ' is-active' : ''}`}
                        title={`${titleText} · ${count} 项任务`}
                        onClick={() => {
                          setQuyuSelfCheckActive(false)
                          setQuyuPatrolBoardActive(false)
                          setActiveCaseId(null)
                          setFocusedStageKey(st.key)
                          setSearchParams(
                            { stage: routeStageKeyOf(dept?.key, st.key, deptStages) },
                            { replace: true }
                          )
                        }}
                      >
                        <span className="min-dept-tab-label">{labelText}</span>
                        {active ? (
                          <motion.span
                            layoutId={`dept-header-tab-line-${dept?.key ?? 'global'}`}
                            className="min-dept-tab-line"
                            transition={SPRING_PILL}
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    )
                  })

                  if (!selfCheckTab) return stageTabs
                  const otherIdx = deptStages.findIndex((st) => st.key === 's10')
                  if (otherIdx === -1) return [...stageTabs, selfCheckTab]
                  return [
                    ...stageTabs.slice(0, otherIdx),
                    selfCheckTab,
                    ...stageTabs.slice(otherIdx)
                  ]
                })()}
                </div>

                {dept?.key === 'quyu' &&
                quyuAccess &&
                (isQuyuSupervisorView || isQuyuSelfCheckBoard) ? (
                  <QuyuRoleBar
                    mode={isQuyuSelfCheckBoard ? 'self_check' : 'schedule'}
                    access={quyuAccess}
                    perspective={quyuPerspective}
                    onPerspectiveChange={(next) => {
                      setQuyuPerspective(next)
                      setSelectedPeixunStoreId(null)
                      if (next === 'manager' && !quyuManagerName && quyuAccess.managerOptions[0]) {
                        setQuyuManagerName(quyuAccess.managerOptions[0])
                      }
                      if (next === 'supervisor' && !quyuSupervisorLaneId && quyuSupervisors[0]) {
                        setQuyuSupervisorLaneId(quyuSupervisors[0].id)
                      }
                    }}
                    selectedManagerName={quyuManagerName}
                    onSelectManagerName={(name) => {
                      setQuyuManagerName(name)
                      setSelectedPeixunStoreId(null)
                    }}
                    selectedSupervisorLaneId={quyuSupervisorLaneId}
                    onSelectSupervisorLaneId={(laneId) => {
                      setQuyuSupervisorLaneId(laneId)
                      setSelectedPeixunStoreId(null)
                    }}
                    managerFilterLaneId={quyuManagerFilterLaneId}
                    onManagerFilterLaneIdChange={setQuyuManagerFilterLaneId}
                    allLanesForPicker={quyuSupervisors}
                    scheduledStoreCount={quyuScheduledStoreCount}
                  />
                ) : null}
              </div>
            </header>

            {/* 下方大卡片主体：区域运营部「门店自检」全宽展示；加盟商赋能培训规划 / 区域培训交付为「左筹备门店 + 中右甘特图」；其余阶段保持标准工作台 */}
            {isQuyuSelfCheckBoard ? (
              <div className="min-w-0 overflow-x-hidden px-3 pt-3 pb-24 sm:p-5">
                <ComplianceSelfCheckBoard
                  scopeOverride={quyuSelfCheckScopeOverride}
                  focusStoreTarget={focusedPatrolStore}
                  rightPanel={
                    <SelfCheckSubmissionMatrix scopeOverride={quyuSelfCheckScopeOverride} />
                  }
                />
              </div>
            ) : isQuyuPatrolBoard ? (
              <div className="min-w-0 overflow-x-hidden px-3 pt-3 pb-24 sm:p-5">
                <CompliancePatrolBoard
                  scopeOverride={quyuSelfCheckScopeOverride}
                  focusStoreTarget={focusedPatrolStore}
                />
                <ComplianceOverdueSpecialSection
                  className="mt-4 overflow-hidden rounded-2xl bg-[var(--neutral-2)] shadow-[var(--shadow-sm)]"
                  scopeOverride={quyuSelfCheckScopeOverride}
                  focusStoreTarget={focusedPatrolStore}
                  hideWhenEmpty
                />
              </div>
            ) : (
            <div
              key={focusedStageKey ?? 'all'}
              className={`min-flow-body has-store-side${isGanttWorkbenchView ? ' is-peixun-gantt' : ''}`}
            >
              {isGanttWorkbenchView ? (
                <>
                  <div className="min-flow-canvas-wrap">
                    <div
                      ref={flowCanvasRef}
                      className="min-flow-canvas"
                    >
                      <PeixunStoreSidebar
                        preparingStores={ganttPreparingStores}
                        selectedStoreId={selectedPeixunStoreId}
                        onSelectStore={setSelectedPeixunStoreId}
                        items={ganttVisibleItems}
                        trainingStores={
                          isQuyuSupervisorView && quyuAccess
                            ? quyuAccess.supervisorLanes
                            : ganttVisibleLanes
                        }
                        scheduleStore={activeGanttStore}
                        labels={activeGanttLabels}
                        readOnly={isQuyuSupervisorView && Boolean(quyuAccess?.readOnly)}
                        restrictLanesByStoreManager={isQuyuSupervisorView}
                        openingScheduleMode={isQuyuSupervisorView}
                        openingDays={quyuOpeningDays}
                        learningDays={storeLearningDays}
                        operatingStores={isQuyuSupervisorView ? operatingStores : []}
                        allScheduleItems={isQuyuSupervisorView ? quyuSupervisorItems : undefined}
                        allLanes={isQuyuSupervisorView ? quyuSupervisors : undefined}
                        selfLaneId={
                          isQuyuSupervisorView
                            ? quyuSupervisors.find(
                                (l) =>
                                  (session?.username && l.supervisorUsername === session.username) ||
                                  (session?.displayName &&
                                    l.name.trim() === session.displayName.trim())
                              )?.id
                            : undefined
                        }
                        effectiveRole={isQuyuSupervisorView ? quyuAccess?.effectiveRole : undefined}
                        emptyTitle={
                          isQuyuSupervisorView && quyuAccess?.effectiveRole === 'supervisor'
                            ? '暂无分配给本人的门店'
                            : isQuyuSupervisorView && quyuAccess?.effectiveRole === 'regional_manager'
                              ? '名下暂无「筹备中」门店'
                              : '暂无「筹备中」门店'
                        }
                        emptyHint={
                          isQuyuSupervisorView && quyuAccess?.effectiveRole === 'supervisor'
                            ? '等待区域管理为您安排筹备门店与排期'
                            : isQuyuSupervisorView && quyuAccess?.effectiveRole === 'regional_manager'
                              ? '可在「全门店管理」为门店绑定当前区域管理'
                              : '可在「全门店管理」新增或调整门店状态'
                        }
                        onFocusDate={(date) =>
                          setPeixunFocusReq((prev) => ({
                            date,
                            seq: (prev?.seq ?? 0) + 1
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="peixun-gantt-stage-wrap">
                    <PeixunGanttBoard
                      preparingStores={
                        isQuyuSupervisorView
                          ? [...ganttPreparingStores, ...operatingStores]
                          : ganttPreparingStores
                      }
                      selectedStoreId={selectedPeixunStoreId}
                      items={ganttVisibleItems}
                      trainingStores={ganttVisibleLanes}
                      scheduleStore={activeGanttStore}
                      labels={activeGanttLabels}
                      readOnly={isQuyuSupervisorView && Boolean(quyuAccess?.readOnly)}
                      canManageLanes={
                        isQuyuSupervisorView && quyuAccess ? quyuAccess.canManageLanes : true
                      }
                      showLaneManager={
                        isQuyuSupervisorView && Boolean(quyuAccess?.showLaneManager)
                      }
                      lockedManagerName={isQuyuSupervisorView ? quyuAccess?.lockedManagerName : undefined}
                      managerOptions={isQuyuSupervisorView ? quyuAccess?.managerOptions ?? [] : []}
                      learningDays={storeLearningDays}
                      focusDateRequest={peixunFocusReq}
                    />
                  </div>

                  {isQuyuSupervisorView && quyuAccess ? (
                    <QuyuIdleStaffSection
                      access={quyuAccess}
                      quyuItems={quyuSupervisorItems}
                      quyuLanes={quyuSupervisors}
                      onFocusDate={(dateIso) =>
                        setPeixunFocusReq((prev) => ({
                          date: dateIso,
                          seq: (prev?.seq ?? 0) + 1
                        }))
                      }
                    />
                  ) : (
                    <PeixunAssessmentListSection
                      items={ganttVisibleItems}
                      trainingStores={ganttVisibleLanes}
                      scheduleStore={activeGanttStore}
                      labels={activeGanttLabels}
                    />
                  )}
                </>
              ) : (
                <>
              {/* 中栏：竖线分隔 + 当前节点表单（支持向左折叠展开覆盖部分时间线） */}
              <aside className={`dept-stage-side${formExpanded ? ' is-expanded' : ''}`}>
                <button
                  type="button"
                  className="dept-stage-expand-btn"
                  aria-expanded={formExpanded}
                  title={formExpanded ? '向右收起表单' : '向左展开表单'}
                  onClick={() => setFormExpanded((v) => !v)}
                >
                  <Ico name={formExpanded ? 'chevron-right' : 'chevron-left'} size={14} />
                </button>
                <section ref={formScrollRef} className="dept-stage-fill" onScroll={syncFormScroll}>
                  {dept?.key === 'yunnan-online' &&
                  selectedTask?.id === 'yunnan-online:s5:D7-N3' ? (
                    <YunnanOnlineFilingPanel
                      headerRight={
                        formHasOverflow ? (
                          <figure className="min-scroll-ring" aria-hidden="true">
                            <svg width="24" height="24" viewBox="0 0 100 100" className="min-scroll-ring-svg">
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-bg"
                              />
                              <motion.circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-indicator"
                                style={{ pathLength: formScrollYProgress }}
                              />
                            </svg>
                          </figure>
                        ) : null
                      }
                    />
                  ) : dept?.key === 'kefu' && focusedStageKey === 's5' ? (
                    <KefuStoreTaskBoard
                      activeStageName={kefuShowAllStages ? undefined : selectedTask?.name}
                      headerRight={
                        formHasOverflow ? (
                          <figure className="min-scroll-ring" aria-hidden="true">
                            <svg width="24" height="24" viewBox="0 0 100 100" className="min-scroll-ring-svg">
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-bg"
                              />
                              <motion.circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-indicator"
                                style={{ pathLength: formScrollYProgress }}
                              />
                            </svg>
                          </figure>
                        ) : null
                      }
                    />
                  ) : isComplianceS8Board ? (
                    <CompliancePatrolBoard
                      activeCategory={compliancePatrolCategory ?? undefined}
                      focusStoreTarget={focusedPatrolStore}
                      headerRight={
                        formHasOverflow ? (
                          <figure className="min-scroll-ring" aria-hidden="true">
                            <svg width="24" height="24" viewBox="0 0 100 100" className="min-scroll-ring-svg">
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-bg"
                              />
                              <motion.circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-indicator"
                                style={{ pathLength: formScrollYProgress }}
                              />
                            </svg>
                          </figure>
                        ) : null
                      }
                    />
                  ) : selectedTask && dept && selectedTask.id !== 'yunnan-online:s5:D7-N3' ? (
                    <DeptPipelineForm
                      tasks={pipelineTasks}
                      allDeptTasks={deptTasks}
                      activeTask={selectedTask}
                      activeCase={activeCase}
                      headerRight={
                        formHasOverflow ? (
                          <figure className="min-scroll-ring" aria-hidden="true">
                            <svg width="24" height="24" viewBox="0 0 100 100" className="min-scroll-ring-svg">
                              <circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-bg"
                              />
                              <motion.circle
                                cx="50"
                                cy="50"
                                r="34"
                                pathLength={1}
                                className="min-scroll-ring-indicator"
                                style={{ pathLength: formScrollYProgress }}
                              />
                            </svg>
                          </figure>
                        ) : null
                      }
                      onSelectTask={(id) => {
                        const target = deptTasks.find((t) => t.id === id)
                        if (target && !canAccessTask(target.id, target.dept)) return
                        if (target?.dept === 'zhaoshang' && target.code === 'L1') {
                          setActiveCaseId(null)
                        }
                        setSelectedTaskId(id)
                        if (target && target.stage !== focusedStageKey) {
                          setFocusedStageKey(target.stage)
                          setSearchParams(
                            { stage: routeStageKeyOf(dept.key, target.stage, deptStages) },
                            { replace: true }
                          )
                        }
                      }}
                      onClearActiveCase={() => setActiveCaseId(null)}
                      onSaveStep={handleSaveStep}
                    />
                  ) : (
                    <div className="task-locked-panel is-compact">
                      <div className="task-locked-emblem" aria-hidden="true">
                        <Ico name="inbox" size={20} />
                      </div>
                      <h3 className="task-locked-title">当前阶段暂无本部门任务</h3>
                      <p className="task-locked-desc">
                        {dept?.name ?? '本部门'}在所选阶段未配置标准任务节点，请点击上方其他阶段查看与填报。
                      </p>
                    </div>
                  )}
                </section>
              </aside>

              {/* 右栏：合规巡店阶段展示「超期未整改门店」（仅全部/线下视图），美团建档独立闭环不展示通用记录，其余部门展示已记录客户信息 */}
              {isComplianceS8Board ? (
                compliancePatrolCategory !== 'online' &&
                compliancePatrolCategory !== 'opening' ? (
                  <ComplianceOverdueSpecialSection
                    activeCategory={compliancePatrolCategory}
                    focusStoreTarget={focusedPatrolStore}
                  />
                ) : null
              ) : dept?.key === 'yunnan-online' &&
                selectedTask?.id === 'yunnan-online:s5:D7-N3' ? (
                <YunnanOnlineCompletedFilings />
              ) : selectedTask && dept ? (
                <DeptPipelineRecords
                  tasks={pipelineTasks}
                  allDeptTasks={deptTasks}
                  activeTask={selectedTask}
                  cases={visibleCases}
                  activeCaseId={activeCaseId}
                  highlightedCaseId={highlightedCaseId}
                  onReturnCurrentStage={handleReturnCurrentStage}
                  onAdvanceCase={handleAdvanceCase}
                  onDeleteCase={handleDeleteCase}
                  onSubmitForReview={handleSubmitForReview}
                  onHandoverToKefu={handleHandoverToKefu}
                  onRejectHandover={handleRejectHandover}
                  onPushDrawingToKefu={handlePushDrawingToKefu}
                />
              ) : null}

              <div className="min-flow-canvas-wrap">
                {dept?.key === 'kefu' && focusedStageKey === 's5' ? (
                  <div className="mb-1 flex w-full shrink-0 justify-start">
                    <button
                      type="button"
                      onClick={() => setKefuShowAllStages(true)}
                      aria-pressed={kefuShowAllStages}
                      className={`inline-flex cursor-pointer items-center gap-1.5 text-[12px] transition-colors ${
                        kefuShowAllStages
                          ? 'font-semibold text-[var(--primary)]'
                          : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>全部阶段</span>
                      <span className="font-mono text-[11.5px] tabular-nums opacity-75">
                        {kefuTotalCount}
                      </span>
                    </button>
                  </div>
                ) : isComplianceS8Board ? (
                  <div className="mb-1 flex w-full shrink-0 justify-start">
                    <button
                      type="button"
                      onClick={() => setCompliancePatrolCategory(null)}
                      aria-pressed={compliancePatrolCategory === null}
                      className={`inline-flex cursor-pointer items-center gap-1.5 text-[12px] transition-colors ${
                        compliancePatrolCategory === null
                          ? 'font-semibold text-[var(--primary)]'
                          : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>全部阶段</span>
                      <span className="font-mono text-[11.5px] tabular-nums opacity-75">
                        {compliancePatrolCounts.total}
                      </span>
                    </button>
                  </div>
                ) : null}
                <div
                  ref={flowCanvasRef}
                  className="min-flow-canvas"
                >
                  <div className="min-flow-track">
                  {isComplianceS8Board ? (
                    <>
                      <FlowTrackBeamOverlay
                        depsKey={`compliance-s8-${PATROL_CATEGORIES.length}-${compliancePatrolCategory}`}
                      />
                      {PATROL_CATEGORIES.map((cat, idx) => {
                        const isSelected = compliancePatrolCategory === cat.key
                        const count = compliancePatrolCounts[cat.key]
                        const showNextConnector = idx < PATROL_CATEGORIES.length - 1
                        return (
                          <div key={cat.key} className="min-stage-group">
                            <div className="min-single-pod-wrap">
                              <div
                                className={`min-pod min-stage-pod min-single-pod is-tone-${cat.tone}${isSelected ? ' is-selected' : ''}`}
                                onClick={() => setCompliancePatrolCategory(cat.key)}
                              >
                                {count > 0 ? (
                                  <div className="min-single-head">
                                    <div className="min-node-icons">
                                      <span className="min-card-count-pill">{count} 份报告</span>
                                    </div>
                                  </div>
                                ) : null}
                                <div className="min-single-title">{cat.stageName}</div>
                              </div>
                            </div>
                            {showNextConnector ? (
                              <div className="min-flow-connector is-down" aria-hidden="true" />
                            ) : null}
                          </div>
                        )
                      })}
                    </>
                  ) : (
                  <>
                  {flowSteps.length > 0 ? (
                    <FlowTrackBeamOverlay
                      depsKey={`${dept?.key ?? ''}-${focusedStageKey ?? 'all'}-${flowSteps.length}`}
                    />
                  ) : null}
                  {flowSteps.length === 0 ? (
                    <div className="min-stage-empty">当前筛选无匹配任务</div>
                  ) : (
                    flowSteps.map(({ task, children }, stepIdx) => {
                      const status = taskStatusOf(task.id)
                      const isLocked = dept ? !canAccessTask(task.id, dept.key) : false
                      const isKefuStageCard = dept?.key === 'kefu' && task.stage === 's5'
                      const isSelected =
                        !(isKefuStageCard && kefuShowAllStages) && selectedTask?.id === task.id
                      const isDone = !isLocked && status === 'done'
                      const hasBranch = children.length > 0
                      const showNextConnector = stepIdx < flowSteps.length - 1
                      const cardCaseCount = isLocked
                        ? 0
                        : isKefuStageCard
                          ? (kefuStageCounts[task.name] ?? 0)
                          : visibleCases.filter((c) => c.currentTaskId === task.id).length
                      const cardTone = (
                        ['sky', 'violet', 'emerald', 'amber', 'coral', 'teal', 'indigo', 'pink'] as const
                      )[stepIdx % 8]

                      return (
                        <div key={task.id} className="min-stage-group">
                          {/* 当前顶层任务独立卡片（无权限时自动置灰锁定） */}
                          <div className="min-single-pod-wrap">
                            <div
                              className={`min-pod min-stage-pod min-single-pod is-tone-${cardTone}${isSelected ? ' is-selected' : ''}${isLocked ? ' is-locked' : ''}`}
                              aria-disabled={isLocked}
                              title={
                                isLocked
                                  ? isAdminOnlyTask(task.id)
                                    ? '仅管理员可操作'
                                    : '无该任务节点权限'
                                  : undefined
                              }
                              onClick={() => {
                                if (isLocked) return
                                if (isKefuStageCard) setKefuShowAllStages(false)
                                selectTaskRecord(task)
                              }}
                            >
                              {isLocked || cardCaseCount > 0 || isDone ? (
                                <div className="min-single-head">
                                  <div className="min-node-icons">
                                    {isLocked ? (
                                      <span
                                        className="min-locked-pill"
                                        title={
                                          isAdminOnlyTask(task.id)
                                            ? '仅管理员可操作'
                                            : '无该任务节点权限'
                                        }
                                      >
                                        <Ico name="lock" size={11} />
                                        <span>{isAdminOnlyTask(task.id) ? '仅管理员' : '无权限'}</span>
                                      </span>
                                    ) : (
                                      <>
                                        {cardCaseCount > 0 ? (
                                          <span className="min-card-count-pill">
                                            {cardCaseCount} {isKefuStageCard ? '家门店' : '位客户'}
                                          </span>
                                        ) : null}
                                        {isDone ? (
                                          <span className="min-node-check" title="已完成">
                                            <Ico name="check" size={12} />
                                          </span>
                                        ) : null}
                                      </>
                                    )}
                                  </div>
                                </div>
                              ) : null}

                              <div className="min-single-title">{task.name}</div>
                            </div>
                          </div>

                          {/* 子任务：纵向下缩进到父卡片右侧，用折线表达从属关系 */}
                          {hasBranch ? (
                            <div className="min-branch-wrap">
                              <svg
                                className="min-branch-elbow"
                                viewBox="0 0 27 58"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M1 0 V50 Q1 56 7 56 H27"
                                  stroke="var(--min-ink-3)"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  opacity="0.32"
                                />
                                <path
                                  className="min-branch-flow-beam"
                                  d="M1 0 V50 Q1 56 7 56 H27"
                                  stroke="var(--min-blue)"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  pathLength={100}
                                />
                              </svg>
                              <div className="min-pod min-stage-pod min-child-pod">
                                {/* 子任务保持 2×2 紧凑排布 */}
                                <div className="min-child-grid">
                                    {children.map((child, childIdx) => {
                                      const cStatus = taskStatusOf(child.id)
                                      const cLocked = dept ? !canAccessTask(child.id, dept.key) : false
                                      const cSelected = selectedTask?.id === child.id
                                      const cDone = !cLocked && cStatus === 'done'
                                      const cCount = cLocked
                                        ? 0
                                        : visibleCases.filter((c) => c.currentTaskId === child.id)
                                            .length
                                      const cTone = (['mint', 'amber', 'sky', 'coral'] as const)[
                                        childIdx % 4
                                      ]
                                      const hasPartner = !!child.partner && child.partner !== '—'
                                      return (
                                        <button
                                          key={child.id}
                                          type="button"
                                          disabled={cLocked}
                                          className={`min-task-cell is-ctone-${cTone}${cSelected ? ' is-selected' : ''}${cLocked ? ' is-locked' : ''}`}
                                          onClick={() => selectTaskRecord(child)}
                                        >
                                          <span className="min-task-cell-top">
                                            <span className={`min-task-code is-${cStatus}`}>
                                              {child.code}
                                            </span>
                                            <span className="min-task-cell-actions">
                                              {cLocked ? (
                                                <span className="min-locked-pill is-xs" title="无权限">
                                                  <Ico name="lock" size={10} />
                                                </span>
                                              ) : (
                                                <>
                                                  {cCount > 0 ? (
                                                    <span className="min-card-count-pill is-xs">
                                                      {cCount}
                                                    </span>
                                                  ) : null}
                                                  {cDone ? (
                                                    <span className="min-node-check" title="已完成">
                                                      <Ico name="check" size={11} />
                                                    </span>
                                                  ) : null}
                                                </>
                                              )}
                                            </span>
                                          </span>
                                          <span className="min-task-cell-name">{child.name}</span>
                                          {hasPartner ? (
                                            <span className="min-task-cell-partner" title={child.partner}>
                                              {child.partner}
                                            </span>
                                          ) : null}
                                        </button>
                                      )
                                    })}
                                  </div>
                              </div>
                            </div>
                          ) : null}

                          {/* 通往下一卡片的纵向连线占位（由下一张卡片的一体化流光 SVG 绘制灰线与连续光束） */}
                          {showNextConnector ? (
                            <div className="min-flow-connector is-down" aria-hidden="true" />
                          ) : null}
                        </div>
                      )
                    })
                  )}
                  </>
                  )}
                  </div>
                </div>
              </div>

              {dept ? (
                <Suspense
                  fallback={
                    <div className="min-pod flex min-h-[220px] items-center justify-center">
                      <ParticleLoader size={48} label="正在加载看板…" />
                    </div>
                  }
                >
                  {dept.key === 'compliance' ? (
                    <div className="dept-cal-panel">
                      {isComplianceOpeningView ? (
                        <ComplianceOpeningRevenueBoard />
                      ) : isComplianceOnlineView ? (
                        <ComplianceOnlinePendingBoard />
                      ) : (
                        <ComplianceDailyScoreBoard
                          onSelectStore={(storeName, reportId) =>
                            setFocusedPatrolStore({ storeName, reportId, nonce: Date.now() })
                          }
                        />
                      )}
                    </div>
                  ) : (
                    <DeptCustomerCalendar
                      deptKey={dept.key}
                      cases={visibleCases}
                      allDeptTasks={deptTasks}
                      scopeLabel={
                        dept.key === 'yingjian'
                          ? `${dept.name} · 出图记录`
                          : isAnyAdmin(session)
                            ? `${dept.name} · 全部人员`
                            : `${session?.displayName ?? '当前员工'} · 我的客户`
                      }
                    />
                  )}
                </Suspense>
              ) : null}
                </>
              )}
            </div>
            )}
          </section>

        </div>
      )}

      <LocationReviewModal
        item={
          activeLocationModalId
            ? locationReviews.find((l) => l.id === activeLocationModalId) ?? null
            : null
        }
        onClose={() => setActiveLocationModalId(null)}
      />
    </div>
  )
}

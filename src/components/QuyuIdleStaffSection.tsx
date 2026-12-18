import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import {
  computeLearningCoverage,
  type LearningCoverageInfo
} from '@/components/QuyuTeachingTaskPanel'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { SelectField } from '@/components/ui/SelectField'
import {
  addDaysISO,
  diffDaysISO,
  formatDateISO,
  peixunScheduleStore,
  quyuSupervisorStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  CARD_ITEM_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_TACTILE
} from '@/lib/motion'
import type { QuyuAccessContext } from '@/lib/quyu-access'
import { toast } from '@/lib/toast'
import {
  getSession,
  listDepartmentStaffAccounts,
  listQuyuAccounts,
  subscribeAccountsChanged,
  type AccountSummary
} from '@/utils/auth'

type IdleDeptFilter = 'all' | 'quyu' | 'peixun'
type IdleRangeMode = 'month' | 'week' | 'day'

interface DateSpan {
  start: string
  end: string
}

interface IdlePersonCard {
  key: string
  name: string
  dept: 'quyu' | 'peixun'
  deptLabel: string
  groupLabel?: string
  laneId?: string
  /** 当前所选 月/周/日 范围内的空闲日期列表（YYYY-MM-DD） */
  freeDates: string[]
  /** 空闲日期快速查询集合 */
  freeDateSet: Set<string>
  /** 合并后的连续空闲日期段 */
  freeRanges: DateSpan[]
  /** 卡片内展示的紧凑空闲日期文案 */
  freeDateLabel: string
  /** 完整空闲日期列表（用于悬停提示） */
  freeDateFullLabel: string
  /** 优先使用的首个空闲日期（优先 >= 今日） */
  firstFreeDate: string
}

const WEEKDAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'] as const

function getWeekdayShort(iso: string): string {
  const dt = parseIsoDateLocal(iso)
  return WEEKDAY_SHORT[(dt.getDay() + 6) % 7]
}

function getDayNumber(iso: string): number {
  return Number.parseInt(iso.slice(8, 10), 10)
}

interface LearningStoreOption {
  peixunItemId: string
  storeId: string
  storeName: string
  baseName: string
  startDate: string
  endDate: string
  coverage: LearningCoverageInfo
}

interface TeachModalState {
  person: IdlePersonCard
  targetDate: string
  peixunItemId: string
  days: number
  note: string
}

export interface QuyuIdleStaffSectionProps {
  access: QuyuAccessContext
  quyuItems: PeixunGanttItem[]
  quyuLanes: PeixunTrainingStore[]
  onFocusDate?: (dateIso: string) => void
}

function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

function getPeriodRange(anchorIso: string, mode: IdleRangeMode): DateSpan {
  if (mode === 'day') {
    return { start: anchorIso, end: anchorIso }
  }
  const dt = parseIsoDateLocal(anchorIso)
  if (mode === 'week') {
    /* 周一至周日 */
    const offset = (dt.getDay() + 6) % 7
    const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - offset)
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
    return { start: formatDateISO(monday), end: formatDateISO(sunday) }
  }
  const firstDay = new Date(dt.getFullYear(), dt.getMonth(), 1)
  const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0)
  return { start: formatDateISO(firstDay), end: formatDateISO(lastDay) }
}

function shiftAnchorByMode(anchorIso: string, mode: IdleRangeMode, delta: number): string {
  if (mode === 'day') return addDaysISO(anchorIso, delta)
  if (mode === 'week') return addDaysISO(anchorIso, delta * 7)
  const dt = parseIsoDateLocal(anchorIso)
  const next = new Date(dt.getFullYear(), dt.getMonth() + delta, 1)
  return formatDateISO(next)
}

function enumerateDates(startIso: string, endIso: string): string[] {
  const days: string[] = []
  const total = Math.max(0, diffDaysISO(startIso, endIso))
  for (let i = 0; i <= total; i += 1) {
    days.push(addDaysISO(startIso, i))
  }
  return days
}

function compressDateSpans(sortedDates: string[]): DateSpan[] {
  if (sortedDates.length === 0) return []
  const spans: DateSpan[] = []
  let curStart = sortedDates[0]
  let curEnd = sortedDates[0]
  for (let i = 1; i < sortedDates.length; i += 1) {
    const next = sortedDates[i]
    if (addDaysISO(curEnd, 1) === next) {
      curEnd = next
    } else {
      spans.push({ start: curStart, end: curEnd })
      curStart = next
      curEnd = next
    }
  }
  spans.push({ start: curStart, end: curEnd })
  return spans
}

function formatShortMMDD(iso: string): string {
  return iso.slice(5).replace('-', '/')
}

function formatSpanText(span: DateSpan): string {
  return span.start === span.end
    ? formatShortMMDD(span.start)
    : `${formatShortMMDD(span.start)}–${formatShortMMDD(span.end)}`
}

function buildFreeDateLabels(
  freeRanges: DateSpan[],
  freeCount: number,
  mode: IdleRangeMode
): { compact: string; full: string } {
  const parts = freeRanges.map(formatSpanText)
  const full = parts.join('、')
  if (mode === 'day') {
    return { compact: full, full }
  }
  if (parts.length <= 2) {
    return { compact: full, full }
  }
  return {
    compact: `${parts.slice(0, 2).join('、')} 等${freeCount}天`,
    full
  }
}

function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return Boolean(aStart && aEnd && bStart && bEnd && aStart <= bEnd && bStart <= aEnd)
}

function isDateWithinRange(dateIso: string, startIso: string, endIso: string): boolean {
  return Boolean(startIso && endIso && startIso <= dateIso && dateIso <= endIso)
}

export function QuyuIdleStaffSection({
  access,
  quyuItems,
  quyuLanes,
  onFocusDate
}: QuyuIdleStaffSectionProps) {
  const todayIso = useMemo(() => formatDateISO(new Date()), [])

  const [rangeMode, setRangeMode] = useState<IdleRangeMode>('day')
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [deptFilter, setDeptFilter] = useState<IdleDeptFilter>('all')
  const [accountTick, setAccountTick] = useState(0)
  const [teachModal, setTeachModal] = useState<TeachModalState | null>(null)
  const [dropLearningId, setDropLearningId] = useState<string | null>(null)
  const [learningDrawerOpen, setLearningDrawerOpen] = useState(false)

  const periodRange = useMemo(
    () => getPeriodRange(selectedDate, rangeMode),
    [rangeMode, selectedDate]
  )
  const periodDates = useMemo(
    () => enumerateDates(periodRange.start, periodRange.end),
    [periodRange.end, periodRange.start]
  )

  const periodLabel = useMemo(() => {
    if (rangeMode === 'day') return selectedDate
    if (rangeMode === 'week') {
      return `${formatShortMMDD(periodRange.start)} – ${formatShortMMDD(periodRange.end)}`
    }
    const [y, m] = periodRange.start.split('-')
    return `${y}年${Number.parseInt(m, 10)}月`
  }, [periodRange.end, periodRange.start, rangeMode, selectedDate])

  const peixunItems = peixunScheduleStore.useItems()
  const peixunLanes = peixunScheduleStore.useLanes()

  useEffect(() => {
    return subscribeAccountsChanged(() => setAccountTick((t) => t + 1))
  }, [])

  const isSupervisorOnly = access.effectiveRole === 'supervisor'
  const canAssignTeaching = !access.readOnly && !isSupervisorOnly
  const session = getSession()

  // 所选时间范围内正在培训部学习的门店列表（按天核算缺口，有任意一天未派人即排在前面）
  const learningTodayList = useMemo<LearningStoreOption[]>(() => {
    const laneNameMap = new Map(peixunLanes.map((l) => [l.id, l.name]))
    return peixunItems
      .filter((it) =>
        rangesOverlap(it.startDate, it.endDate, periodRange.start, periodRange.end)
      )
      .map((it) => ({
        peixunItemId: it.id,
        storeId: it.storeId,
        storeName: it.storeName || it.title,
        baseName: laneNameMap.get(it.trainingStoreId) ?? '培训基地',
        startDate: it.startDate,
        endDate: it.endDate,
        coverage: computeLearningCoverage(it, quyuItems, todayIso)
      }))
      .sort((a, b) => {
        if (a.coverage.needsTeacher !== b.coverage.needsTeacher) {
          return a.coverage.needsTeacher ? -1 : 1
        }
        return a.startDate.localeCompare(b.startDate)
      })
  }, [peixunItems, peixunLanes, periodRange.end, periodRange.start, quyuItems, todayIso])

  const unassignedLearningCount = useMemo(
    () => learningTodayList.filter((st) => st.coverage.needsTeacher).length,
    [learningTodayList]
  )

  const { quyuIdle, peixunIdle } = useMemo(() => {
    void accountTick
    const allQuyuAccounts = listQuyuAccounts()
    const accountByUsername = new Map(allQuyuAccounts.map((a) => [a.username, a]))

    // 1. 运营中心（quyu）一线督导（严格排除 admin / dept_admin / region_admin）
    const quyuStaff = listDepartmentStaffAccounts('quyu')
    const laneByUsername = new Map<string, PeixunTrainingStore>()
    const laneByName = new Map<string, PeixunTrainingStore>()
    for (const lane of quyuLanes) {
      if (lane.supervisorUsername) laneByUsername.set(lane.supervisorUsername, lane)
      const n = lane.name.trim()
      if (n && !laneByName.has(n)) laneByName.set(n, lane)
    }

    const relevantQuyuItems = quyuItems.filter((item) =>
      rangesOverlap(item.startDate, item.endDate, periodRange.start, periodRange.end)
    )

    // 区域督导权限：仅可见自己（若在切换预览下级视角，则按预览目标泳道匹配）
    const visibleQuyuStaff: AccountSummary[] = isSupervisorOnly
      ? quyuStaff.filter((acc) => {
          if (access.isPreviewingSubordinate) {
            const targetLane = access.visibleLanes[0]
            if (!targetLane) return false
            return (
              (targetLane.supervisorUsername &&
                targetLane.supervisorUsername === acc.username) ||
              targetLane.name.trim() === acc.displayName.trim()
            )
          }
          return Boolean(
            session &&
              (acc.username === session.username ||
                acc.displayName.trim() === session.displayName.trim())
          )
        })
      : quyuStaff

    const quyuFree: IdlePersonCard[] = []
    for (const acc of visibleQuyuStaff) {
      const name = acc.displayName.trim()
      const matchedLane =
        laneByUsername.get(acc.username) ?? laneByName.get(name)

      const personItems = relevantQuyuItems.filter(
        (item) =>
          (matchedLane && item.trainingStoreId === matchedLane.id) ||
          Boolean(item.assignees?.some((a) => a.trim() === name))
      )

      const freeDates = periodDates.filter(
        (d) => !personItems.some((it) => isDateWithinRange(d, it.startDate, it.endDate))
      )
      if (freeDates.length === 0) continue

      const freeRanges = compressDateSpans(freeDates)
      const labels = buildFreeDateLabels(freeRanges, freeDates.length, rangeMode)
      const firstFreeDate = freeDates.find((d) => d >= todayIso) ?? freeDates[0]

      const managerName =
        (acc.managerUsername
          ? accountByUsername.get(acc.managerUsername)?.displayName.trim()
          : undefined) ?? matchedLane?.managerName
      quyuFree.push({
        key: `quyu-${acc.username}`,
        name,
        dept: 'quyu',
        deptLabel: '运营中心',
        groupLabel: managerName ? `${managerName}组` : undefined,
        laneId: matchedLane?.id,
        freeDates,
        freeDateSet: new Set(freeDates),
        freeRanges,
        freeDateLabel: labels.compact,
        freeDateFullLabel: labels.full,
        firstFreeDate
      })
    }

    // 2. 培训部（peixun）一线人员（仅区域主管及以上可见，严格排除部门主管）
    const peixunFree: IdlePersonCard[] = []
    if (!isSupervisorOnly) {
      const peixunStaff = listDepartmentStaffAccounts('peixun')
      const relevantPeixunItems = peixunItems.filter((item) =>
        rangesOverlap(item.startDate, item.endDate, periodRange.start, periodRange.end)
      )

      const peixunLaneByName = new Map<string, PeixunTrainingStore>()
      for (const lane of peixunLanes) {
        const n = lane.name.trim()
        if (n && !peixunLaneByName.has(n)) peixunLaneByName.set(n, lane)
      }

      for (const acc of peixunStaff) {
        const name = acc.displayName.trim()
        const matchedLane = peixunLaneByName.get(name)

        const busyItems = [
          ...relevantPeixunItems.filter(
            (item) =>
              (matchedLane && item.trainingStoreId === matchedLane.id) ||
              Boolean(item.assignees?.some((a) => a.trim() === name))
          ),
          ...relevantQuyuItems.filter((item) =>
            Boolean(item.assignees?.some((a) => a.trim() === name))
          )
        ]

        const freeDates = periodDates.filter(
          (d) => !busyItems.some((it) => isDateWithinRange(d, it.startDate, it.endDate))
        )
        if (freeDates.length === 0) continue

        const freeRanges = compressDateSpans(freeDates)
        const labels = buildFreeDateLabels(freeRanges, freeDates.length, rangeMode)
        const firstFreeDate = freeDates.find((d) => d >= todayIso) ?? freeDates[0]

        peixunFree.push({
          key: `peixun-${acc.username}`,
          name,
          dept: 'peixun',
          deptLabel: '培训部',
          freeDates,
          freeDateSet: new Set(freeDates),
          freeRanges,
          freeDateLabel: labels.compact,
          freeDateFullLabel: labels.full,
          firstFreeDate
        })
      }
    }

    return { quyuIdle: quyuFree, peixunIdle: peixunFree }
  }, [
    accountTick,
    access.isPreviewingSubordinate,
    access.visibleLanes,
    isSupervisorOnly,
    peixunItems,
    peixunLanes,
    periodDates,
    periodRange.end,
    periodRange.start,
    quyuItems,
    quyuLanes,
    rangeMode,
    session,
    todayIso
  ])

  const visibleCards = useMemo(() => {
    if (isSupervisorOnly) return quyuIdle
    if (deptFilter === 'quyu') return quyuIdle
    if (deptFilter === 'peixun') return peixunIdle
    return [...quyuIdle, ...peixunIdle]
  }, [deptFilter, isSupervisorOnly, peixunIdle, quyuIdle])

  const totalCount = isSupervisorOnly
    ? quyuIdle.length
    : quyuIdle.length + peixunIdle.length

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return
    setSelectedDate(nextDate)
    onFocusDate?.(nextDate)
  }

  const handleShiftPeriod = (delta: number) => {
    const nextDate = shiftAnchorByMode(selectedDate, rangeMode, delta)
    handleDateChange(nextDate)
  }

  const openTeachModal = (
    person: IdlePersonCard,
    preferredStore?: LearningStoreOption,
    preferredDate?: string
  ) => {
    if (!canAssignTeaching || learningTodayList.length === 0) return
    const targetLearning =
      preferredStore ??
      learningTodayList.find(
        (st) =>
          st.coverage.needsTeacher &&
          st.coverage.uncoveredDates.some(
            (d) => d >= todayIso && person.freeDateSet.has(d)
          )
      ) ??
      learningTodayList.find((st) => st.coverage.needsTeacher) ??
      learningTodayList[0]

    /* 优先命中：指定日期 > 该人员空闲且门店缺带教的首个日期 > 门店首个缺口日 > 该人员首个空闲重叠日 */
    const overlapUncovered = person.freeDates.find(
      (d) => d >= todayIso && targetLearning.coverage.uncoveredDates.includes(d)
    )
    const overlapAny = person.freeDates.find(
      (d) =>
        d >= todayIso &&
        isDateWithinRange(d, targetLearning.startDate, targetLearning.endDate)
    )
    const targetDate =
      (preferredDate && preferredDate >= todayIso ? preferredDate : null) ??
      overlapUncovered ??
      targetLearning.coverage.firstUncoveredDate ??
      overlapAny ??
      (targetLearning.startDate >= todayIso ? targetLearning.startDate : todayIso)

    setTeachModal({
      person,
      targetDate,
      peixunItemId: targetLearning.peixunItemId,
      days: 1,
      note: ''
    })
  }

  const openTeachModalForStore = (
    store: LearningStoreOption,
    preferredDate?: string
  ) => {
    if (!canAssignTeaching) return
    const allIdle = [...quyuIdle, ...peixunIdle]
    const targetDay =
      (preferredDate && preferredDate >= todayIso ? preferredDate : null) ??
      store.coverage.firstUncoveredDate
    const matched =
      (targetDay ? allIdle.find((p) => p.freeDateSet.has(targetDay)) : undefined) ??
      allIdle.find((p) =>
        store.coverage.uncoveredDates.some((d) => d >= todayIso && p.freeDateSet.has(d))
      ) ??
      allIdle[0]
    if (!matched) {
      toast('当前时间范围内暂无可指派的空闲人员', 'warning')
      return
    }
    openTeachModal(matched, store, targetDay ?? undefined)
  }

  const handleConfirmTeach = () => {
    if (!teachModal) return
    const teachDate = teachModal.targetDate
    if (teachDate < todayIso) {
      toast('教学任务只可安排在今天及之后，不可排在过去日期', 'warning')
      return
    }
    const targetLearning = learningTodayList.find(
      (it) => it.peixunItemId === teachModal.peixunItemId
    )
    if (!targetLearning) {
      toast('请选择在学门店', 'warning')
      return
    }
    const maxSpan = Math.max(1, diffDaysISO(teachDate, targetLearning.endDate) + 1)
    const finalDays = Math.max(1, Math.min(maxSpan, teachModal.days))
    const endDate = addDaysISO(teachDate, finalDays - 1)
    const targetLaneId =
      teachModal.person.laneId ??
      access.visibleLanes[0]?.id ??
      quyuLanes[0]?.id ??
      'sup-1'

    // 1. 写入运营中心督导时间轴（紫罗兰教学色块）
    quyuSupervisorStore.addItem({
      storeId: targetLearning.storeId,
      storeName: targetLearning.storeName,
      trainingStoreId: targetLaneId,
      title: `教学 · ${targetLearning.storeName}`,
      description:
        teachModal.note.trim() ||
        `前往「${targetLearning.baseName}」指导门店学习`,
      startDate: teachDate,
      endDate,
      tone: 'violet',
      tags: ['教学'],
      assignees: [teachModal.person.name],
      taskKind: 'teaching'
    })

    // 2. 双向同步培训部对应学习排期条：标记带教督导
    const existingPeixunItem = peixunItems.find(
      (it) => it.id === targetLearning.peixunItemId
    )
    if (existingPeixunItem) {
      const supportTag = `带教:${teachModal.person.name}`
      const prevTags = existingPeixunItem.tags ?? []
      if (!prevTags.includes(supportTag)) {
        peixunScheduleStore.updateItem(existingPeixunItem.id, {
          tags: [...prevTags, supportTag]
        })
      }
    }

    toast(
      `已安排 ${teachModal.person.name} 于 ${teachDate} 前往「${targetLearning.storeName}」教学（${finalDays}天）`,
      'success'
    )
    setTeachModal(null)
    onFocusDate?.(teachDate)
  }

  return (
    <aside className="dept-node-info" aria-label="空闲督导与培训人员">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="dept-info-kicker">空闲督导</span>
          <span className="inline-flex items-center rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[var(--primary)]">
            {totalCount} 人
          </span>
          {canAssignTeaching && learningTodayList.length > 0 ? (
            <button
              type="button"
              onClick={() => setLearningDrawerOpen((v) => !v)}
              aria-expanded={learningDrawerOpen}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium tabular-nums transition active:scale-[0.98] ${
                learningDrawerOpen
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] dark:bg-[var(--neutral-5)]'
              }`}
            >
              <i
                className={`h-1.5 w-1.5 rounded-full ${
                  learningDrawerOpen ? 'bg-white' : 'bg-[var(--primary)]'
                }`}
                aria-hidden="true"
              />
              <span>
                待派带教 {unassignedLearningCount}/{learningTodayList.length}
              </span>
              <span className="text-[10px] opacity-75">
                {learningDrawerOpen ? '▴' : '▾'}
              </span>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            aria-label="选择空闲查看维度"
            layoutId="quyu-idle-range-mode"
            variant="surface"
            size="sm"
            value={rangeMode}
            options={[
              { value: 'month', label: '月' },
              { value: 'week', label: '周' },
              { value: 'day', label: '日' }
            ]}
            onChange={(next) => setRangeMode(next)}
          />

          {rangeMode === 'day' ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="前一天"
                onClick={() => handleShiftPeriod(-1)}
                className="grid h-[30px] w-[28px] place-items-center rounded-full bg-[var(--neutral-3)] text-[12px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95 dark:bg-[var(--neutral-5)]"
              >
                ‹
              </button>
              <HandoverDatePicker
                value={selectedDate}
                format="iso"
                size="sm"
                allowClear={false}
                placeholder="选择日期"
                triggerClassName="flex h-[30px] items-center gap-2 rounded-full border-0 bg-[var(--neutral-3)] px-3 font-mono text-[12px] font-medium text-[var(--ink)] outline-none transition-all hover:bg-[var(--neutral-4)] active:scale-[0.985] dark:bg-[var(--neutral-5)]"
                onChange={(next) => {
                  if (next) handleDateChange(next)
                }}
              />
              <button
                type="button"
                aria-label="后一天"
                onClick={() => handleShiftPeriod(1)}
                className="grid h-[30px] w-[28px] place-items-center rounded-full bg-[var(--neutral-3)] text-[12px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95 dark:bg-[var(--neutral-5)]"
              >
                ›
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-full bg-[var(--neutral-3)] p-0.5 dark:bg-[var(--neutral-5)]">
              <button
                type="button"
                aria-label={rangeMode === 'month' ? '上个月' : '上一周'}
                onClick={() => handleShiftPeriod(-1)}
                className="grid h-[26px] w-[26px] place-items-center rounded-full text-[12px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95"
              >
                ‹
              </button>
              <button
                type="button"
                title={rangeMode === 'month' ? '点击回到本月' : '点击回到本周'}
                onClick={() => handleDateChange(todayIso)}
                className="px-2 font-mono text-[12px] font-medium tabular-nums text-[var(--ink)]"
              >
                {periodLabel}
              </button>
              <button
                type="button"
                aria-label={rangeMode === 'month' ? '下个月' : '下一周'}
                onClick={() => handleShiftPeriod(1)}
                className="grid h-[26px] w-[26px] place-items-center rounded-full text-[12px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95"
              >
                ›
              </button>
            </div>
          )}

          {!isSupervisorOnly ? (
            <SegmentedControl
              aria-label="按部门筛选空闲人员"
              layoutId="quyu-idle-dept-filter"
              variant="brand"
              size="sm"
              value={deptFilter}
              options={[
                { value: 'all', label: `全部 ${totalCount}` },
                { value: 'quyu', label: `运营中心 ${quyuIdle.length}` },
                { value: 'peixun', label: `培训部 ${peixunIdle.length}` }
              ]}
              onChange={(next) => setDeptFilter(next)}
            />
          ) : null}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {canAssignTeaching && learningDrawerOpen && learningTodayList.length > 0 ? (
          <motion.div
            key="idle-learning-strip"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-3 rounded-[12px] bg-[var(--neutral-1)] p-3 dark:bg-[var(--neutral-2)]">
              <div className="flex flex-wrap gap-2.5">
                {learningTodayList.map((st) => {
                  const isDropOver = dropLearningId === st.peixunItemId
                  return (
                    <div
                      key={st.peixunItemId}
                      onDragOver={(e) => {
                        if (
                          Array.from(e.dataTransfer.types).includes(
                            'application/x-quyu-idle-staff'
                          )
                        ) {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (dropLearningId !== st.peixunItemId) {
                            setDropLearningId(st.peixunItemId)
                          }
                        }
                      }}
                      onDragLeave={() => {
                        if (dropLearningId === st.peixunItemId) setDropLearningId(null)
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDropLearningId(null)
                        const raw = e.dataTransfer.getData('application/x-quyu-idle-staff')
                        if (!raw) return
                        try {
                          const parsed = JSON.parse(raw) as { name?: string }
                          const allIdle = [...quyuIdle, ...peixunIdle]
                          const person = allIdle.find((p) => p.name === parsed.name)
                          if (person) openTeachModal(person, st)
                        } catch {
                          /* ignore */
                        }
                      }}
                      className={`flex flex-col gap-2 rounded-[10px] bg-[var(--surface)] px-3 py-2.5 transition-all dark:bg-[var(--neutral-3)] ${
                        isDropOver
                          ? 'scale-[1.02] shadow-[0_0_0_2px_var(--primary),0_8px_20px_-6px_rgba(79,70,229,0.3)]'
                          : 'shadow-[0_2px_8px_-3px_rgba(15,23,42,0.06)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[12.5px] font-semibold text-[var(--ink)]">
                              {st.storeName}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums ${
                                st.coverage.needsTeacher
                                  ? 'bg-[var(--brand-soft)] text-[var(--primary)]'
                                  : 'bg-[var(--neutral-3)] text-[var(--ink-2)] dark:bg-[var(--neutral-4)]'
                              }`}
                            >
                              {st.coverage.needsTeacher
                                ? `缺 ${st.coverage.uncoveredDates.length}/${st.coverage.totalDays}天`
                                : `已排满 ${st.coverage.totalDays}天`}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[var(--ink-3)]">
                            <span>{st.baseName}</span>
                            <span>
                              {formatShortMMDD(st.startDate)}–{formatShortMMDD(st.endDate)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openTeachModalForStore(st)}
                          className="shrink-0 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-95"
                        >
                          {st.coverage.needsTeacher ? '派带教' : '追加'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {st.coverage.daySlots.map((slot) => (
                          <button
                            key={slot.date}
                            type="button"
                            onClick={() => openTeachModalForStore(st, slot.date)}
                            title={
                              slot.isCovered
                                ? `${slot.date} 已安排：${slot.teachers.join('、')}`
                                : `${slot.date} 待安排带教（点击排人）`
                            }
                            className={`grid h-[20px] min-w-[22px] place-items-center rounded-[5px] px-1 font-mono text-[10px] font-semibold tabular-nums transition active:scale-95 ${
                              slot.isCovered
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                : 'bg-[var(--brand-soft)] text-[var(--primary)] hover:bg-[var(--primary)]/20'
                            }`}
                          >
                            {getDayNumber(slot.date)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {visibleCards.length === 0 ? (
        <div className="mt-3 flex items-center justify-center rounded-[14px] bg-[var(--neutral-3)]/70 py-7 text-[13px] text-[var(--ink-3)] dark:bg-[var(--neutral-5)]/60">
          {periodLabel} 暂无空闲人员
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {visibleCards.map((person, index) => {
              const isPeixun = person.dept === 'peixun'
              const canDragToTimeline = !access.readOnly
              return (
                <motion.div
                  key={person.key}
                  layout
                  initial={CARD_ITEM_VARIANTS.initial}
                  animate={CARD_ITEM_VARIANTS.animate}
                  exit={CARD_ITEM_VARIANTS.exit}
                  transition={{
                    ...SPRING_TACTILE,
                    delay: Math.min(index, 8) * 0.024
                  }}
                  className="min-w-0"
                >
                  <div
                    draggable={canDragToTimeline}
                    onDragStart={(e) => {
                      if (!canDragToTimeline) return
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData(
                        'application/x-quyu-idle-staff',
                        JSON.stringify({
                          name: person.name,
                          dept: person.dept,
                          deptLabel: person.deptLabel,
                          laneId: person.laneId,
                          selectedDate: person.firstFreeDate
                        })
                      )
                    }}
                    className={`flex flex-col gap-2.5 rounded-[12px] bg-[var(--neutral-1)] px-3 py-2.5 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08)] transition-all duration-150 hover:-translate-y-[1px] hover:bg-[var(--neutral-3)]/70 hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.14)] dark:bg-[var(--neutral-4)]/75 dark:shadow-[0_2px_10px_-4px_rgba(0,0,0,0.45)] dark:hover:bg-[var(--neutral-4)] dark:hover:shadow-[0_10px_24px_-8px_rgba(0,0,0,0.6)]${
                      canDragToTimeline
                        ? ' cursor-grab select-none active:cursor-grabbing active:scale-[0.985]'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold ${
                          isPeixun
                            ? 'bg-[var(--neutral-4)] text-[var(--ink)] dark:bg-[var(--neutral-4)]'
                            : 'bg-[var(--brand-soft)] text-[var(--primary)]'
                        }`}
                      >
                        {person.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
                            {person.name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                              isPeixun
                                ? 'bg-[var(--neutral-4)]/80 text-[var(--ink-2)]'
                                : 'bg-[var(--brand-soft)] text-[var(--primary)]'
                            }`}
                          >
                            {person.deptLabel}
                          </span>
                          {person.groupLabel ? (
                            <span className="truncate text-[10.5px] text-[var(--ink-3)]">
                              {person.groupLabel}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {canAssignTeaching && learningTodayList.length > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openTeachModal(person)
                          }}
                          className="shrink-0 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary)] transition-all duration-150 hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-95"
                        >
                          去教学
                        </button>
                      ) : null}
                    </div>

                    {rangeMode === 'day' ? (
                      <div
                        className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--surface)]/90 px-2.5 py-1.5 text-[11px] dark:bg-[var(--neutral-4)]/80"
                        title={`空闲日期：${person.freeDateFullLabel}`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-mono font-medium tabular-nums text-[var(--ink)]">
                          <i
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
                            aria-hidden="true"
                          />
                          {formatShortMMDD(selectedDate)} 周{getWeekdayShort(selectedDate)}
                        </span>
                        <span className="font-medium text-[var(--primary)]">空闲</span>
                      </div>
                    ) : rangeMode === 'week' ? (
                      <div
                        className="rounded-[9px] bg-[var(--surface)]/90 p-1.5 dark:bg-[var(--neutral-4)]/75"
                        title={`空闲日期：${person.freeDateFullLabel}`}
                      >
                        <div className="grid grid-cols-7 gap-1">
                          {periodDates.map((d) => {
                            const isFree = person.freeDateSet.has(d)
                            const isToday = d === todayIso
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onFocusDate?.(d)
                                }}
                                title={`${d}（周${getWeekdayShort(d)}）${isFree ? '空闲' : '已排期'}`}
                                className={`flex flex-col items-center justify-center rounded-[6px] py-1 leading-none transition-all active:scale-95 ${
                                  isFree
                                    ? isToday
                                      ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)] shadow-[0_2px_6px_-2px_rgba(79,70,229,0.45)]'
                                      : 'bg-[var(--brand-soft)] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/18'
                                    : 'bg-[var(--neutral-3)]/65 text-[var(--ink-3)]/40 dark:bg-[var(--neutral-5)]/55'
                                }`}
                              >
                                <span className="text-[9px] opacity-80">
                                  {getWeekdayShort(d)}
                                </span>
                                <span className="mt-0.5 font-mono text-[10.5px] tabular-nums">
                                  {getDayNumber(d)}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      (() => {
                        const firstOffset =
                          (parseIsoDateLocal(periodRange.start).getDay() + 6) % 7
                        return (
                          <div
                            className="rounded-[9px] bg-[var(--surface)]/90 p-1.5 dark:bg-[var(--neutral-4)]/75"
                            title={`空闲日期：${person.freeDateFullLabel}`}
                          >
                            <div className="mb-1 flex items-center justify-between px-0.5 text-[10px]">
                              <span className="font-mono font-medium tabular-nums text-[var(--ink-2)]">
                                {periodLabel}
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-[var(--primary)]">
                                空闲 {person.freeDates.length}/{periodDates.length}天
                              </span>
                            </div>
                            <div className="mb-0.5 grid grid-cols-7 gap-[2px] text-center text-[8.5px] text-[var(--ink-3)]">
                              {WEEKDAY_SHORT.map((w) => (
                                <span key={w}>{w}</span>
                              ))}
                            </div>
                            <div className="grid grid-cols-7 gap-[2px]">
                              {Array.from({ length: firstOffset }).map((_, idx) => (
                                <span key={`pad-${idx}`} className="h-[17px]" />
                              ))}
                              {periodDates.map((d) => {
                                const isFree = person.freeDateSet.has(d)
                                const isToday = d === todayIso
                                return (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onFocusDate?.(d)
                                    }}
                                    title={`${d}（周${getWeekdayShort(d)}）${isFree ? '空闲' : '已排期'}`}
                                    className={`grid h-[17px] place-items-center rounded-[4px] font-mono text-[9.5px] leading-none tabular-nums transition-all active:scale-90 ${
                                      isFree
                                        ? isToday
                                          ? 'bg-[var(--primary)] font-bold text-[var(--primary-foreground)]'
                                          : 'bg-[var(--brand-soft)] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20'
                                        : 'bg-[var(--neutral-3)]/65 text-[var(--ink-3)]/40 dark:bg-[var(--neutral-5)]/50'
                                    }`}
                                  >
                                    {getDayNumber(d)}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })()
                    )}
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* 主管专属：安排空闲人员去当天在学门店教学 */}
      <AnimatePresence>
        {teachModal ? (
          <motion.div
            key="quyu-teach-backdrop"
            {...BACKDROP_VARIANTS}
            transition={BACKDROP_TRANSITION}
            className="pxg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="安排门店教学"
            onClick={() => setTeachModal(null)}
          >
            <motion.div
              key="quyu-teach-card"
              {...MODAL_VARIANTS}
              transition={SPRING_PANEL}
              className="pxg-modal pxg-modal--tray"
              style={{ maxWidth: 460 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pxg-modal-head">
                <span className="pxg-modal-title">
                  安排门店教学 · {teachModal.person.name}
                </span>
                <div className="pxg-modal-head-right">
                  <span className="pxg-tray-status-pill">
                    {teachModal.targetDate}
                  </span>
                  <button
                    type="button"
                    className="pxg-bar-more"
                    onClick={() => setTeachModal(null)}
                    aria-label="关闭"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="pxg-modal-body">
                <div className="pxg-field">
                  <label htmlFor="quyu-teach-person">带教人员</label>
                  <SelectField
                    id="quyu-teach-person"
                    value={teachModal.person.key}
                    placeholder="选择空闲人员"
                    searchPlaceholder="搜索姓名…"
                    options={[...quyuIdle, ...peixunIdle].map((p) => ({
                      value: p.key,
                      label: p.name,
                      hint: p.deptLabel
                    }))}
                    onChange={(nextKey) => {
                      const nextPerson = [...quyuIdle, ...peixunIdle].find(
                        (p) => p.key === nextKey
                      )
                      if (nextPerson) {
                        setTeachModal({ ...teachModal, person: nextPerson })
                      }
                    }}
                  />
                </div>

                <div className="pxg-field">
                  <label htmlFor="quyu-teach-store">培训部在学门店</label>
                  <SelectField
                    id="quyu-teach-store"
                    value={teachModal.peixunItemId}
                    placeholder="选择在学门店"
                    searchPlaceholder="搜索在学门店…"
                    options={learningTodayList.map((st) => ({
                      value: st.peixunItemId,
                      label: st.storeName,
                      hint: st.coverage.needsTeacher
                        ? `缺 ${st.coverage.uncoveredDates.length}/${st.coverage.totalDays}天 · ${st.baseName}`
                        : `已排满 · ${st.baseName}`
                    }))}
                    onChange={(next) =>
                      setTeachModal({ ...teachModal, peixunItemId: next })
                    }
                  />
                </div>

                <div className="pxg-field">
                  <label>带教开始日期</label>
                  <HandoverDatePicker
                    value={teachModal.targetDate}
                    format="iso"
                    size="sm"
                    minDate={todayIso}
                    allowClear={false}
                    onChange={(next) => {
                      if (next) setTeachModal({ ...teachModal, targetDate: next })
                    }}
                  />
                </div>

                {(() => {
                  const chosen = learningTodayList.find(
                    (it) => it.peixunItemId === teachModal.peixunItemId
                  )
                  const maxDays = chosen
                    ? Math.max(1, diffDaysISO(teachModal.targetDate, chosen.endDate) + 1)
                    : 3
                  const dayChoices = [1, 2, 3].filter((d) => d <= maxDays)
                  const safeDays = Math.min(teachModal.days, maxDays)
                  return (
                    <div className="pxg-field">
                      <label>教学天数</label>
                      <SegmentedControl
                        aria-label="教学天数"
                        layoutId="quyu-teach-days-pill"
                        variant="brand"
                        size="md"
                        value={safeDays}
                        options={dayChoices.map((d) => ({
                          value: d,
                          label: `${d}天`
                        }))}
                        onChange={(d) => setTeachModal({ ...teachModal, days: d })}
                      />
                    </div>
                  )
                })()}

                <div className="pxg-field">
                  <label htmlFor="quyu-teach-note">教学备注</label>
                  <textarea
                    id="quyu-teach-note"
                    rows={2}
                    placeholder="例如：协助出杯实操、标准动线带教…"
                    value={teachModal.note}
                    onChange={(e) =>
                      setTeachModal({ ...teachModal, note: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="pxg-modal-foot">
                <div className="pxg-modal-actions ml-auto">
                  <button
                    type="button"
                    className="pxg-tool-btn"
                    onClick={() => setTeachModal(null)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="pxg-tool-btn is-primary"
                    onClick={handleConfirmTeach}
                  >
                    确认安排
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </aside>
  )
}

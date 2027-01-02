import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_PILL
} from '@/lib/motion'
import { HandoverDateRangePicker } from '@/components/HandoverPickers'
import { SelectField } from '@/components/ui/SelectField'
import { PeixunAssessmentModal } from '@/components/PeixunAssessmentModal'
import { PeixunTrainingStoreModal } from '@/components/PeixunTrainingStoreModal'
import GanttBarHoverCard, { type GanttBarHoverData } from '@/components/GanttBarHoverCard'
import GanttBarMobileSheet, { type GanttBarSheetData } from '@/components/GanttBarMobileSheet'
import MarqueeBarTitle from '@/components/MarqueeBarTitle'
import AnimatedLockIcon from '@/components/AnimatedLockIcon'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import {
  assignSpecialTaskSchedule,
  unassignSpecialTaskScheduleByGanttItemId
} from '@/data/patrol-rectify'
import {
  usePatrolCheckIns,
  usePatrolReports,
  usePatrolVisits
} from '@/data/patrol-reports'
import { pushLeadAssignNotification } from '@/data/notifications'
import {
  findMatchedCheckInForSchedule,
  findMatchedVisitsForSchedule
} from '@/data/quyu-inspection-policy'
import { appendStoreTrainingRecord, type StoreRecord, type StoreTrainingRecord } from '@/data/stores'
import type { StoreStaffAccount } from '@/types/domain'
import { getSession } from '@/utils/auth'
import {
  PEIXUN_GANTT_LABELS,
  addDaysISO,
  checkScheduleCapacityConflict,
  computeDailyLoadMap,
  diffDaysISO,
  formatDateISO,
  getItemOverloadInfo,
  packItemsIntoTracks,
  parseDateISO,
  peixunScheduleStore,
  quyuSupervisorStore,
  type GanttBoardLabels,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunGanttTone,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import { toast } from '@/lib/toast'
import './PeixunGanttBoard.css'

export interface PeixunGanttBoardProps {
  preparingStores: StoreRecord[]
  selectedStoreId: string | null
  items: PeixunGanttItem[]
  trainingStores: PeixunTrainingStore[]
  focusDateRequest?: { date: string; seq: number } | null
  scheduleStore?: GanttScheduleStore
  labels?: GanttBoardLabels
  readOnly?: boolean
  canManageLanes?: boolean
  showLaneManager?: boolean
  lockedManagerName?: string
  managerOptions?: string[]
  /** 门店默认学习天数（默认 9 天，来自系统设置） */
  learningDays?: number
  /** 双击时间轴空白区回调（用于运营部切换「仅看自己 / 显示全部」） */
  onTimelineDoubleClick?: () => void
}

type ViewMode = 'timeline' | 'board' | 'list'
type ZoomMode = 'month' | 'week'

const DAY_WIDTH_MONTH = 54
const DAY_WIDTH_WEEK = 88
const LANE_COL_WIDTH_DESKTOP = 124
const LANE_COL_WIDTH_MOBILE = 44
const TRACK_HEIGHT = 68
const LANE_PAD = 14
const WEEKDAYS_SHORT = ['日', '一', '二', '三', '四', '五', '六']
const TONE_ORDER: PeixunGanttTone[] = ['coral', 'amber', 'emerald', 'violet', 'sky']

interface DragState {
  id: string
  mode: 'move' | 'resize-start' | 'resize-end'
  startX: number
  startY: number
  startScrollLeft: number
  startScrollTop: number
  pointerX: number
  pointerY: number
  origStart: string
  origEnd: string
  origTrainingStoreId: string
  origRow: number
  deltaDays: number
  targetTrainingStoreId: string
  targetRow: number
  moved: boolean
}

interface ExternalDropPreview {
  trainingStoreId: string
  dateIso: string
  dayIdx: number
  row: number
  spanDays: number
  storeName: string
}

interface PanState {
  startX: number
  startY: number
  startScrollLeft: number
  startScrollTop: number
}

interface ModalDraft {
  id?: string
  storeId: string
  trainingStoreId: string
  description: string
  startDate: string
  endDate: string
  tone?: PeixunGanttTone
  assignees?: string[]
  locked?: boolean
}

const TONE_LABELS: Record<PeixunGanttTone, string> = {
  coral: '红旗',
  amber: '橙旗',
  emerald: '绿旗',
  violet: '紫旗',
  sky: '蓝旗'
}

function matchStoreStaffAccounts(
  staffAccounts: StoreStaffAccount[],
  storeId: string,
  storeName: string
): StoreStaffAccount[] {
  return staffAccounts.filter(
    (acc) =>
      acc.status !== 'disabled' &&
      ((storeId && acc.storeId === storeId) ||
        (storeName && acc.storeName === storeName))
  )
}

function formatShortRange(startIso: string, endIso: string): string {
  const s = startIso.slice(5).replace('-', '/')
  const e = endIso.slice(5).replace('-', '/')
  return s === e ? s : `${s} ~ ${e}`
}

function formatMMDD(iso: string): string {
  return iso.slice(5).replace('-', '/')
}

export function PeixunGanttBoard({
  preparingStores: stores,
  selectedStoreId,
  items,
  trainingStores,
  focusDateRequest,
  scheduleStore = peixunScheduleStore,
  labels = PEIXUN_GANTT_LABELS,
  readOnly = false,
  canManageLanes = true,
  showLaneManager = false,
  lockedManagerName,
  managerOptions = [],
  learningDays = 9,
  onTimelineDoubleClick
}: PeixunGanttBoardProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('timeline')
  const [zoomMode, setZoomMode] = useState<ZoomMode>('month')
  const [anchorOffsetDays, setAnchorOffsetDays] = useState(0)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [isPanning, setIsPanning] = useState(false)
  const [externalDrop, setExternalDrop] = useState<ExternalDropPreview | null>(null)
  const [externalDragActive, setExternalDragActive] = useState(false)
  const [modal, setModal] = useState<ModalDraft | null>(null)
  const [visitsOpen, setVisitsOpen] = useState(false)
  useEffect(() => {
    setVisitsOpen(false)
  }, [modal?.id])
  const [assessmentItem, setAssessmentItem] = useState<PeixunGanttItem | null>(null)
  const [tsModalOpen, setTsModalOpen] = useState(false)
  const [focusedLaneId, setFocusedLaneId] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [flashState, setFlashState] = useState<{ storeId: string; seq: number } | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!selectedStoreId) return
    setFlashState((prev) => ({ storeId: selectedStoreId, seq: (prev?.seq ?? 0) + 1 }))
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
    flashTimerRef.current = setTimeout(() => {
      setFlashState(null)
      flashTimerRef.current = null
    }, 1520)
    return () => {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current)
        flashTimerRef.current = null
      }
    }
  }, [selectedStoreId, focusDateRequest?.seq])
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 640px)').matches : false
  )
  const [pendingScrollDate, setPendingScrollDate] = useState<{
    date: string
    smooth: boolean
    seq: number
  } | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const savedScrollRef = useRef<{ left: number; top: number } | null>(null)
  const externalPointerRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const suppressClickRef = useRef(false)
  const dragLaneMinHeightsRef = useRef<Record<string, number>>({})
  const dragLaneTrackCountsRef = useRef<Record<string, number>>({})

  const toggleFullscreen = () => {
    const el = scrollRef.current
    if (el) {
      savedScrollRef.current = { left: el.scrollLeft, top: el.scrollTop }
    }
    setIsFullscreen((v) => !v)
  }

  useLayoutEffect(() => {
    const saved = savedScrollRef.current
    if (!saved) return
    const el = scrollRef.current
    if (el) {
      el.scrollLeft = saved.left
      el.scrollTop = saved.top
    }
    savedScrollRef.current = null
  }, [isFullscreen])

  useEffect(() => {
    if (!isFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // 移动端进入全屏时优先尝试原生横屏锁定（不支持的浏览器如 iOS Safari 由 CSS 旋转兜底）
    const orientation = (window.screen as Screen & {
      orientation?: { lock?: (mode: string) => Promise<void>; unlock?: () => void }
    })?.orientation
    if (isCompactViewport && orientation?.lock) {
      orientation.lock('landscape').catch(() => {
        /* iOS Safari 等环境不支持原生 lock，交由 CSS 旋转兜底 */
      })
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal && !tsModalOpen && !assessmentItem) {
        e.preventDefault()
        const el = scrollRef.current
        if (el) {
          savedScrollRef.current = { left: el.scrollLeft, top: el.scrollTop }
        }
        setIsFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      if (isCompactViewport && orientation?.unlock) {
        try {
          orientation.unlock()
        } catch {
          /* ignore */
        }
      }
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isFullscreen, isCompactViewport, modal, tsModalOpen, assessmentItem])
  const panRef = useRef<PanState | null>(null)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [hoverPreview, setHoverPreview] = useState<GanttBarHoverData | null>(null)
  const [mobileSheetItemId, setMobileSheetItemId] = useState<string | null>(null)
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    }
  }, [])
  const hasAutoScrolled = useRef(false)
  const scrollSeqRef = useRef(0)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const { staffAccounts, inspections } = useInspectionTrainingStore()
  const patrolCheckIns = usePatrolCheckIns()
  const patrolReports = usePatrolReports()
  const patrolVisits = usePatrolVisits()
  const dayWidth = zoomMode === 'month' ? DAY_WIDTH_MONTH : DAY_WIDTH_WEEK
  const laneColWidth = isCompactViewport ? LANE_COL_WIDTH_MOBILE : LANE_COL_WIDTH_DESKTOP

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const onChange = (e: MediaQueryListEvent) => setIsCompactViewport(e.matches)
    setIsCompactViewport(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const selectedStore = useMemo(
    () => (selectedStoreId ? stores.find((s) => s.id === selectedStoreId) ?? null : null),
    [stores, selectedStoreId]
  )

  const trainingStoreMap = useMemo(
    () => new Map(trainingStores.map((ts) => [ts.id, ts])),
    [trainingStores]
  )

  // 将当前拖拽偏移实时叠加到全量排期上，确保跨门店容量超限检测实时准确
  const liveAllItems = useMemo(() => {
    if (!drag) return items
    return items.map((it) => {
      if (it.id !== drag.id) return it
      if (drag.mode === 'move') {
        return {
          ...it,
          trainingStoreId: drag.targetTrainingStoreId,
          row: drag.targetRow,
          startDate: addDaysISO(drag.origStart, drag.deltaDays),
          endDate: addDaysISO(drag.origEnd, drag.deltaDays)
        }
      }
      if (drag.mode === 'resize-start') {
        const maxShift = Math.max(0, diffDaysISO(drag.origStart, drag.origEnd))
        const clamped = Math.min(maxShift, drag.deltaDays)
        return {
          ...it,
          startDate: addDaysISO(drag.origStart, clamped)
        }
      }
      const span = Math.max(0, diffDaysISO(drag.origStart, drag.origEnd) + drag.deltaDays)
      return {
        ...it,
        endDate: addDaysISO(drag.origStart, span)
      }
    })
  }, [items, drag])

  const sortedAllItems = useMemo(
    () => [...liveAllItems].sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [liveAllItems]
  )

  const liveVisibleItems = useMemo(() => {
    const filtered = selectedStoreId
      ? liveAllItems.filter((it) => it.storeId === selectedStoreId)
      : liveAllItems
    return [...filtered].sort((a, b) => a.startDate.localeCompare(b.startDate))
  }, [liveAllItems, selectedStoreId])

  const isQuyuBoard = scheduleStore === quyuSupervisorStore

  /* 运营部：默认当前登录账号对应的泳道排在第一位 */
  const displayedLanes = useMemo(() => {
    if (!isQuyuBoard) return trainingStores
    const session = getSession()
    if (!session) return trainingStores
    const selfName = session.displayName.trim()
    const selfIdx = trainingStores.findIndex(
      (lane) =>
        (lane.supervisorUsername && lane.supervisorUsername === session.username) ||
        (selfName && lane.name.trim() === selfName)
    )
    if (selfIdx <= 0) return trainingStores
    return [
      trainingStores[selfIdx],
      ...trainingStores.slice(0, selfIdx),
      ...trainingStores.slice(selfIdx + 1)
    ]
  }, [isQuyuBoard, trainingStores])

  const liveLoadMap = useMemo(
    () => computeDailyLoadMap(liveAllItems, trainingStores),
    [liveAllItems, trainingStores]
  )

  const overloadSummary = useMemo(() => {
    const dateSet = new Set<string>()
    const lanePeakMap = new Map<string, number>()
    let firstOverDate: string | null = null

    for (const ts of trainingStores) {
      const dayMap = liveLoadMap.get(ts.id)
      let peak = 0
      if (dayMap) {
        for (const [date, count] of dayMap.entries()) {
          if (count > peak) peak = count
          if (count > ts.capacity) {
            dateSet.add(date)
            if (!firstOverDate || date < firstOverDate) {
              firstOverDate = date
            }
          }
        }
      }
      lanePeakMap.set(ts.id, peak)
    }

    return {
      overloadedDateSet: dateSet,
      overloadedDateCount: dateSet.size,
      firstOverloadedDate: firstOverDate,
      lanePeakMap
    }
  }, [liveLoadMap, trainingStores])

  // 运营部默认第一列为今天；培训部保留前 10 天与中轴视野（限制渲染窗口上限，防止历史排期无限撑宽 DOM）
  const timelineRange = useMemo(() => {
    const anchorStart = addDaysISO(todayIso, (isQuyuBoard ? 0 : -10) + anchorOffsetDays)
    const anchorEnd = addDaysISO(anchorStart, 74)
    const hardMinIso = addDaysISO(anchorStart, -30)
    const hardMaxIso = addDaysISO(anchorEnd, 60)

    let minIso = anchorStart
    let maxIso = anchorEnd

    const baseItems = selectedStoreId
      ? items.filter((it) => it.storeId === selectedStoreId)
      : items

    for (const it of baseItems) {
      if (it.endDate < hardMinIso || it.startDate > hardMaxIso) continue
      const sPad = addDaysISO(it.startDate, -5)
      const ePad = addDaysISO(it.endDate, 7)
      if (sPad < minIso) minIso = sPad < hardMinIso ? hardMinIso : sPad
      if (ePad > maxIso) maxIso = ePad > hardMaxIso ? hardMaxIso : ePad
    }

    const activeFocusDate = pendingScrollDate?.date ?? focusDateRequest?.date
    if (activeFocusDate) {
      if (activeFocusDate < hardMinIso || activeFocusDate > hardMaxIso) {
        minIso = addDaysISO(activeFocusDate, -14)
        maxIso = addDaysISO(activeFocusDate, 65)
      } else {
        const fStart = addDaysISO(activeFocusDate, -5)
        const fEnd = addDaysISO(activeFocusDate, 14)
        if (fStart < minIso) minIso = fStart
        if (fEnd > maxIso) maxIso = fEnd
      }
    }

    const totalDays = Math.max(45, diffDaysISO(minIso, maxIso) + 1)
    const days: Array<{
      iso: string
      weekdayShort: string
      dayNum: string
      monthKey: string
      monthLabel: string
      isFirstOfMonth: boolean
      isWeekend: boolean
      isToday: boolean
    }> = []

    const monthGroups: Array<{
      key: string
      label: string
      shortLabel: string
      spanDays: number
    }> = []

    for (let i = 0; i < totalDays; i++) {
      const iso = addDaysISO(minIso, i)
      const d = parseDateISO(iso)
      const dow = d.getDay()
      const year = d.getFullYear()
      const month = d.getMonth() + 1
      const dayOfMonth = d.getDate()
      const monthKey = `${year}-${String(month).padStart(2, '0')}`
      const monthLabel = `${year}年${month}月`
      const shortMonthLabel = `${month}月`

      days.push({
        iso,
        weekdayShort: WEEKDAYS_SHORT[dow] ?? '',
        dayNum: String(dayOfMonth).padStart(2, '0'),
        monthKey,
        monthLabel,
        isFirstOfMonth: dayOfMonth === 1,
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === todayIso
      })

      const lastGroup = monthGroups[monthGroups.length - 1]
      if (lastGroup && lastGroup.key === monthKey) {
        lastGroup.spanDays += 1
      } else {
        monthGroups.push({
          key: monthKey,
          label: monthLabel,
          shortLabel: shortMonthLabel,
          spanDays: 1
        })
      }
    }

    const todayIndex = diffDaysISO(minIso, todayIso)
    return { startIso: minIso, endIso: maxIso, totalDays, days, monthGroups, todayIndex }
  }, [todayIso, anchorOffsetDays, items, selectedStoreId, pendingScrollDate, focusDateRequest])

  const requestScrollToDate = (date: string, smooth = true) => {
    setViewMode('timeline')
    scrollSeqRef.current += 1
    setPendingScrollDate({ date, smooth, seq: scrollSeqRef.current })
  }

  // 响应左侧门店窗口传入的日期聚焦请求
  useEffect(() => {
    if (!focusDateRequest) return
    requestScrollToDate(focusDateRequest.date, true)
  }, [focusDateRequest])

  // 初次进入时间轴：运营部将今天对齐最左第一列；培训部保留前 10 天 / 中轴视野
  useEffect(() => {
    if (viewMode !== 'timeline') return
    if (!hasAutoScrolled.current) {
      hasAutoScrolled.current = true
      const el = scrollRef.current
      if (!el) return
      requestAnimationFrame(() => {
        const targetX = isQuyuBoard
          ? Math.max(0, timelineRange.todayIndex * dayWidth)
          : Math.max(0, (timelineRange.todayIndex + 0.5) * dayWidth - Math.max(200, el.clientWidth - laneColWidth) * 0.34)
        el.scrollTo({ left: targetX, behavior: 'auto' })
      })
    }
  }, [viewMode, timelineRange.todayIndex, dayWidth, isQuyuBoard, laneColWidth])

  // 执行精确日期滚动（运营部聚焦今天对齐最左第一列；培训部按中轴定位）
  useEffect(() => {
    if (!pendingScrollDate || viewMode !== 'timeline') return
    const el = scrollRef.current
    if (!el) return
    const idx = diffDaysISO(timelineRange.startIso, pendingScrollDate.date)
    if (idx < 0 || idx >= timelineRange.totalDays) return

    const raf = requestAnimationFrame(() => {
      const targetX =
        isQuyuBoard && pendingScrollDate.date === todayIso
          ? Math.max(0, idx * dayWidth)
          : Math.max(0, (idx + 0.5) * dayWidth - Math.max(200, el.clientWidth - laneColWidth) * 0.34)
      el.scrollTo({
        left: targetX,
        behavior: pendingScrollDate.smooth ? 'smooth' : 'auto'
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [pendingScrollDate, viewMode, timelineRange.startIso, timelineRange.totalDays, dayWidth, laneColWidth, todayIso, isQuyuBoard])

  const isDragActive = drag !== null

  // 拖拽平移、跨泳道调整或左右缩放排期条（含边缘自动滚动）
  useEffect(() => {
    if (!isDragActive) return

    const resolveLaneIdAtY = (clientY: number, fallbackId: string): string => {
      const lanes = scrollRef.current?.querySelectorAll<HTMLElement>('[data-training-store-id]')
      if (!lanes || lanes.length === 0) return fallbackId
      const firstRect = lanes[0].getBoundingClientRect()
      if (clientY < firstRect.top) {
        return lanes[0].dataset.trainingStoreId || fallbackId
      }
      for (let i = 0; i < lanes.length; i++) {
        const rect = lanes[i].getBoundingClientRect()
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return lanes[i].dataset.trainingStoreId || fallbackId
        }
      }
      const last = lanes[lanes.length - 1]
      return last.dataset.trainingStoreId || fallbackId
    }

    const resolveTargetRow = (laneId: string, clientY: number): number => {
      const lanes = scrollRef.current?.querySelectorAll<HTMLElement>('[data-training-store-id]')
      let canvas: HTMLElement | null = null
      if (lanes) {
        for (let i = 0; i < lanes.length; i++) {
          if (lanes[i].dataset.trainingStoreId === laneId) {
            canvas = lanes[i].querySelector<HTMLElement>('.pxg-lane-canvas')
            break
          }
        }
      }
      if (!canvas) return 0
      const canvasRect = canvas.getBoundingClientRect()
      const relY = clientY - canvasRect.top - LANE_PAD
      const snapTracks = dragLaneTrackCountsRef.current[laneId] ?? 1
      const maxRow = Math.max(0, snapTracks - 1)
      return Math.max(0, Math.min(maxRow, Math.floor(relY / TRACK_HEIGHT)))
    }

    const applyDragPointer = (pointerX: number, pointerY: number) => {
      const cur = dragRef.current
      if (!cur) return
      const scrollEl = scrollRef.current
      const scrollDx = (scrollEl?.scrollLeft ?? 0) - cur.startScrollLeft
      const rawDx = pointerX - cur.startX
      const deltaDays = Math.round((rawDx + scrollDx) / dayWidth)
      const moved =
        cur.moved ||
        Math.abs(rawDx) > 4 ||
        Math.abs(pointerY - cur.startY) > 4
      const targetTrainingStoreId =
        cur.mode === 'move'
          ? resolveLaneIdAtY(pointerY, cur.targetTrainingStoreId)
          : cur.origTrainingStoreId
      const targetRow =
        cur.mode === 'move'
          ? resolveTargetRow(targetTrainingStoreId, pointerY)
          : cur.origRow
      const next: DragState = {
        ...cur,
        pointerX,
        pointerY,
        deltaDays,
        targetTrainingStoreId,
        targetRow,
        moved
      }
      dragRef.current = next
      setDrag(next)
    }

    const handleMove = (e: PointerEvent) => {
      applyDragPointer(e.clientX, e.clientY)
    }

    const finishDrag = () => {
      const finalDrag = dragRef.current
      dragRef.current = null
      dragLaneMinHeightsRef.current = {}
      dragLaneTrackCountsRef.current = {}
      setDrag(null)
      if (!finalDrag || !finalDrag.moved) return

      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 50)

      let nextStart = finalDrag.origStart
      let nextEnd = finalDrag.origEnd
      const nextTrainingStoreId =
        finalDrag.mode === 'move'
          ? finalDrag.targetTrainingStoreId
          : finalDrag.origTrainingStoreId

      if (finalDrag.mode === 'move') {
        nextStart = addDaysISO(finalDrag.origStart, finalDrag.deltaDays)
        nextEnd = addDaysISO(finalDrag.origEnd, finalDrag.deltaDays)
      } else if (finalDrag.mode === 'resize-start') {
        const maxShift = Math.max(0, diffDaysISO(finalDrag.origStart, finalDrag.origEnd))
        const clamped = Math.min(maxShift, finalDrag.deltaDays)
        nextStart = addDaysISO(finalDrag.origStart, clamped)
      } else {
        const origSpan = Math.max(0, diffDaysISO(finalDrag.origStart, finalDrag.origEnd))
        const nextSpan = Math.max(0, origSpan + finalDrag.deltaDays)
        nextEnd = addDaysISO(finalDrag.origStart, nextSpan)
      }


      const dateOrStoreChanged =
        nextStart !== finalDrag.origStart ||
        nextEnd !== finalDrag.origEnd ||
        nextTrainingStoreId !== finalDrag.origTrainingStoreId
      const rowChanged =
        finalDrag.mode === 'move' && finalDrag.targetRow !== finalDrag.origRow

      if (!dateOrStoreChanged && !rowChanged) return

      scheduleStore.updateItem(finalDrag.id, {
        startDate: nextStart,
        endDate: nextEnd,
        trainingStoreId: nextTrainingStoreId,
        ...(finalDrag.mode === 'move' ? { row: finalDrag.targetRow } : {})
      })

      if (!dateOrStoreChanged) return

      const conflict = checkScheduleCapacityConflict({
        trainingStoreId: nextTrainingStoreId,
        startDate: nextStart,
        endDate: nextEnd,
        excludeItemId: finalDrag.id,
        items,
        trainingStores
      })
      const tsName =
        trainingStores.find((s) => s.id === nextTrainingStoreId)?.name ??
        labels.laneNoun
      const rangeStr = formatShortRange(nextStart, nextEnd)

      if (conflict.overloadedDays.length > 0) {
        toast(
          `已移至「${tsName}」（${rangeStr}），有 ${conflict.overloadedDays.length} 天超出${labels.laneLimitPrefix}（${conflict.maxCount}/${conflict.capacity} ${labels.capacityUnit}）`,
          'warning'
        )
      } else if (nextTrainingStoreId !== finalDrag.origTrainingStoreId) {
        toast(`已移至「${tsName}」（${rangeStr}）`, 'success')
      } else {
        toast(`已调整排期：${rangeStr}`, 'success')
      }
    }

    let rafId = 0
    const tickAutoScroll = () => {
      const cur = dragRef.current
      const scrollEl = scrollRef.current
      if (cur && cur.moved && scrollEl) {
        const rect = scrollEl.getBoundingClientRect()
        let vx = 0
        let vy = 0
        const leftEdge = rect.left + laneColWidth + 48
        const rightEdge = rect.right - 48
        const topEdge = rect.top + 56
        const bottomEdge = rect.bottom - 44

        if (cur.pointerX < leftEdge) {
          vx = -Math.min(16, Math.ceil(((leftEdge - cur.pointerX) / 48) * 14))
        } else if (cur.pointerX > rightEdge) {
          vx = Math.min(16, Math.ceil(((cur.pointerX - rightEdge) / 48) * 14))
        }
        if (cur.pointerY < topEdge) {
          vy = -Math.min(16, Math.ceil(((topEdge - cur.pointerY) / 56) * 14))
        } else if (cur.pointerY > bottomEdge) {
          vy = Math.min(16, Math.ceil(((cur.pointerY - bottomEdge) / 44) * 14))
        }

        if (vx !== 0 || vy !== 0) {
          const prevLeft = scrollEl.scrollLeft
          const prevTop = scrollEl.scrollTop
          scrollEl.scrollLeft += vx
          scrollEl.scrollTop += vy
          if (scrollEl.scrollLeft !== prevLeft || scrollEl.scrollTop !== prevTop) {
            applyDragPointer(cur.pointerX, cur.pointerY)
          }
        }
      }
      rafId = requestAnimationFrame(tickAutoScroll)
    }
    rafId = requestAnimationFrame(tickAutoScroll)

    const prevUserSelect = document.body.style.userSelect
    const prevCursor = document.body.style.cursor
    document.body.style.userSelect = 'none'
    document.body.style.cursor =
      dragRef.current?.mode === 'move' ? 'grabbing' : 'ew-resize'

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', finishDrag, { once: true })
    window.addEventListener('pointercancel', finishDrag, { once: true })

    return () => {
      cancelAnimationFrame(rafId)
      document.body.style.userSelect = prevUserSelect
      document.body.style.cursor = prevCursor
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
    }
  }, [isDragActive, dayWidth, laneColWidth, items, trainingStores, scheduleStore, labels])

  // 空白画布拖拽平移（左右/上下自由浏览时间轴）
  useEffect(() => {
    if (!isPanning) return
    const handlePanMove = (e: PointerEvent) => {
      const pan = panRef.current
      const scrollEl = scrollRef.current
      if (!pan || !scrollEl) return
      scrollEl.scrollLeft = pan.startScrollLeft - (e.clientX - pan.startX)
      scrollEl.scrollTop = pan.startScrollTop - (e.clientY - pan.startY)
    }
    const handlePanEnd = () => {
      panRef.current = null
      setIsPanning(false)
    }
    window.addEventListener('pointermove', handlePanMove)
    window.addEventListener('pointerup', handlePanEnd, { once: true })
    window.addEventListener('pointercancel', handlePanEnd, { once: true })
    return () => {
      window.removeEventListener('pointermove', handlePanMove)
      window.removeEventListener('pointerup', handlePanEnd)
      window.removeEventListener('pointercancel', handlePanEnd)
    }
  }, [isPanning])

  // 外部拖放进入时间轴时，靠近上下左右边缘自动平滑滚动，便于跨泳道/跨日期放置
  useEffect(() => {
    if (!externalDragActive) return
    let rafId = 0
    const tickExternalAutoScroll = () => {
      const ptr = externalPointerRef.current
      const scrollEl = scrollRef.current
      if (ptr && scrollEl) {
        const rect = scrollEl.getBoundingClientRect()
        let vx = 0
        let vy = 0
        const leftEdge = rect.left + laneColWidth + 52
        const rightEdge = rect.right - 56
        const topEdge = rect.top + 78
        const bottomEdge = rect.bottom - 56

        if (ptr.x > rect.left + laneColWidth && ptr.x < leftEdge) {
          vx = -Math.min(18, Math.ceil(((leftEdge - ptr.x) / 52) * 14))
        } else if (ptr.x > rightEdge && ptr.x <= rect.right + 40) {
          vx = Math.min(18, Math.ceil(((ptr.x - rightEdge) / 56) * 14))
        }
        if (ptr.y >= rect.top - 40 && ptr.y < topEdge) {
          vy = -Math.min(18, Math.ceil(((topEdge - ptr.y) / 78) * 15))
        } else if (ptr.y > bottomEdge && ptr.y <= rect.bottom + 40) {
          vy = Math.min(18, Math.ceil(((ptr.y - bottomEdge) / 56) * 15))
        }

        if (vx !== 0) scrollEl.scrollLeft += vx
        if (vy !== 0) scrollEl.scrollTop += vy
      }
      rafId = requestAnimationFrame(tickExternalAutoScroll)
    }
    rafId = requestAnimationFrame(tickExternalAutoScroll)
    return () => cancelAnimationFrame(rafId)
  }, [externalDragActive, laneColWidth])

  // 外部拖放结束时兜底清理预览与自动滚动状态
  useEffect(() => {
    const clearDrop = () => {
      externalPointerRef.current = null
      setExternalDragActive(false)
      setExternalDrop(null)
    }
    window.addEventListener('dragend', clearDrop)
    return () => window.removeEventListener('dragend', clearDrop)
  }, [])

  const openCreateModal = () => {
    const defaultStoreId =
      selectedStoreId ??
      stores.find((s) => !items.some((it) => it.storeId === s.id))?.id ??
      stores[0]?.id ??
      ''
    const defaultTsId = trainingStores[0]?.id ?? 'ts-1'
    const defaultSpanDays = Math.max(1, Math.min(30, Math.round(learningDays || 9)))
    setModal({
      storeId: defaultStoreId,
      trainingStoreId: defaultTsId,
      description: '',
      startDate: todayIso,
      endDate: addDaysISO(todayIso, defaultSpanDays - 1),
      tone: undefined
    })
  }

  const openEditModal = (item: PeixunGanttItem) => {
    setModal({
      id: item.id,
      storeId: item.storeId,
      trainingStoreId: item.trainingStoreId || trainingStores[0]?.id || 'ts-1',
      description: item.description,
      startDate: item.startDate,
      endDate: item.endDate,
      tone: item.tone,
      locked: Boolean(item.locked)
    })
  }

  const modalConflict = useMemo(() => {
    if (!modal) return null
    const start = modal.startDate || todayIso
    const end = modal.endDate && modal.endDate >= start ? modal.endDate : start
    return checkScheduleCapacityConflict({
      trainingStoreId: modal.trainingStoreId,
      startDate: start,
      endDate: end,
      excludeItemId: modal.id,
      items,
      trainingStores
    })
  }, [modal, todayIso, items, trainingStores])

  const handleSaveModal = () => {
    if (!modal) return
    const store = stores.find((s) => s.id === modal.storeId)
    if (!store) {
      toast('请选择筹备中门店', 'warning')
      return
    }
    const storeName = store.name
    const startDate = modal.startDate || todayIso
    const endDate =
      modal.endDate && modal.endDate >= startDate ? modal.endDate : startDate

    const existingForStore =
      !modal.id && modal.storeId
        ? items.find((it) => it.storeId === modal.storeId)
        : undefined
    const targetId = modal.id ?? existingForStore?.id
    const existingItem = targetId
      ? items.find((it) => it.id === targetId)
      : undefined

    const payload = {
      storeId: modal.storeId,
      storeName,
      trainingStoreId: modal.trainingStoreId,
      title: storeName,
      description: modal.description.trim(),
      startDate,
      endDate,
      tone: modal.tone,
      locked: Boolean(modal.locked),
      tags: existingItem?.tags ?? [],
      assignees:
        modal.assignees && modal.assignees.length > 0
          ? modal.assignees
          : (existingItem?.assignees ?? [])
    }

    if (targetId) {
      scheduleStore.updateItem(targetId, payload)
    } else {
      scheduleStore.addItem(payload)
    }

    const conflict = checkScheduleCapacityConflict({
      trainingStoreId: payload.trainingStoreId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      excludeItemId: targetId,
      items,
      trainingStores
    })

    setModal(null)
    requestScrollToDate(payload.startDate, true)

    if (conflict.overloadedDays.length > 0) {
      toast(
        `排期已保存，但有 ${conflict.overloadedDays.length} 天超出${labels.laneNoun}${labels.laneLimitPrefix}（${conflict.capacity} ${labels.capacityUnit}），已在看板标红`,
        'warning',
        3200
      )
    } else {
      toast(`已保存「${storeName}」${labels.scheduleNoun}`, 'success')
    }
  }

  const cleanupTeachingSupportTags = (deletedItem?: PeixunGanttItem | null) => {
    if (
      !deletedItem ||
      scheduleStore !== quyuSupervisorStore ||
      deletedItem.taskKind !== 'teaching'
    ) {
      return
    }
    const laneName = trainingStoreMap.get(deletedItem.trainingStoreId)?.name?.trim()
    const namesToCheck = Array.from(
      new Set(
        [
          ...(deletedItem.assignees ?? []).map((n) => n.trim()),
          laneName ?? ''
        ].filter(Boolean)
      )
    )
    if (namesToCheck.length === 0) return

    const remainingItems = scheduleStore
      .getItems()
      .filter((it) => it.id !== deletedItem.id && it.taskKind === 'teaching')

    const peixunList = peixunScheduleStore.getItems()
    for (const pxItem of peixunList) {
      const sameStore =
        (deletedItem.storeId && pxItem.storeId === deletedItem.storeId) ||
        (deletedItem.storeName && pxItem.storeName === deletedItem.storeName)
      if (!sameStore || !pxItem.tags?.length) continue

      const nextTags = pxItem.tags.filter((tag) => {
        if (!tag.startsWith('带教:')) return true
        const personName = tag.slice(3).trim()
        if (!namesToCheck.includes(personName)) return true
        const stillTeachingSameStore = remainingItems.some((rem) => {
          const remSameStore =
            (pxItem.storeId && rem.storeId === pxItem.storeId) ||
            (pxItem.storeName && rem.storeName === pxItem.storeName)
          if (!remSameStore) return false
          const remLaneName = trainingStoreMap.get(rem.trainingStoreId)?.name?.trim()
          return (
            (rem.assignees ?? []).some((a) => a.trim() === personName) ||
            remLaneName === personName
          )
        })
        return stillTeachingSameStore
      })

      if (nextTags.length !== pxItem.tags.length) {
        peixunScheduleStore.updateItem(pxItem.id, { tags: nextTags })
      }
    }
  }

  const cleanupLinkedQuyuTeachingItems = (deletedItem?: PeixunGanttItem | null) => {
    if (!deletedItem || scheduleStore !== peixunScheduleStore) return
    const cleanId = (deletedItem.storeId ?? '').trim()
    const cleanName = (deletedItem.storeName ?? '').trim()
    if (!cleanId && !cleanName) return
    for (const qItem of quyuSupervisorStore.getItems()) {
      if (qItem.taskKind !== 'teaching') continue
      const sameStore =
        (cleanId && qItem.storeId === cleanId) ||
        (cleanName && (qItem.storeName ?? '').trim() === cleanName)
      if (!sameStore) continue
      const overlaps =
        qItem.startDate <= deletedItem.endDate &&
        deletedItem.startDate <= qItem.endDate
      if (overlaps) {
        quyuSupervisorStore.deleteItem(qItem.id)
      }
    }
  }

  const handleDeleteModal = () => {
    if (!modal?.id) return
    const deletedItem = items.find((it) => it.id === modal.id)
    scheduleStore.deleteItem(modal.id)
    cleanupTeachingSupportTags(deletedItem)
    cleanupLinkedQuyuTeachingItems(deletedItem)
    if (deletedItem?.taskKind === 'special') {
      unassignSpecialTaskScheduleByGanttItemId(deletedItem.id)
    }
    setModal(null)
    toast(`已删除该条${labels.scheduleNoun}`, 'info')
  }

  const handleReleaseToTaskPool = () => {
    if (!modal?.id) return
    const targetItem = items.find((it) => it.id === modal.id)
    const storeObj = stores.find((s) => s.id === modal.storeId)
    const storeName = storeObj?.name || targetItem?.storeName || '该门店'
    const lane = trainingStoreMap.get(modal.trainingStoreId)
    const session = getSession()
    const operatorName = (session?.displayName || lane?.name || '督导').trim()

    scheduleStore.deleteItem(modal.id)
    cleanupTeachingSupportTags(targetItem)
    if (targetItem?.taskKind === 'special') {
      unassignSpecialTaskScheduleByGanttItemId(targetItem.id)
    }
    setModal(null)

    const leaderName = (
      lane?.managerName?.trim() ||
      (storeObj?.regionalManager && storeObj.regionalManager !== '-'
        ? storeObj.regionalManager.trim()
        : '')
    ).trim()

    if (leaderName && leaderName !== operatorName) {
      pushLeadAssignNotification({
        recipientName: leaderName,
        kind: 'lead_assign',
        targetPath: '/dept/quyu',
        caseId: modal.storeId || modal.id,
        customerTitle: storeName,
        note: `${operatorName}已将「${storeName}」放回待分配任务，请重新分配给其他督导`,
        assignedBy: operatorName,
        dept: 'quyu'
      })
      toast(`已将「${storeName}」放回任务列表，并通知 ${leaderName} 重新分配`, 'success')
    } else {
      toast(`已将「${storeName}」放回任务列表，可重新分配给他人`, 'success')
    }
  }

  const handleSubmitAssessment = (
    item: PeixunGanttItem,
    record: Omit<StoreTrainingRecord, 'id' | 'submittedAt'>
  ) => {
    const saved = appendStoreTrainingRecord({
      storeId: item.storeId,
      storeName: item.storeName || item.title,
      record
    })
    if (!saved) {
      toast('未在「全门店管理」匹配到该门店档案，无法归档（请先关联具体门店）', 'warning', 3600)
      return
    }
    scheduleStore.deleteItem(item.id)
    cleanupLinkedQuyuTeachingItems(item)
    setAssessmentItem(null)
    toast(
      `已将「${saved.name}」培训考核归档至「全门店管理 → 门店培训信息」，并移出当前排期表`,
      'success',
      3400
    )
  }

  const isQuyuSupervisorBoard = scheduleStore === quyuSupervisorStore

  const isLockedOpeningItem = (
    item?: Pick<PeixunGanttItem, 'taskKind'> | null
  ): boolean =>
    isQuyuSupervisorBoard &&
    item?.taskKind !== 'inspection' &&
    item?.taskKind !== 'teaching' &&
    item?.taskKind !== 'special'

  const resolveItemToneClass = (
    item: Pick<PeixunGanttItem, 'tone' | 'taskKind'>
  ): string => {
    if (item.tone) return `is-tone-${item.tone}`
    if (isQuyuSupervisorBoard) {
      if (item.taskKind === 'special') return 'is-tone-coral'
      if (item.taskKind === 'inspection') return 'is-tone-emerald'
      if (item.taskKind === 'teaching') return 'is-tone-violet'
      return 'is-tone-sky'
    }
    return 'is-tone-none'
  }

  const resolveItemKindClass = (
    item: Pick<PeixunGanttItem, 'taskKind'>
  ): string => {
    if (!isQuyuSupervisorBoard) return ''
    if (item.taskKind === 'special') return ' is-kind-special'
    if (item.taskKind === 'inspection') return ' is-kind-inspection'
    if (item.taskKind === 'teaching') return ' is-kind-teaching'
    return ' is-kind-opening'
  }

  const resolveKindPillMeta = (
    item: Pick<PeixunGanttItem, 'taskKind'>
  ): { cls: string; label: string } => {
    if (item.taskKind === 'special') return { cls: 'is-special', label: '专项' }
    if (item.taskKind === 'inspection') return { cls: 'is-inspection', label: '巡检' }
    if (item.taskKind === 'teaching') return { cls: 'is-teaching', label: '教学' }
    return { cls: 'is-opening', label: '开店' }
  }

  const startBarDrag = (
    e: React.PointerEvent<HTMLElement>,
    item: PeixunGanttItem,
    mode: DragState['mode'],
    currentTrack: number
  ) => {
    if (readOnly || e.button !== 0) return
    if (isLockedOpeningItem(item) && (mode === 'move' || mode === 'resize-start')) {
      return
    }
    e.stopPropagation()
    e.preventDefault()

    const scrollEl = scrollRef.current
    if (mode === 'move') {
      const nextHeights: Record<string, number> = {}
      const nextTracks: Record<string, number> = {}
      scrollEl
        ?.querySelectorAll<HTMLElement>('[data-training-store-id]')
        .forEach((laneEl) => {
          const id = laneEl.dataset.trainingStoreId
          const canvas = laneEl.querySelector<HTMLElement>('.pxg-lane-canvas')
          if (id && canvas) {
            const h = canvas.getBoundingClientRect().height
            nextHeights[id] = h
            nextTracks[id] = Math.max(
              1,
              Math.round((h - LANE_PAD * 2) / TRACK_HEIGHT)
            )
          }
        })
      dragLaneMinHeightsRef.current = nextHeights
      dragLaneTrackCountsRef.current = nextTracks
    } else {
      dragLaneMinHeightsRef.current = {}
      dragLaneTrackCountsRef.current = {}
    }

    const nextDrag: DragState = {
      id: item.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: scrollEl?.scrollLeft ?? 0,
      startScrollTop: scrollEl?.scrollTop ?? 0,
      pointerX: e.clientX,
      pointerY: e.clientY,
      origStart: item.startDate,
      origEnd: item.endDate,
      origTrainingStoreId: item.trainingStoreId,
      origRow: currentTrack,
      deltaDays: 0,
      targetTrainingStoreId: item.trainingStoreId,
      targetRow: currentTrack,
      moved: false
    }
    dragRef.current = nextDrag
    setDrag(nextDrag)
  }

  const handleTimelinePanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    if (
      target.closest(
        'button, input, select, textarea, a, .pxg-lane-label, .pxg-lane-gutter, .pxg-corner-cell'
      )
    ) {
      return
    }
    const barEl = target.closest('.pxg-bar') as HTMLElement | null
    if (barEl && barEl.dataset.panPass !== '1') {
      return
    }
    const scrollEl = scrollRef.current
    if (!scrollEl) return
    e.preventDefault()
    window.getSelection()?.removeAllRanges()
    panRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: scrollEl.scrollLeft,
      startScrollTop: scrollEl.scrollTop
    }
    setIsPanning(true)
  }

  const draggedLiveItem =
    drag && drag.moved ? liveAllItems.find((it) => it.id === drag.id) ?? null : null
  const draggedTargetTs = draggedLiveItem
    ? trainingStoreMap.get(draggedLiveItem.trainingStoreId)
    : undefined
  const draggedOverload = draggedLiveItem
    ? getItemOverloadInfo(draggedLiveItem, liveLoadMap, trainingStores)
    : null
  const draggedSpanDays = draggedLiveItem
    ? Math.max(1, diffDaysISO(draggedLiveItem.startDate, draggedLiveItem.endDate) + 1)
    : 1

  const timelineDaysWidth = timelineRange.totalDays * dayWidth
  const totalCanvasWidth = laneColWidth + timelineDaysWidth

  const mobileSheetItem = useMemo(
    () => (mobileSheetItemId ? items.find((it) => it.id === mobileSheetItemId) ?? null : null),
    [mobileSheetItemId, items]
  )

  const mobileSheetData = useMemo<GanttBarSheetData | null>(() => {
    if (!mobileSheetItem) return null
    const span = Math.max(1, diffDaysISO(mobileSheetItem.startDate, mobileSheetItem.endDate) + 1)
    const label =
      mobileSheetItem.storeName && mobileSheetItem.storeName !== '通用排期'
        ? mobileSheetItem.storeName
        : mobileSheetItem.title
    const badge = isQuyuSupervisorBoard ? resolveKindPillMeta(mobileSheetItem).label : ''
    const trainees = matchStoreStaffAccounts(
      staffAccounts,
      mobileSheetItem.storeId,
      mobileSheetItem.storeName
    )
      .map((t) => t.name)
      .join('、')
    const overload = getItemOverloadInfo(mobileSheetItem, liveLoadMap, trainingStores)
    const notes = [
      mobileSheetItem.locked ? '已锁定' : '',
      overload.isOverloaded ? `超上限 ${overload.peakCount}/${overload.capacity}` : ''
    ].filter(Boolean)
    return {
      id: mobileSheetItem.id,
      title: label,
      badge,
      avatarText: (badge || label).slice(0, 2),
      rangeText: `${formatShortRange(mobileSheetItem.startDate, mobileSheetItem.endDate)}（${span}天）`,
      description: mobileSheetItem.description,
      traineeText: trainees || undefined,
      metaNote: notes.join(' · ') || undefined,
      locked: Boolean(mobileSheetItem.locked)
    }
  }, [mobileSheetItem, isQuyuSupervisorBoard, staffAccounts, liveLoadMap, trainingStores])

  const content = (
    <div
      className={`pxg-root${isFullscreen ? ' is-fullscreen' : ''}${
        isFullscreen && isCompactViewport ? ' is-mobile-landscape' : ''
      }`}
    >
      {/* 顶部工具栏 */}
      <div className="pxg-topbar">
        <div className="pxg-tabs" role="tablist" aria-label={`${labels.scheduleNoun}视图`}>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'timeline'}
            className={`pxg-tab ${viewMode === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setViewMode('timeline')}
          >
            <Ico name="calendar" size={14} />
            <span>时间轴</span>
            {viewMode === 'timeline' ? (
              <motion.span
                layoutId={`pxg-tab-bar-${labels.laneNoun}`}
                className="pxg-tab-indicator"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'board'}
            className={`pxg-tab ${viewMode === 'board' ? 'is-active' : ''}`}
            onClick={() => setViewMode('board')}
          >
            <Ico name="grid" size={14} />
            <span>看板</span>
            {viewMode === 'board' ? (
              <motion.span
                layoutId={`pxg-tab-bar-${labels.laneNoun}`}
                className="pxg-tab-indicator"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            className={`pxg-tab ${viewMode === 'list' ? 'is-active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <Ico name="clipboard" size={14} />
            <span>列表</span>
            {viewMode === 'list' ? (
              <motion.span
                layoutId={`pxg-tab-bar-${labels.laneNoun}`}
                className="pxg-tab-indicator"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
          </button>
          <span className="pxg-tab-divider" aria-hidden="true" />
          <button
            type="button"
            className={`pxg-tab pxg-fullscreen-btn${isFullscreen ? ' is-fullscreen' : ''}`}
            onClick={toggleFullscreen}
            title={isFullscreen ? '退出全屏（Esc）' : '全屏展示排期表'}
            aria-label={isFullscreen ? '退出全屏' : '全屏展示'}
            aria-pressed={isFullscreen}
          >
            <Ico name={isFullscreen ? 'minimize' : 'maximize'} size={14} />
          </button>
        </div>

        <div className="pxg-topbar-right">
          {isQuyuSupervisorBoard ? (
            <div className="pxg-kind-legend" aria-label="任务类型图例">
              <span className="pxg-kind-legend-item is-opening">
                <i className="pxg-kind-legend-dot" aria-hidden="true" />
                开店
              </span>
              <span className="pxg-kind-legend-item is-inspection">
                <i className="pxg-kind-legend-dot" aria-hidden="true" />
                巡检
              </span>
              <span className="pxg-kind-legend-item is-teaching">
                <i className="pxg-kind-legend-dot" aria-hidden="true" />
                教学
              </span>
            </div>
          ) : null}

          {overloadSummary.overloadedDateCount > 0 && overloadSummary.firstOverloadedDate && (
            <button
              type="button"
              className="pxg-alert-pill"
              onClick={() =>
                requestScrollToDate(overloadSummary.firstOverloadedDate as string, true)
              }
              title="点击定位到首个超上限日期"
            >
              <span>超上限 {overloadSummary.overloadedDateCount} 天</span>
            </button>
          )}

          {selectedStore ? (
            <span className="pxg-scope-badge" title={selectedStore.name}>
              {selectedStore.name} · {liveVisibleItems.length}
            </span>
          ) : null}

          {viewMode === 'timeline' && (
            <>
              <div className="pxg-stepper" role="group" aria-label="月份范围切换">
                <button
                  type="button"
                  className="pxg-step-btn"
                  onClick={() => setAnchorOffsetDays((d) => d - 30)}
                  title="向前查看 30 天"
                >
                  <Ico name="chevron-left" size={13} />
                </button>
                <button
                  type="button"
                  className="pxg-step-btn is-today-btn"
                  onClick={() => {
                    setAnchorOffsetDays(0)
                    requestScrollToDate(todayIso, true)
                  }}
                  title="回到今天"
                >
                  今日
                </button>
                <button
                  type="button"
                  className="pxg-step-btn"
                  onClick={() => setAnchorOffsetDays((d) => d + 30)}
                  title="向后查看 30 天"
                >
                  <Ico name="chevron-right" size={13} />
                </button>
              </div>

              <div className="pxg-zoom-switch" role="group" aria-label="时间粒度">
                <button
                  type="button"
                  className={`pxg-zoom-btn ${zoomMode === 'month' ? 'is-active' : ''}`}
                  onClick={() => setZoomMode('month')}
                >
                  {zoomMode === 'month' ? (
                    <motion.span
                      layoutId={`pxg-zoom-pill-${labels.laneNoun}`}
                      className="pxg-zoom-pill"
                      transition={SPRING_PILL}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="pxg-zoom-label">月览</span>
                </button>
                <button
                  type="button"
                  className={`pxg-zoom-btn ${zoomMode === 'week' ? 'is-active' : ''}`}
                  onClick={() => setZoomMode('week')}
                >
                  {zoomMode === 'week' ? (
                    <motion.span
                      layoutId={`pxg-zoom-pill-${labels.laneNoun}`}
                      className="pxg-zoom-pill"
                      transition={SPRING_PILL}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="pxg-zoom-label">周览</span>
                </button>
              </div>
            </>
          )}

          {!readOnly && canManageLanes ? (
            <button
              type="button"
              className="pxg-tool-btn"
              onClick={() => setTsModalOpen(true)}
              title={`调整${labels.laneNoun}数量、名称及每日带店上限`}
            >
              <Ico name="sliders" size={13} />
              <span>
                {labels.laneNoun} ({trainingStores.length})
              </span>
            </button>
          ) : null}

          {!readOnly ? (
            <button
              type="button"
              className="pxg-tool-btn is-primary"
              onClick={openCreateModal}
            >
              <Ico name="plus" size={13} />
              <span>新增排期</span>
            </button>
          ) : (
            <span className="pxg-readonly-pill">
              <Ico name="lock" size={12} />
              <span>我的排期 · 只读</span>
            </span>
          )}
        </div>
      </div>

      {/* 泳道时间轴视图（默认至少 75 天视野） */}
      {viewMode === 'timeline' && (
        <div
          className={`pxg-timeline-scroll${isPanning ? ' is-panning' : ''}`}
          ref={scrollRef}
          onPointerDown={handleTimelinePanStart}
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement
            if (target.closest('.pxg-bar, button, input, select, textarea, a')) return
            if (onTimelineDoubleClick) {
              onTimelineDoubleClick()
              return
            }
            setAnchorOffsetDays(0)
            requestScrollToDate(todayIso, true)
          }}
          onDragOver={(e) => {
            const types = Array.from(e.dataTransfer.types)
            const isInspectionDrag = types.includes('application/x-peixun-inspection')
            const isIdleStaffDrag = types.includes('application/x-quyu-idle-staff')
            const isStoreDrag = types.includes('application/x-peixun-store')
            if (isIdleStaffDrag) {
              if (readOnly) return
            } else if ((readOnly && !isInspectionDrag) || !isStoreDrag) {
              return
            }
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
            externalPointerRef.current = { x: e.clientX, y: e.clientY }
            if (!externalDragActive) setExternalDragActive(true)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              externalPointerRef.current = null
              setExternalDragActive(false)
              setExternalDrop(null)
            }
          }}
          onDrop={() => {
            externalPointerRef.current = null
            setExternalDragActive(false)
          }}
        >
          <div
            className="pxg-timeline-inner"
            style={{ width: `${totalCanvasWidth}px` }}
          >
            {/* 吸顶双层日期表头：月份行 + 日期行 */}
            <div className="pxg-sticky-head">
              <div
                className="pxg-corner-cell"
                style={{ width: `${laneColWidth}px` }}
                title={`${labels.laneNoun} / 日期`}
              >
                <span className="pxg-corner-top">日期</span>
                <span className="pxg-corner-bottom">{labels.laneNoun}</span>
              </div>

              <div
                className="pxg-calendar-head"
                style={{ width: `${timelineDaysWidth}px` }}
              >
                <div className="pxg-months-row">
                  {timelineRange.monthGroups.map((mg) => {
                    const cellWidth = mg.spanDays * dayWidth
                    const isCompact = cellWidth < 82
                    return (
                      <div
                        key={mg.key}
                        className={`pxg-month-cell${isCompact ? ' is-compact' : ''}`}
                        style={{ width: `${cellWidth}px` }}
                        title={mg.label}
                      >
                        <span>{isCompact ? mg.shortLabel : mg.label}</span>
                      </div>
                    )
                  })}
                </div>

                <div className="pxg-days-header">
                  {timelineRange.days.map((day) => {
                    const isOverDay = overloadSummary.overloadedDateSet.has(day.iso)
                    return (
                      <div
                        key={day.iso}
                        className={`pxg-day-cell${day.isToday ? ' is-today' : ''}${
                          day.isWeekend ? ' is-weekend' : ''
                        }${day.isFirstOfMonth ? ' is-month-start' : ''}${
                          isOverDay ? ' is-overload-day' : ''
                        }`}
                        style={{ width: `${dayWidth}px` }}
                        title={
                          isOverDay
                            ? `${day.iso} 存在超过${labels.laneNoun}${labels.laneLimitPrefix}的排期`
                            : day.iso
                        }
                      >
                        <span className="pxg-day-pill">
                          <span className="pxg-day-weekday">{day.weekdayShort}</span>
                          <span className="pxg-day-num">{day.dayNum}</span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 按培训门店分组的泳道 */}
            <div className="pxg-lanes-wrap">
              {trainingStores.length === 0 ? (
                <div className="pxg-empty" style={{ margin: 16 }}>
                  <Ico name="calendar" size={22} />
                  <span>
                    {readOnly
                      ? '暂无分配给本人的区域督导档案或排期'
                      : `当前管辖范围内暂无${labels.laneNoun}，请先点击右上角添加`}
                  </span>
                </div>
              ) : (
                displayedLanes.map((ts, laneIdx) => {
                const fallbackId = trainingStores[0]?.id
                const laneItems = liveAllItems
                  .filter(
                    (it) =>
                      (it.trainingStoreId === ts.id ||
                        (!trainingStoreMap.has(it.trainingStoreId) && ts.id === fallbackId)) &&
                      (it.id === drag?.id ||
                        (it.endDate >= timelineRange.startIso &&
                          it.startDate <= timelineRange.endIso))
                  )
                  .sort((a, b) => a.startDate.localeCompare(b.startDate))
                const laneDayMap = liveLoadMap.get(ts.id) ?? new Map<string, number>()
                const lanePeak = overloadSummary.lanePeakMap.get(ts.id) ?? 0
                const laneIsOverloaded = lanePeak > ts.capacity
                const { placements, trackCount } = packItemsIntoTracks(laneItems)
                const externalExtraHeight =
                  externalDrop?.trainingStoreId === ts.id
                    ? (externalDrop.row + 1) * TRACK_HEIGHT + LANE_PAD * 2
                    : 0
                const canvasHeight = Math.max(
                  TRACK_HEIGHT + LANE_PAD * 2,
                  trackCount * TRACK_HEIGHT + LANE_PAD * 2,
                  externalExtraHeight,
                  dragLaneMinHeightsRef.current[ts.id] ?? 0
                )
                const isDropTarget =
                  (drag?.mode === 'move' &&
                    drag.moved &&
                    drag.targetTrainingStoreId === ts.id) ||
                  externalDrop?.trainingStoreId === ts.id

                const resolveDropDayIdx = (clientX: number, laneEl: HTMLElement): number => {
                  const canvasEl = laneEl.querySelector<HTMLElement>('.pxg-lane-canvas')
                  const left = canvasEl
                    ? canvasEl.getBoundingClientRect().left
                    : laneEl.getBoundingClientRect().left + laneColWidth
                  const raw = Math.floor((clientX - left) / dayWidth)
                  return Math.max(0, Math.min(timelineRange.totalDays - 1, raw))
                }

                const resolveDropRow = (clientY: number, laneEl: HTMLElement): number => {
                  const canvasEl = laneEl.querySelector<HTMLElement>('.pxg-lane-canvas')
                  if (!canvasEl) return 0
                  const rect = canvasEl.getBoundingClientRect()
                  const relY = clientY - rect.top - LANE_PAD
                  const maxRow = Math.max(0, trackCount)
                  return Math.max(0, Math.min(maxRow, Math.floor(relY / TRACK_HEIGHT)))
                }

                const isFocusedLane = focusedLaneId === ts.id
                return (
                  <section
                    key={ts.id}
                    data-training-store-id={ts.id}
                    className={`pxg-lane${
                      laneIdx % 2 === 1 ? ' is-lane-odd' : ''
                    }${isFocusedLane ? ' is-lane-focused' : ''}${
                      laneIsOverloaded ? ' is-lane-overload' : ''
                    }${isDropTarget ? ' is-drop-target' : ''}`}
                    onPointerDown={() => setFocusedLaneId(ts.id)}
                    onDragOver={(e) => {
                      const types = Array.from(e.dataTransfer.types)
                      const isInspectionDrag = types.includes('application/x-peixun-inspection')
                      const isIdleStaffDrag = types.includes('application/x-quyu-idle-staff')
                      const isStoreDrag = types.includes('application/x-peixun-store')
                      if (isIdleStaffDrag) {
                        if (readOnly) return
                      } else if ((readOnly && !isInspectionDrag) || !isStoreDrag) {
                        return
                      }
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      externalPointerRef.current = { x: e.clientX, y: e.clientY }
                      if (!externalDragActive) setExternalDragActive(true)
                      const dayIdx = resolveDropDayIdx(e.clientX, e.currentTarget)
                      const row = resolveDropRow(e.clientY, e.currentTarget)
                      const dateIso =
                        timelineRange.days[dayIdx]?.iso ?? timelineRange.startIso
                      const previewSpan = isIdleStaffDrag ? 3 : isInspectionDrag ? 1 : 7
                      const previewText = isIdleStaffDrag
                        ? '松手安排排期'
                        : isInspectionDrag
                          ? '松手排入巡检'
                          : '松手排入此位置'
                      setExternalDrop((prev) => {
                        if (
                          prev &&
                          prev.trainingStoreId === ts.id &&
                          prev.dayIdx === dayIdx &&
                          prev.row === row &&
                          prev.spanDays === previewSpan &&
                          prev.storeName === previewText
                        ) {
                          return prev
                        }
                        return {
                          trainingStoreId: ts.id,
                          dateIso,
                          dayIdx,
                          row,
                          spanDays: previewSpan,
                          storeName: previewText
                        }
                      })
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setExternalDrop((prev) =>
                          prev?.trainingStoreId === ts.id ? null : prev
                        )
                      }
                    }}
                    onDrop={(e) => {
                      const idleStaffRaw = e.dataTransfer.getData('application/x-quyu-idle-staff')
                      if (idleStaffRaw) {
                        if (readOnly) return
                        e.preventDefault()
                        externalPointerRef.current = null
                        setExternalDragActive(false)
                        setExternalDrop(null)
                        try {
                          const staffPayload = JSON.parse(idleStaffRaw) as {
                            name?: string
                            dept?: 'quyu' | 'peixun'
                            deptLabel?: string
                            laneId?: string
                          }
                          if (!staffPayload.name) return
                          const dayIdx = resolveDropDayIdx(e.clientX, e.currentTarget)
                          const startDate =
                            timelineRange.days[dayIdx]?.iso ?? timelineRange.startIso
                          const matchedLane =
                            staffPayload.dept === 'quyu' && staffPayload.laneId
                              ? trainingStores.find((lane) => lane.id === staffPayload.laneId)
                              : undefined
                          const targetLaneId = matchedLane?.id ?? ts.id
                          const defaultStoreId =
                            selectedStoreId ??
                            stores.find((s) => !items.some((it) => it.storeId === s.id))?.id ??
                            stores[0]?.id ??
                            ''
                          setModal({
                            storeId: defaultStoreId,
                            trainingStoreId: targetLaneId,
                            description:
                              staffPayload.dept === 'peixun'
                                ? `培训部支援：${staffPayload.name}`
                                : '',
                            startDate,
                            endDate: addDaysISO(startDate, 2),
                            tone: staffPayload.dept === 'peixun' ? 'violet' : undefined,
                            assignees: [staffPayload.name]
                          })
                        } catch {
                          // ignore malformed drag payload
                        }
                        return
                      }

                      const raw = e.dataTransfer.getData('application/x-peixun-store')
                      if (!raw) return
                      const isInspectionDrag =
                        e.dataTransfer.getData('application/x-peixun-inspection') === '1'
                      if (readOnly && !isInspectionDrag) return
                      e.preventDefault()
                      externalPointerRef.current = null
                      setExternalDragActive(false)
                      setExternalDrop(null)
                      try {
                        const payload = JSON.parse(raw) as {
                          storeId?: string
                          storeName?: string
                          primaryItemId?: string | null
                          spanDays?: number
                          taskKind?: 'opening' | 'inspection' | 'special'
                          rectifyTaskId?: string
                          reportId?: string
                          description?: string
                        }
                        if (!payload.storeId || !payload.storeName) return
                        const isSpecial = payload.taskKind === 'special'
                        const isInspection = payload.taskKind === 'inspection' || isInspectionDrag
                        if (readOnly && !isInspection && !isSpecial) return
                        const dayIdx = resolveDropDayIdx(e.clientX, e.currentTarget)
                        const row = resolveDropRow(e.clientY, e.currentTarget)
                        const startDate =
                          timelineRange.days[dayIdx]?.iso ?? timelineRange.startIso
                        const span = Math.max(
                          1,
                          payload.spanDays ?? (isInspection || isSpecial ? 1 : 7)
                        )
                        const endDate = addDaysISO(startDate, span - 1)
                        const saved = scheduleStore.upsertStoreSchedule({
                          itemId: payload.primaryItemId || undefined,
                          storeId: payload.storeId,
                          storeName: payload.storeName,
                          trainingStoreId: ts.id,
                          startDate,
                          endDate,
                          row,
                          ...(isSpecial
                            ? {
                                title: `专项 · ${payload.storeName}`,
                                description: payload.description || '超期未整改专项巡检',
                                tone: 'coral' as const,
                                tags: ['专项巡检'],
                                assignees: [ts.name.slice(0, 2) || '督导'],
                                taskKind: 'special' as const,
                                rectifyTaskId: payload.rectifyTaskId,
                                reportId: payload.reportId
                              }
                            : isInspection
                              ? {
                                  title: `巡检 · ${payload.storeName}`,
                                  description: '例行门店巡检任务',
                                  tone: 'emerald' as const,
                                  tags: ['巡检'],
                                  assignees: [ts.name.slice(0, 2) || '督导'],
                                  taskKind: 'inspection' as const
                                }
                              : {})
                        })
                        if (isSpecial && payload.rectifyTaskId) {
                          assignSpecialTaskSchedule(payload.rectifyTaskId, {
                            laneId: ts.id,
                            supervisorName: ts.name,
                            date: saved.startDate,
                            ganttItemId: saved.id
                          })
                        }
                        const conflict = checkScheduleCapacityConflict({
                          trainingStoreId: ts.id,
                          startDate: saved.startDate,
                          endDate: saved.endDate,
                          excludeItemId: saved.id,
                          items,
                          trainingStores
                        })
                        const rangeStr = formatShortRange(saved.startDate, saved.endDate)
                        if (conflict.overloadedDays.length > 0) {
                          toast(
                            `已将「${payload.storeName}」排入「${ts.name}」（${rangeStr}），有 ${conflict.overloadedDays.length} 天超出${labels.laneLimitPrefix}（${conflict.maxCount}/${conflict.capacity} ${labels.capacityUnit}）`,
                            'warning'
                          )
                        } else {
                          toast(
                            `已将「${payload.storeName}」排入「${ts.name}」（${rangeStr}）`,
                            'success'
                          )
                        }
                      } catch {
                        /* ignore malformed drop payload */
                      }
                    }}
                  >
                    {/* 左侧带训门店信息列（通高居中展示，不重复显示排期条数） */}
                    <div
                      className="pxg-lane-label"
                      style={{ width: `${laneColWidth}px` }}
                    >
                      <div className="pxg-lane-title-row">
                        <span className="pxg-lane-name" title={ts.name}>
                          {ts.name}
                        </span>
                      </div>
                      {(showLaneManager && ts.managerName) || laneIsOverloaded ? (
                        <div className="pxg-lane-badges">
                          {showLaneManager && ts.managerName ? (
                            <span
                              className="pxg-lane-mgr-badge"
                              title={`归属区域管理：${ts.managerName}`}
                            >
                              {ts.managerName}组
                            </span>
                          ) : null}
                          {laneIsOverloaded ? (
                            <span
                              className="pxg-lane-over-badge"
                              title={`超限 ${lanePeak}/${ts.capacity}`}
                            >
                              超{lanePeak}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* 右侧：日占用率条 + 甘特轨道画布 */}
                    <div className="pxg-lane-main">
                      <div
                        className="pxg-lane-load-cells"
                        style={{ width: `${timelineDaysWidth}px` }}
                      >
                        {timelineRange.days.map((day) => {
                          const count = laneDayMap.get(day.iso) ?? 0
                          const isOver = count > ts.capacity
                          const isFull = count > 0 && count === ts.capacity
                          return (
                            <div
                              key={day.iso}
                              className={`pxg-lane-load-cell${
                                isOver ? ' is-overload' : isFull ? ' is-full' : ''
                              }${day.isWeekend ? ' is-weekend' : ''}${
                                day.isFirstOfMonth ? ' is-month-start' : ''
                              }`}
                              style={{ width: `${dayWidth}px` }}
                              title={
                                isOver
                                  ? `${ts.name} · ${day.iso}：已排 ${count} ${labels.capacityUnit}，超出${labels.laneLimitPrefix} ${ts.capacity} ${labels.capacityUnit}！`
                                  : `${ts.name} · ${day.iso}：已排 ${count}/${ts.capacity} ${labels.capacityUnit}`
                              }
                            >
                              {count > 0 ? `${count}/${ts.capacity}` : ''}
                            </div>
                          )
                        })}
                      </div>

                      <div
                        className="pxg-lane-canvas"
                        style={{
                          width: `${timelineDaysWidth}px`,
                          height: `${canvasHeight}px`,
                          minHeight: dragLaneMinHeightsRef.current[ts.id]
                            ? `${dragLaneMinHeightsRef.current[ts.id]}px`
                            : undefined
                        }}
                      >
                        {/* 网格列：含周末浅底与超上限日期列标红 */}
                        <div className="pxg-grid-cols" aria-hidden="true">
                          {timelineRange.days.map((day) => {
                            const count = laneDayMap.get(day.iso) ?? 0
                            const isOver = count > ts.capacity
                            return (
                              <div
                                key={day.iso}
                                className={`pxg-grid-col${
                                  day.isWeekend ? ' is-weekend' : ''
                                }${day.isFirstOfMonth ? ' is-month-start' : ''}${
                                  isOver ? ' is-overload-col' : ''
                                }`}
                                style={{ width: `${dayWidth}px` }}
                              />
                            )
                          })}
                        </div>

                        {/* 今日竖线 */}
                        {timelineRange.todayIndex >= 0 &&
                          timelineRange.todayIndex < timelineRange.totalDays && (
                            <div
                              className="pxg-today-line"
                              style={{
                                left: `${(timelineRange.todayIndex + 0.5) * dayWidth}px`
                              }}
                              aria-hidden="true"
                            />
                          )}

                        {/* 外部拖入门店的落点预览条 */}
                        {externalDrop?.trainingStoreId === ts.id && (
                          <div
                            className="pxg-drop-ghost"
                            style={{
                              left: `${externalDrop.dayIdx * dayWidth + 4}px`,
                              width: `${Math.max(
                                dayWidth * 1.4,
                                externalDrop.spanDays * dayWidth - 8
                              )}px`,
                              top: `${LANE_PAD + externalDrop.row * TRACK_HEIGHT}px`,
                              height: `${TRACK_HEIGHT - 8}px`
                            }}
                            aria-hidden="true"
                          >
                            <span>{externalDrop.storeName}</span>
                            <span className="pxg-drop-ghost-date">
                              {formatShortRange(
                                externalDrop.dateIso,
                                addDaysISO(externalDrop.dateIso, externalDrop.spanDays - 1)
                              )}
                            </span>
                          </div>
                        )}

                        {/* 排期条 */}
                        {placements.map(({ item, track }) => {
                          const isDragging = drag?.id === item.id
                          const startIdx = diffDaysISO(
                            timelineRange.startIso,
                            item.startDate
                          )
                          const spanDays = Math.max(
                            1,
                            diffDaysISO(item.startDate, item.endDate) + 1
                          )
                          const leftPx = startIdx * dayWidth + 4
                          const widthPx = Math.max(
                            dayWidth * 1.4,
                            spanDays * dayWidth - 8
                          )
                          const topPx = LANE_PAD + track * TRACK_HEIGHT
                          const overload = getItemOverloadInfo(
                            item,
                            liveLoadMap,
                            trainingStores
                          )

                          const labelText =
                            item.storeName && item.storeName !== '通用排期'
                              ? item.storeName
                              : item.title
                          const rangeText = `${formatShortRange(
                            item.startDate,
                            item.endDate
                          )} (${spanDays}天)`
                          const itemTrainees = matchStoreStaffAccounts(
                            staffAccounts,
                            item.storeId,
                            item.storeName
                          )
                          const traineeInline = itemTrainees.map((t) => t.name).join('、')
                          const matchedCheckIn = isQuyuSupervisorBoard
                            ? findMatchedCheckInForSchedule(
                                item,
                                inspections,
                                patrolCheckIns,
                                patrolReports,
                                patrolVisits
                              )
                            : null
                          const isDone = Boolean(item.completed || matchedCheckIn)
                          const isLockedOpening = isLockedOpeningItem(item)
                          const isItemLocked = Boolean(item.locked)
                          const isDragBlocked = isLockedOpening || isItemLocked
                          const toneClass = resolveItemToneClass(item)
                          const kindClass = resolveItemKindClass(item)
                          const visibleTags = (item.tags ?? []).filter(
                            (tag) =>
                              !isQuyuSupervisorBoard ||
                              (tag !== '巡检' && tag !== '开店' && tag !== '教学')
                          )
                          const kindPill = resolveKindPillMeta(item)

                          const isFlashingStore = Boolean(
                            flashState && item.storeId === flashState.storeId
                          )
                          // 宽度不足以完整显示超过 2 个字的门店名（或 ≤ 1 天单格条）时统一走窄条形态，仅居中展示类型胶囊
                          const isNarrowBar =
                            spanDays <= 1 ||
                            widthPx < (isQuyuSupervisorBoard ? 112 : 84)
                          const isCompactBar = !isNarrowBar && widthPx < 156
                          return (
                            <div
                              key={item.id}
                              data-pan-pass={readOnly || isDragBlocked ? '1' : undefined}
                              className={`pxg-bar ${toneClass}${kindClass}${
                                isDragging ? ' is-dragging' : ''
                              }${isDone ? ' is-completed' : ''}${
                                isItemLocked ? ' is-locked' : ''
                              }${
                                overload.isOverloaded ? ' is-over-capacity' : ''
                              }${isFlashingStore ? ' is-store-flash' : ''}${
                                isNarrowBar ? ' is-narrow' : isCompactBar ? ' is-compact' : ''
                              }`}
                              style={{
                                left: `${leftPx}px`,
                                width: `${widthPx}px`,
                                top: `${topPx}px`,
                                height: `${TRACK_HEIGHT - 10}px`
                              }}
                              onPointerEnter={(e) => {
                                // 触摸屏不触发悬停浮卡，改为点击直接打开详情弹窗
                                if (e.pointerType === 'touch') return
                                const rect = e.currentTarget.getBoundingClientRect()
                                if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
                                const badgeText = isQuyuSupervisorBoard ? kindPill.label : ''
                                const avatarSrc = (badgeText || labelText).slice(0, 2)
                                const noteParts = [
                                  isItemLocked ? '已锁定' : '',
                                  overload.isOverloaded
                                    ? `超上限 ${overload.peakCount}/${overload.capacity}`
                                    : ''
                                ].filter(Boolean)
                                hoverTimerRef.current = setTimeout(() => {
                                  setHoverPreview({
                                    rect,
                                    title: labelText,
                                    badge: badgeText,
                                    avatarText: avatarSrc,
                                    rangeText,
                                    description: item.description,
                                    traineeText: traineeInline,
                                    metaNote: noteParts.join(' · ')
                                  })
                                }, 140)
                              }}
                              onPointerLeave={() => {
                                if (hoverTimerRef.current) {
                                  clearTimeout(hoverTimerRef.current)
                                  hoverTimerRef.current = null
                                }
                                setHoverPreview(null)
                              }}
                              onPointerDown={(e) => {
                                if (hoverTimerRef.current) {
                                  clearTimeout(hoverTimerRef.current)
                                  hoverTimerRef.current = null
                                }
                                setHoverPreview(null)
                                if (
                                  readOnly ||
                                  isDragBlocked ||
                                  (e.target as HTMLElement).closest('button')
                                ) {
                                  return
                                }
                                startBarDrag(e, item, 'move', track)
                              }}
                              onClick={(e) => {
                                if ((e.target as HTMLElement).closest('button')) return
                                if (suppressClickRef.current) {
                                  suppressClickRef.current = false
                                  return
                                }
                                if (isCompactViewport) {
                                  setMobileSheetItemId(item.id)
                                } else if (isNarrowBar) {
                                  openEditModal(item)
                                }
                              }}
                            >
                              {!readOnly && !isDragBlocked ? (
                                <div
                                  className="pxg-bar-resize is-start"
                                  title="左右拖拽调整开始日期"
                                  onPointerDown={(e) =>
                                    startBarDrag(e, item, 'resize-start', track)
                                  }
                                />
                              ) : null}

                              <span className="pxg-bar-accent" aria-hidden="true" />
                              {isFlashingStore && flashState ? (
                                <span
                                  key={`bar-flash-${flashState.seq}`}
                                  className="pxg-marquee-flash"
                                  aria-hidden="true"
                                />
                              ) : null}

                              <div className="pxg-bar-body">
                                <div className="pxg-bar-title-row">
                                  {isQuyuSupervisorBoard ? (
                                    <span className={`pxg-kind-pill ${kindPill.cls}`}>
                                      {kindPill.label}
                                    </span>
                                  ) : null}
                                  <MarqueeBarTitle text={labelText} disabled={isNarrowBar} />
                                  {item.tone ? (
                                    <Ico
                                      name="flag"
                                      size={12}
                                      className={`pxg-bar-flag-ico is-${item.tone}`}
                                    />
                                  ) : null}
                                  {visibleTags.slice(0, 2).map((tag) => (
                                    <span key={tag} className="pxg-bar-tag">
                                      {tag}
                                    </span>
                                  ))}
                                  {visibleTags.length > 2 && (
                                    <span className="pxg-bar-tag">
                                      +{visibleTags.length - 2}
                                    </span>
                                  )}
                                  {overload.isOverloaded && (
                                    <span className="pxg-overload-badge">
                                      超限 {overload.peakCount}/{overload.capacity}
                                    </span>
                                  )}
                                </div>
                                {traineeInline ||
                                (zoomMode === 'week' && item.description) ? (
                                  <div className="pxg-bar-desc">
                                    {traineeInline}
                                    {traineeInline &&
                                    zoomMode === 'week' &&
                                    item.description
                                      ? ' · '
                                      : ''}
                                    {zoomMode === 'week' && item.description
                                      ? item.description
                                      : ''}
                                  </div>
                                ) : null}
                              </div>

                              {!readOnly ? (
                                <button
                                  type="button"
                                  className={`pxg-bar-lock-corner${isItemLocked ? ' is-locked-active' : ''}`}
                                  title={isItemLocked ? '点击解锁该排期' : '点击锁定该排期（防误拖）'}
                                  aria-label={isItemLocked ? '解锁排期' : '锁定排期'}
                                  aria-pressed={isItemLocked}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    const nextLocked = !isItemLocked
                                    scheduleStore.updateItem(item.id, { locked: nextLocked })
                                    toast(
                                      nextLocked
                                        ? '已锁定该排期，禁止拖拽或拉伸改期'
                                        : '已解锁该排期，可自由拖拽调整',
                                      'info'
                                    )
                                  }}
                                >
                                  <AnimatedLockIcon locked={isItemLocked} size={11} />
                                </button>
                              ) : null}

                              <button
                                type="button"
                                className="pxg-bar-more"
                                title={readOnly ? '查看排期详情' : '编辑排期'}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openEditModal(item)
                                }}
                              >
                                <Ico name="more" size={13} />
                              </button>

                              {!readOnly && !isItemLocked ? (
                                <div
                                  className="pxg-bar-resize is-end"
                                  title="左右拖拽调整结束日期"
                                  onPointerDown={(e) =>
                                    startBarDrag(e, item, 'resize-end', track)
                                  }
                                />
                              ) : null}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </section>
                )
              })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 看板视图（按培训门店分列，始终展示全部已安排门店） */}
      {viewMode === 'board' && (
        <div className="pxg-board-wrap">
          {displayedLanes.map((ts) => {
            const fallbackId = displayedLanes[0]?.id
            const group = sortedAllItems.filter(
              (it) =>
                it.trainingStoreId === ts.id ||
                (!trainingStoreMap.has(it.trainingStoreId) && ts.id === fallbackId)
            )
            const lanePeak = overloadSummary.lanePeakMap.get(ts.id) ?? 0
            const laneOver = lanePeak > ts.capacity

            return (
              <div
                key={ts.id}
                className={`pxg-board-col${laneOver ? ' is-lane-overload' : ''}`}
              >
                <div className="pxg-board-col-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span>{ts.name}</span>
                    {showLaneManager && ts.managerName ? (
                      <span className="pxg-lane-mgr-badge">{ts.managerName}组</span>
                    ) : null}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {laneOver && (
                      <span className="pxg-overload-badge">
                        超限 {lanePeak}/{ts.capacity}
                      </span>
                    )}
                    <span className="pxg-board-count">
                      上限 {ts.capacity} · {group.length}
                    </span>
                  </span>
                </div>

                {group.length === 0 ? (
                  <div className="pxg-board-empty">暂无排期</div>
                ) : (
                  group.map((item) => {
                    const overload = getItemOverloadInfo(
                      item,
                      liveLoadMap,
                      trainingStores
                    )
                    const cardTrainees = matchStoreStaffAccounts(
                      staffAccounts,
                      item.storeId,
                      item.storeName
                    )
                    const cardToneClass = resolveItemToneClass(item)
                    const cardKindClass = resolveItemKindClass(item)
                    const isFlashingCard = Boolean(
                      flashState && item.storeId === flashState.storeId
                    )
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`pxg-board-card ${cardToneClass}${cardKindClass}${
                          overload.isOverloaded ? ' is-over-capacity' : ''
                        }${isFlashingCard ? ' is-store-flash' : ''}`}
                        onClick={() => openEditModal(item)}
                      >
                        {isFlashingCard && flashState ? (
                          <span
                            key={`board-flash-${flashState.seq}`}
                            className="pxg-marquee-flash"
                            aria-hidden="true"
                          />
                        ) : null}
                        <div className="pxg-board-card-top">
                          {isQuyuSupervisorBoard ? (
                            <span className={`pxg-kind-pill ${resolveKindPillMeta(item).cls}`}>
                              {resolveKindPillMeta(item).label}
                            </span>
                          ) : null}
                          <span className="pxg-bar-title" style={{ fontSize: 12.5 }}>
                            {item.storeName || item.title}
                          </span>
                          {item.tone ? (
                            <Ico
                              name="flag"
                              size={12}
                              className={`pxg-bar-flag-ico is-${item.tone}`}
                            />
                          ) : null}
                          {overload.isOverloaded && (
                            <span className="pxg-overload-badge">超上限</span>
                          )}
                        </div>
                        {cardTrainees.length > 0 && (
                          <div className="pxg-bar-desc">
                            培训人员：{cardTrainees.map((t) => `${t.name}(${t.role})`).join('、')}
                          </div>
                        )}
                        {item.description && (
                          <div className="pxg-bar-desc">{item.description}</div>
                        )}
                        <div className="pxg-board-card-foot">
                          <span className="pxg-list-date">
                            {formatShortRange(item.startDate, item.endDate)}
                          </span>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 列表视图 */}
      {viewMode === 'list' && (
        <div className="pxg-list-wrap">
          {sortedAllItems.length === 0 ? (
            <div className="pxg-empty">
              <Ico name="calendar" size={24} />
              <span>
                {readOnly
                  ? '暂未收到区域管理指派的督导排期'
                  : `暂无排期，可在左侧门店窗口点击「${labels.assignBtnLabel}」或右上角「新增排期」`}
              </span>
            </div>
          ) : (
            sortedAllItems.map((item) => {
              const ts = trainingStoreMap.get(item.trainingStoreId) ?? trainingStores[0]
              const overload = getItemOverloadInfo(item, liveLoadMap, trainingStores)
              const listTrainees = matchStoreStaffAccounts(
                staffAccounts,
                item.storeId,
                item.storeName
              )
              const listToneClass = resolveItemToneClass(item)
              const listKindClass = resolveItemKindClass(item)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`pxg-list-row ${listToneClass}${listKindClass}${
                    overload.isOverloaded ? ' is-over-capacity' : ''
                  }`}
                  onClick={() => openEditModal(item)}
                >
                  <span className="pxg-list-ts-tag">{ts?.name ?? labels.laneNoun}</span>
                  <div className="pxg-bar-body">
                    <div className="pxg-bar-title-row">
                      {isQuyuSupervisorBoard ? (
                        <span className={`pxg-kind-pill ${resolveKindPillMeta(item).cls}`}>
                          {resolveKindPillMeta(item).label}
                        </span>
                      ) : null}
                      <span className="pxg-bar-title">
                        {item.storeName || item.title}
                      </span>
                      {item.tone ? (
                        <Ico
                          name="flag"
                          size={12}
                          className={`pxg-bar-flag-ico is-${item.tone}`}
                        />
                      ) : null}
                      {overload.isOverloaded && (
                        <span className="pxg-overload-badge">
                          超上限 {overload.peakCount}/{overload.capacity}
                        </span>
                      )}
                    </div>
                    {listTrainees.length > 0 && (
                      <div className="pxg-bar-desc">
                        培训人员：{listTrainees.map((t) => `${t.name}(${t.role})`).join('、')}
                      </div>
                    )}
                    {item.description && (
                      <div className="pxg-bar-desc">{item.description}</div>
                    )}
                  </div>
                  <span className="pxg-list-date">
                    {formatShortRange(item.startDate, item.endDate)}
                  </span>
                </button>
              )
            })
          )}
        </div>
      )}

      {/* 新增 / 编辑排期弹窗 */}
      <AnimatePresence>
        {modal
          ? (() => {
              const modalStoreName =
                stores.find((s) => s.id === modal.storeId)?.name ??
                items.find((it) => it.id === modal.id)?.storeName ??
                ''
              const modalVisits =
                isQuyuSupervisorBoard && modal.id
                  ? findMatchedVisitsForSchedule(
                      {
                        storeId: modal.storeId,
                        storeName: modalStoreName,
                        startDate: modal.startDate
                      },
                      inspections,
                      patrolCheckIns,
                      patrolReports,
                      patrolVisits
                    )
                  : []

              return (
                <motion.div
                  key="pxg-edit-backdrop"
                  {...BACKDROP_VARIANTS}
                  transition={BACKDROP_TRANSITION}
                  className="pxg-modal-backdrop"
                  role="dialog"
                  aria-modal="true"
                  aria-label={modal.id ? labels.editScheduleTitle : labels.newScheduleTitle}
                  onClick={() => setModal(null)}
                >
                  <motion.div
                    key="pxg-edit-card"
                    {...MODAL_VARIANTS}
                    transition={SPRING_PANEL}
                    className="pxg-modal pxg-modal--tray"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="pxg-modal-head">
                      <span className="pxg-modal-title">
                        {readOnly
                          ? `查看${labels.scheduleNoun}详情`
                          : modal.id
                            ? labels.editScheduleTitle
                            : labels.newScheduleTitle}
                      </span>
                      <div className="pxg-modal-head-right">
                        {!readOnly && modal.id ? (
                          <button
                            type="button"
                            className={`pxg-modal-lock-btn${modal.locked ? ' is-locked-active' : ''}`}
                            onClick={() => {
                              const nextLocked = !modal.locked
                              scheduleStore.updateItem(modal.id!, { locked: nextLocked })
                              setModal({ ...modal, locked: nextLocked })
                              toast(
                                nextLocked
                                  ? '已锁定该排期，禁止在时间轴拖拽或拉伸改期'
                                  : '已解锁该排期，可自由拖拽调整',
                                'info'
                              )
                            }}
                          >
                            <Ico name="lock" size={11} />
                            <span>{modal.locked ? '已锁定' : '锁定'}</span>
                          </button>
                        ) : null}
                        {isQuyuSupervisorBoard && modal.id ? (
                          modalVisits.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setVisitsOpen((v) => !v)}
                              className={`pxg-tray-status-pill is-checked inline-flex cursor-pointer items-center gap-1 transition active:scale-95`}
                              title="点击查看或收起到店签到记录"
                            >
                              <span>✓ 已到店 {modalVisits.length} 次</span>
                              <Ico
                                name="chevron-down"
                                size={11}
                                className={
                                  visitsOpen
                                    ? 'rotate-180 transition-transform'
                                    : 'transition-transform'
                                }
                              />
                            </button>
                          ) : (
                            <span className="pxg-tray-status-pill">待签到</span>
                          )
                        ) : null}
                        <button
                          type="button"
                          className="pxg-bar-more"
                          onClick={() => setModal(null)}
                          aria-label="关闭"
                        >
                          ×
                        </button>
                      </div>
                    </div>

                    <div className="pxg-modal-body">
                      {isQuyuSupervisorBoard &&
                      modal.id &&
                      visitsOpen &&
                      modalVisits.length > 0 ? (
                        <div className="divide-y divide-[var(--line-soft)] rounded-xl bg-emerald-500/[0.07] px-3 py-1">
                          {modalVisits.map((v) => (
                            <div
                              key={v.id}
                              className="flex items-center justify-between gap-2 py-2 text-[11.5px] tabular-nums text-emerald-700 dark:text-emerald-300"
                            >
                              <span className="truncate font-mono">
                                签到 {v.checkInAt.slice(5, 16)} · 签离{' '}
                                {v.checkOutAt ? v.checkOutAt.slice(5, 16) : '在店中'}
                              </span>
                              <span className="shrink-0 font-medium opacity-80">
                                {v.inspectorName}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      <div className="pxg-field-row">
                        <div className="pxg-field">
                          <label htmlFor="pxg-training-store">{labels.laneFieldLabel}</label>
                          <SelectField
                            id="pxg-training-store"
                            disabled={readOnly}
                            value={modal.trainingStoreId}
                            placeholder={`选择${labels.laneNoun}`}
                            searchPlaceholder={`搜索${labels.laneNoun}…`}
                            options={trainingStores.map((ts) => ({
                              value: ts.id,
                              label: ts.name
                            }))}
                            onChange={(next) =>
                              setModal({ ...modal, trainingStoreId: next })
                            }
                          />
                        </div>

                        <div className="pxg-field">
                          <label htmlFor="pxg-store">筹备中门店</label>
                          {modal.id ? (
                            <div className="pxg-tray-readonly-box">
                              {stores.find((s) => s.id === modal.storeId)?.name ??
                                items.find((it) => it.id === modal.id)?.storeName ??
                                '未绑定门店'}
                            </div>
                          ) : (
                            <SelectField
                              id="pxg-store"
                              disabled={readOnly}
                              value={modal.storeId}
                              placeholder="选择筹备中门店"
                              searchPlaceholder="搜索门店名称…"
                              options={stores
                                .filter((s) => s.status === '筹备中')
                                .map((s) => ({
                                  value: s.id,
                                  label: s.name
                                }))}
                              onChange={(next) =>
                                setModal({
                                  ...modal,
                                  storeId: next
                                })
                              }
                            />
                          )}
                        </div>
                      </div>

                      {(() => {
                        const editingItem = modal.id ? items.find((it) => it.id === modal.id) : null
                        const isLockedOpeningModal = Boolean(
                          modal.id && isLockedOpeningItem(editingItem)
                        )
                        const currentSpanDays = Math.max(
                          1,
                          diffDaysISO(modal.startDate, modal.endDate) + 1
                        )

                        if (isLockedOpeningModal) {
                          const updateSpanDays = (nextDays: number) => {
                            const clamped = Math.max(3, Math.min(30, nextDays))
                            setModal({
                              ...modal,
                              endDate: addDaysISO(modal.startDate, clamped - 1)
                            })
                          }

                          return (
                            <div className="pxg-field-row">
                              <div className="pxg-field">
                                <label>开业开始日期</label>
                                <div className="pxg-tray-readonly-box">
                                  {modal.startDate}
                                </div>
                              </div>
                              <div className="pxg-field">
                                <label htmlFor="pxg-opening-days">驻店天数</label>
                                <div className="pxg-tray-days-control">
                                  <div className="pxg-tray-days-custom">
                                    <input
                                      id="pxg-opening-days"
                                      type="number"
                                      min={3}
                                      max={30}
                                      disabled={readOnly}
                                      aria-label="驻店天数"
                                      value={Math.max(3, currentSpanDays)}
                                      onChange={(e) => {
                                        const parsed = Number.parseInt(e.target.value, 10)
                                        if (!Number.isFinite(parsed)) return
                                        updateSpanDays(parsed)
                                      }}
                                    />
                                    <span className="pxg-tray-days-unit">天</span>
                                  </div>
                                  {!readOnly ? (
                                    <button
                                      type="button"
                                      className="pxg-tray-days-step is-plus"
                                      aria-label="延长1天"
                                      disabled={currentSpanDays >= 30}
                                      onClick={() => updateSpanDays(Math.max(3, currentSpanDays) + 1)}
                                    >
                                      +1
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          )
                        }

                        return (
                          <div className="pxg-field">
                            <label>排期日期</label>
                            {readOnly ? (
                              <div className="pxg-tray-readonly-box">
                                {modal.startDate === modal.endDate
                                  ? modal.startDate
                                  : `${modal.startDate} 至 ${modal.endDate}`}
                              </div>
                            ) : (
                              <HandoverDateRangePicker
                                value={
                                  modal.startDate && modal.endDate
                                    ? `${modal.startDate.replace(/-/g, '.')}-${modal.endDate.replace(/-/g, '.')}`
                                    : ''
                                }
                                placeholder="选择排期起止日期"
                                onChange={(next) => {
                                  const parts = next.split('-').map((p) => p.trim().replace(/\./g, '-'))
                                  const nextStart = parts[0] || modal.startDate
                                  const nextEnd = parts[1] || nextStart
                                  setModal({
                                    ...modal,
                                    startDate: nextStart,
                                    endDate: nextEnd < nextStart ? nextStart : nextEnd
                                  })
                                }}
                              />
                            )}
                          </div>
                        )
                      })()}

                      {modalConflict && modalConflict.overloadedDays.length > 0 && (
                        <div className="pxg-conflict-banner is-danger">
                          容量超限预警：
                          {modalConflict.overloadedDays
                            .slice(0, 4)
                            .map((d) => formatMMDD(d.date))
                            .join('、')}
                          {modalConflict.overloadedDays.length > 4
                            ? ` 等共 ${modalConflict.overloadedDays.length} 天`
                            : ` 共 ${modalConflict.overloadedDays.length} 天`}
                          将达到 {modalConflict.maxCount}/{modalConflict.capacity}{' '}
                          {labels.capacityUnit}（保存后对应日期与任务条将标红显示）
                        </div>
                      )}

                      {scheduleStore === peixunScheduleStore ? (
                        <div className="pxg-field">
                          <label>培训人员</label>
                          {(() => {
                            const selectedStoreObj = stores.find((s) => s.id === modal.storeId)
                            const modalTrainees = modal.storeId
                              ? matchStoreStaffAccounts(
                                  staffAccounts,
                                  modal.storeId,
                                  selectedStoreObj?.name ?? ''
                                )
                              : []
                            if (!modal.storeId) {
                              return <div className="pxg-trainees-empty">未绑定单店</div>
                            }
                            if (modalTrainees.length === 0) {
                              return <div className="pxg-trainees-empty">暂无已创建员工账号</div>
                            }
                            return (
                              <div className="pxg-trainees-box">
                                {modalTrainees.map((acc) => (
                                  <span key={acc.id} className="pxg-trainee-chip">
                                    <span className="pxg-trainee-name">{acc.name}</span>
                                    <span className="pxg-trainee-role">{acc.role}</span>
                                    {acc.status === 'pending' && (
                                      <span className="pxg-trainee-pending">待开通</span>
                                    )}
                                  </span>
                                ))}
                              </div>
                            )
                          })()}
                        </div>
                      ) : null}

                      {!readOnly ? (
                        <div className="pxg-field">
                          <label>插旗标记</label>
                          <div className="pxg-tone-picker">
                            <button
                              type="button"
                              className={`pxg-flag-btn is-none${
                                !modal.tone ? ' is-active' : ''
                              }`}
                              title="不插旗"
                              aria-label="不插旗"
                              aria-pressed={!modal.tone}
                              onClick={() => setModal({ ...modal, tone: undefined })}
                            >
                              <span>无</span>
                            </button>
                            {TONE_ORDER.map((tone) => (
                              <button
                                key={tone}
                                type="button"
                                className={`pxg-flag-btn is-${tone}${
                                  modal.tone === tone ? ' is-active' : ''
                                }`}
                                title={TONE_LABELS[tone]}
                                aria-label={`插${TONE_LABELS[tone]}`}
                                aria-pressed={modal.tone === tone}
                                onClick={() =>
                                  setModal({
                                    ...modal,
                                    tone: modal.tone === tone ? undefined : tone
                                  })
                                }
                              >
                                <Ico name="flag" size={14} />
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="pxg-field">
                        <label htmlFor="pxg-desc">排期备注</label>
                        <textarea
                          id="pxg-desc"
                          rows={2}
                          disabled={readOnly}
                          placeholder={readOnly ? '无备注说明' : labels.notesPlaceholder}
                          value={modal.description}
                          onChange={(e) =>
                            setModal({ ...modal, description: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="pxg-modal-foot">
                      <div className="pxg-modal-foot-left">
                        {modal.id && modal.storeId ? (
                          <button
                            type="button"
                            className="pxg-tool-btn"
                            onClick={handleReleaseToTaskPool}
                          >
                            放回任务
                          </button>
                        ) : null}
                        {!readOnly && modal.id && (
                          <>
                            <button
                              type="button"
                              className="pxg-danger-btn"
                              onClick={handleDeleteModal}
                            >
                              删除排期
                            </button>
                            {scheduleStore === peixunScheduleStore ? (
                              <button
                                type="button"
                                className="pxg-tool-btn"
                                onClick={() => {
                                  const target = items.find((it) => it.id === modal.id)
                                  setModal(null)
                                  if (target) setAssessmentItem(target)
                                }}
                              >
                                考核结业归档
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                      <div className="pxg-modal-actions">
                        {readOnly ? (
                          <button
                            type="button"
                            className="pxg-tool-btn is-primary"
                            onClick={() => setModal(null)}
                          >
                            关闭
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="pxg-tool-btn"
                              onClick={() => setModal(null)}
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              className="pxg-tool-btn is-primary"
                              onClick={handleSaveModal}
                            >
                              保存
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                </motion.div>
              )
            })()
          : null}
      </AnimatePresence>

      {/* 拖拽实时日期与目标泳道提示 */}
      {drag && drag.moved && draggedLiveItem && (
        <div
          className={`pxg-drag-hud${draggedOverload?.isOverloaded ? ' is-overload' : ''}`}
          style={{
            left: `${Math.min(window.innerWidth - 260, drag.pointerX + 16)}px`,
            top: `${Math.max(12, drag.pointerY - 14)}px`
          }}
        >
          <span className="pxg-drag-hud-store">
            {draggedTargetTs?.name ?? labels.laneNoun}
          </span>
          <span className="pxg-drag-hud-range">
            {formatShortRange(draggedLiveItem.startDate, draggedLiveItem.endDate)}（
            {draggedSpanDays}天）
          </span>
          {draggedOverload?.isOverloaded && (
            <span className="pxg-overload-badge">
              超限 {draggedOverload.peakCount}/{draggedOverload.capacity}
            </span>
          )}
        </div>
      )}

      {/* 泳道管理配置弹窗 */}
      {!readOnly && canManageLanes ? (
        <PeixunTrainingStoreModal
          open={tsModalOpen}
          onClose={() => setTsModalOpen(false)}
          trainingStores={trainingStores}
          items={items}
          scheduleStore={scheduleStore}
          labels={labels}
          lockedManagerName={lockedManagerName}
          managerOptions={managerOptions}
        />
      ) : null}

      {/* 培训考核结业提交弹窗 */}
      <PeixunAssessmentModal
        item={assessmentItem}
        trainingStoreName={
          (assessmentItem &&
            trainingStoreMap.get(assessmentItem.trainingStoreId)?.name) ||
          labels.laneNoun
        }
        staffAccounts={staffAccounts}
        onClose={() => setAssessmentItem(null)}
        onSubmitted={handleSubmitAssessment}
      />

      {/* 甘特条悬停详情悬浮卡（PC HoverCard） */}
      <GanttBarHoverCard data={hoverPreview} />

      {/* 甘特条手机触屏详情半屏抽屉（Bottom Sheet） */}
      <GanttBarMobileSheet
        data={mobileSheetData}
        readOnly={readOnly}
        onClose={() => setMobileSheetItemId(null)}
        onToggleLock={() => {
          if (!mobileSheetItem) return
          const nextLocked = !mobileSheetItem.locked
          scheduleStore.updateItem(mobileSheetItem.id, { locked: nextLocked })
          toast(
            nextLocked ? '已锁定该排期，禁止拖拽或拉伸改期' : '已解锁该排期，可自由拖拽调整',
            'info'
          )
        }}
        onEdit={() => {
          if (mobileSheetItem) openEditModal(mobileSheetItem)
        }}
      />
    </div>
  )

  return isFullscreen ? createPortal(content, document.body) : content
}

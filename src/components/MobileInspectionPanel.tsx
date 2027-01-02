import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileCheckInMap, { wgs84ToGcj02 } from '@/components/MobileCheckInMap'
import OpeningStoreStepCard from '@/components/patrol/OpeningStoreStepCard'
import {
  PatrolInspectFormModal,
  type PatrolTargetStore
} from '@/components/PatrolInspectFormModal'
import { refreshCloudStateIfChanged } from '@/api/cloud-sync'
import {
  getEffectiveOnlineTaskStatus,
  useOnlinePatrolTasks
} from '@/data/online-patrol-tasks'
import {
  getActiveFocusTasksForStore,
  usePatrolFocusTasks
} from '@/data/patrol-focus-tasks'
import { usePatrolRectifyTasks } from '@/data/patrol-rectify'
import {
  clearActivePatrolFormSession,
  hasOfflinePatrolDraft,
  loadActivePatrolFormSession,
  saveActivePatrolFormSession
} from '@/data/patrol-drafts'
import { useStoresStore } from '@/data/stores'
import { quyuSupervisorStore } from '@/data/peixun-gantt'
import { buildSyncedQuyuLanes } from '@/lib/quyu-access'
import { backendRequest } from '@/services/backendClient'
import { getSession, resolveQuyuRole } from '@/utils/auth'
import {
  calcDistanceMeters,
  DEFAULT_CHECKIN_RADIUS_METERS,
  nowTimestamp,
  renderWatermarkCheckInPhoto
} from '@/data/mobile-inspection-tasks'
import {
  applyCheckInBypass,
  buildOpeningGroupStatusMap,
  getOpeningGroupKey,
  isPatrolUnlocked,
  isSelfCheckReport,
  OPENING_STAGE_ORDER,
  PATROL_CATEGORIES,
  PATROL_CATEGORY_BY_KEY,
  usePatrolAccessScope,
  patrolCheckInKey,
  recordGpsCheckIn,
  recordPatrolCheckOut,
  recordQuickTestCheckIn,
  reviewCheckInBypass,
  usePatrolCheckIns,
  usePatrolReports,
  usePatrolVisits,
  type OpeningDayKey,
  type PatrolCategory,
  type PatrolCheckInRecord,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export type MobileInspectionRole = 'supervisor' | 'store_admin'

export interface MobileInspectionPanelProps {
  accessRole: MobileInspectionRole
  inspectorName: string
  mode?: 'phone' | 'responsive'
  onNotice?: (message: string) => void
}

interface PatrolStoreCardItem {
  id: string
  name: string
  region: string
  address: string
  lat?: number
  lng?: number
  checkInRadius?: number
  scheduledDate: string
  scheduleRange?: string
  scheduleId?: string
  supervisorName?: string
  statusTag?: string
}

type GeoStatus = 'idle' | 'locating' | 'success' | 'error'

function todayIsoDate(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters} m`
}

const OPENING_STAGE_META: ReadonlyArray<{ key: OpeningDayKey; label: string }> = [
  { key: 'pre', label: '前置' },
  { key: 'day1', label: '下店前' },
  { key: 'day2', label: '开业' },
  { key: 'day3', label: '第二天' },
  { key: 'wrap', label: '离店收尾' }
]

interface MobileOpeningSubmittedGroup {
  kind: 'opening_group'
  id: string
  storeName: string
  region: string
  inspectorName: string
  patrolDate: string
  latestSubmittedAt: string
  sortKey: string
  stages: Partial<Record<OpeningDayKey, PatrolReportRecord>>
  submittedCount: number
  isClosed: boolean
  signerRole?: '店长' | '老板'
  signedAt?: string
}

type MobileSubmittedEntry =
  | MobileOpeningSubmittedGroup
  | {
      kind: 'single_report'
      id: string
      sortKey: string
      report: PatrolReportRecord
    }

function buildOpeningGroupSummary(group: MobileOpeningSubmittedGroup): string {
  const statusSuffix = group.isClosed
    ? `（门店${group.signerRole ?? '店长'}已签字闭环）`
    : group.submittedCount === OPENING_STAGE_META.length
      ? '（待门店签字）'
      : ''

  const lines: string[] = [
    '【云阿蛮 · 开店带教总结】',
    `门店：${group.storeName}`,
    `日期：${group.patrolDate} ｜ 督导：${group.inspectorName}`,
    `进度：已完成 ${group.submittedCount}/${OPENING_STAGE_META.length} 阶段${statusSuffix}`,
    '',
    '各阶段完成情况：'
  ]

  const pendingFollowUps: string[] = []
  const stageNotes: string[] = []

  for (const stage of OPENING_STAGE_META) {
    const rep = group.stages[stage.key]
    if (!rep) {
      lines.push(`- ${stage.label}：待完成`)
      continue
    }
    const snap = rep.openingData
    const allItems = [
      ...(snap?.basicItems ?? []),
      ...(snap?.materialItems ?? []),
      ...(snap?.noticeItems ?? [])
    ]
    const datePart = (rep.patrolDate || rep.submittedAt || '').slice(5, 10)
    if (allItems.length > 0) {
      const checkedCount = allItems.filter((it) => it.checked).length
      lines.push(
        `- ${stage.label}${datePart ? `（${datePart}）` : ''}：完成 ${checkedCount}/${allItems.length} 项核对`
      )
      for (const it of allItems) {
        if (!it.checked) {
          const textPart = it.text?.trim() ? `（${it.text.trim()}）` : ''
          pendingFollowUps.push(`[${stage.label}] ${it.title}${textPart}`)
        }
      }
    } else {
      lines.push(`- ${stage.label}${datePart ? `（${datePart}）` : ''}：已提交`)
    }
    const note = (snap?.planText || snap?.daySummary || '').trim()
    if (note) {
      stageNotes.push(`[${stage.label}] ${note}`)
    }
  }

  if (pendingFollowUps.length > 0) {
    lines.push('', '未勾选 / 待跟进事项：')
    pendingFollowUps.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item}`)
    })
  }

  if (stageNotes.length > 0) {
    lines.push('', '阶段备注 / 后续安排：')
    stageNotes.forEach((note) => {
      lines.push(`- ${note}`)
    })
  }

  lines.push(
    '',
    group.isClosed
      ? '本次开店带教 5 个阶段已全部完成并由门店签字确认，祝门店生意兴隆！'
      : '以上为当前开店带教进度同步，后续阶段完成后将持续在群内更新，辛苦配合！'
  )

  return lines.join('\n')
}

function buildPatrolGroupSummary(rep: PatrolReportRecord): string {
  const catLabel = PATROL_CATEGORY_BY_KEY[rep.category]?.moduleLabel ?? '巡店'
  const failedItems = (rep.checklist ?? []).filter((c) => !c.passed && !c.notApplicable)
  const redlineItems = failedItems.filter((c) => c.group.includes('企业红线'))

  const lines: string[] = [
    `【云阿蛮 · ${catLabel}总结】`,
    `门店：${rep.storeName}`,
    `日期：${rep.patrolDate} ｜ 督导：${rep.inspectorName}`
  ]
  if (rep.score !== undefined) {
    lines.push(
      redlineItems.length > 0
        ? `综合得分：${rep.score} 分（触发 ${redlineItems.length} 项企业红线，总分归零）`
        : failedItems.length > 0
          ? `综合得分：${rep.score} 分（扣分/待整改 ${failedItems.length} 项）`
          : `综合得分：${rep.score} 分（全项达标）`
    )
  }

  if (failedItems.length > 0) {
    lines.push('', '扣分及待整改明细：')
    failedItems.forEach((item, idx) => {
      const scoreTag =
        item.group.includes('企业红线')
          ? '红线违规'
          : item.selectedScore !== undefined
            ? `${item.selectedScore}分`
            : '异常'
      const notePart = item.note?.trim() ? `：${item.note.trim()}` : ''
      lines.push(`${idx + 1}. [${item.group}] ${item.title}（${scoreTag}）${notePart}`)
    })
    lines.push(
      '',
      '请店长对照以上明细及时落实整改，直接打开阿蛮学院首页右上角「收件箱」点击对应报告进行整改上传，辛苦配合！'
    )
  } else if (rep.issues?.trim()) {
    lines.push(
      '',
      '待整改明细：',
      rep.issues.trim(),
      '',
      '请店长及时跟进整改，直接打开阿蛮学院首页右上角「收件箱」点击对应报告进行整改上传，辛苦配合！'
    )
  } else {
    lines.push('', '本次巡检各项标准执行良好，无扣分项，请继续保持！')
  }

  return lines.join('\n')
}

async function copyTextToClipboard(text: string): Promise<boolean> {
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

export default function MobileInspectionPanel({
  accessRole,
  inspectorName,
  mode = 'phone',
  onNotice
}: MobileInspectionPanelProps) {
  const session = getSession()
  const patrolScope = usePatrolAccessScope()
  const quyuRole = resolveQuyuRole(session)
  const rawDepts = session?.departments?.length
    ? session.departments
    : session?.department
      ? [session.department]
      : []
  const isComplianceDept = rawDepts.includes('compliance')
  const isFullScope = session?.role === 'admin' || isComplianceDept || quyuRole === 'gm'
  const inspectorUsername = session?.username
  const inspectorKey = inspectorUsername || inspectorName

  const allStoreRecords = useStoresStore()
  const ganttItems = quyuSupervisorStore.useItems()
  const rawLanes = quyuSupervisorStore.useLanes()
  const syncedLanes = useMemo(() => buildSyncedQuyuLanes(rawLanes), [rawLanes])

  const checkIns = usePatrolCheckIns()
  const patrolReports = usePatrolReports()
  const patrolVisits = usePatrolVisits()
  const onlinePatrolTasks = useOnlinePatrolTasks()
  const patrolFocusTasks = usePatrolFocusTasks()
  const patrolRectifyTasks = usePatrolRectifyTasks()

  const [activeModule, setActiveModule] = useState<PatrolCategory>('opening')
  const [viewMode, setViewMode] = useState<'work' | 'reports'>('work')
  const [expandedSummaryId, setExpandedSummaryId] = useState<string | null>(null)
  const [showAllSubmitted, setShowAllSubmitted] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [remoteSearchStores, setRemoteSearchStores] = useState<PatrolStoreCardItem[]>([])
  const [remoteSearching, setRemoteSearching] = useState(false)

  /* 巡检表单弹窗（未提交时刷新/切回继续停留在当前界面） */
  const [formTarget, setFormTarget] = useState<{
    category: PatrolCategory
    store: PatrolTargetStore
    checkIn?: PatrolCheckInRecord
    openingDay?: OpeningDayKey
    stageScope?: string
  } | null>(() => (accessRole === 'supervisor' ? loadActivePatrolFormSession() : null))

  /* 申请上级批准弹窗 */
  const [bypassTarget, setBypassTarget] = useState<{
    category: 'opening' | 'offline'
    store: PatrolStoreCardItem
    stageScope?: string
  } | null>(null)
  const [bypassReason, setBypassReason] = useState('')

  /* GPS 定位水印打卡弹窗 */
  const [gpsTarget, setGpsTarget] = useState<{
    category: 'opening' | 'offline'
    store: PatrolStoreCardItem
    stageScope?: string
  } | null>(null)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle')
  const [geoLat, setGeoLat] = useState<number | undefined>(undefined)
  const [geoLng, setGeoLng] = useState<number | undefined>(undefined)
  const [geoDistance, setGeoDistance] = useState<number | undefined>(undefined)
  const [geoError, setGeoError] = useState('')
  const [manualAddress, setManualAddress] = useState('')
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)

  /* 当前督导对应的泳道 ID 集合 */
  const myLaneIds = useMemo(() => {
    const ids = new Set<string>()
    const uname = (session?.username ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    for (const lane of syncedLanes) {
      if (uname && lane.supervisorUsername?.trim().toLowerCase() === uname) {
        ids.add(lane.id)
      } else if (dname && lane.name.trim() === dname) {
        ids.add(lane.id)
      }
      if (quyuRole === 'regional_manager' && dname && lane.managerName?.trim() === dname) {
        ids.add(lane.id)
      }
    }
    return ids
  }, [syncedLanes, session?.username, inspectorName, quyuRole])

  const laneNameById = useMemo(
    () => new Map(syncedLanes.map((l) => [l.id, l.name])),
    [syncedLanes]
  )
  const storeById = useMemo(
    () => new Map(allStoreRecords.map((s) => [s.id, s])),
    [allStoreRecords]
  )

  const itemBelongsToMe = (item: (typeof ganttItems)[number]): boolean => {
    if (isFullScope) return true
    if (myLaneIds.has(item.trainingStoreId)) return true
    const dname = inspectorName.trim()
    if (dname && item.assignees.some((a) => a.trim() === dname)) return true
    return false
  }

  const openingGroupStatusMap = useMemo(
    () => buildOpeningGroupStatusMap(patrolReports),
    [patrolReports]
  )

  /* 1. 开店巡检门店列表：严格仅显示分配给当前督导、且尚未完成签字闭环的筹备开店门店 */
  const openingStores = useMemo<PatrolStoreCardItem[]>(() => {
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const item of ganttItems) {
      if (item.taskKind === 'inspection' || item.taskKind === 'teaching' || item.taskKind === 'special') continue
      if (!itemBelongsToMe(item)) continue
      const s = storeById.get(item.storeId)
      /* 筹备中的门店才有开店任务，已开业或闭店门店不再出现在开店任务中 */
      if (s && s.status !== '筹备中') continue
      const groupKey = `${(item.storeId || item.storeName).trim()}::${item.id.trim()}`
      if (openingGroupStatusMap.get(groupKey)?.isClosed) continue
      if (seen.has(item.storeId)) continue
      seen.add(item.storeId)
      const region = s
        ? [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
        : '筹备中'
      list.push({
        id: item.storeId,
        scheduleId: item.id,
        name: s?.name || item.storeName,
        region,
        address: s?.checkInAddress || (s?.address && s.address !== '-' ? s.address : region),
        lat: s?.lat,
        lng: s?.lng,
        checkInRadius: s?.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS,
        scheduledDate: item.startDate || todayIsoDate(),
        scheduleRange:
          item.startDate && item.endDate
            ? `${item.startDate.slice(5)} ~ ${item.endDate.slice(5)}`
            : item.startDate,
        supervisorName: laneNameById.get(item.trainingStoreId) || item.assignees[0],
        statusTag: s?.status || '筹备中'
      })
    }
    return list
  }, [ganttItems, myLaneIds, isFullScope, storeById, laneNameById, inspectorName, openingGroupStatusMap])

  /* 2. 线下巡检门店列表：包含已排期的例行巡检与专项巡检任务；若无排期则显示名下营业中门店 */
  const offlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const item of ganttItems) {
      if (item.taskKind !== 'inspection' && item.taskKind !== 'special') continue
      if (!itemBelongsToMe(item)) continue
      const s = storeById.get(item.storeId)
      /* 仅已开业（营业中）门店才有巡检任务，筹备中与闭店门店不出现 */
      if (!s || s.status !== '营业中') continue
      if (seen.has(item.storeId)) continue
      seen.add(item.storeId)
      const region =
        [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
      list.push({
        id: item.storeId,
        scheduleId: item.id,
        name: s?.name || item.storeName,
        region,
        address: s?.checkInAddress || (s?.address && s.address !== '-' ? s.address : region),
        lat: s?.lat,
        lng: s?.lng,
        checkInRadius: s?.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS,
        scheduledDate: item.startDate || todayIsoDate(),
        scheduleRange: item.startDate,
        supervisorName: laneNameById.get(item.trainingStoreId) || item.assignees[0],
        statusTag: item.taskKind === 'special' ? '专项巡检' : '已排期巡检'
      })
    }

    const dname = inspectorName.trim()
    for (const s of allStoreRecords) {
      if (s.status !== '营业中' || seen.has(s.id)) continue
      const regionText = [s.province, s.city].filter(Boolean).join(' · ')
      if (
        !isFullScope &&
        s.regionalManager?.trim() !== dname &&
        !patrolScope.matchesStoreName(s.name, undefined, s.id, regionText)
      ) {
        continue
      }
      seen.add(s.id)
      const region = regionText || s.warehouse || '未分区'
      list.push({
        id: s.id,
        name: s.name,
        region,
        address: s.checkInAddress || (s.address && s.address !== '-' ? s.address : region),
        lat: s.lat,
        lng: s.lng,
        checkInRadius: s.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS,
        scheduledDate: todayIsoDate(),
        supervisorName: s.regionalManager || undefined,
        statusTag: '营业中'
      })
    }
    return list
  }, [ganttItems, allStoreRecords, myLaneIds, isFullScope, storeById, laneNameById, inspectorName, patrolScope])

  /* 3. 线上巡检门店列表：仅来自线下巡检闭环满 7 天后自动生成的待巡检任务 */
  const onlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const uname = (inspectorUsername ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const task of onlinePatrolTasks) {
      if (getEffectiveOnlineTaskStatus(task) !== 'ready') continue
      const s = storeById.get(task.storeId)
      /* 仅已开业（营业中）门店才有线上巡检任务 */
      if (s && s.status !== '营业中') continue
      const matchInspector =
        isFullScope ||
        (uname && task.inspectorUsername?.trim().toLowerCase() === uname) ||
        (dname && task.inspectorName.trim() === dname) ||
        (dname && s?.regionalManager?.trim() === dname)
      if (!matchInspector) continue
      const dedupeKey = task.storeId || task.storeName
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      const region =
        task.region ||
        (s ? [s.province, s.city].filter(Boolean).join(' · ') : '') ||
        '待完善区域'
      list.push({
        id: s?.id || task.storeId,
        name: s?.name || task.storeName,
        region,
        address: s?.address && s.address !== '-' ? s.address : region,
        scheduledDate: task.scheduledDate || todayIsoDate(),
        supervisorName: task.inspectorName || s?.regionalManager || undefined,
        statusTag: '待线上巡检'
      })
    }
    return list
  }, [onlinePatrolTasks, storeById, isFullScope, inspectorUsername, inspectorName])

  const moduleCounts: Record<PatrolCategory, number> = {
    opening: openingStores.length,
    offline: offlineStores.length,
    online: onlineStores.length
  }

  const searchDepsRef = useRef({
    storeById,
    isFullScope,
    offlineStores,
    patrolScope,
    inspectorName
  })
  searchDepsRef.current = {
    storeById,
    isFullScope,
    offlineStores,
    patrolScope,
    inspectorName
  }

  /* 仅线下巡检向后端检索全量门店；开店巡检与线上巡检严格基于已生成任务过滤 */
  useEffect(() => {
    if (activeModule !== 'offline') {
      setRemoteSearchStores([])
      setRemoteSearching(false)
      return
    }
    const kw = searchKeyword.trim()
    if (!kw) {
      setRemoteSearchStores([])
      setRemoteSearching(false)
      return
    }
    let cancelled = false
    setRemoteSearching(true)
    const timer = window.setTimeout(async () => {
      try {
        const res = await backendRequest<{
          items: Array<{
            id: string
            name: string
            status?: string
            province?: string
            city?: string
            address?: string
            lat?: number
            lng?: number
            checkInRadius?: number
            regionalManager?: string
          }>
        }>(
          `/api/stores?status=${encodeURIComponent('营业中')}&keyword=${encodeURIComponent(kw)}&page=1&pageSize=100`
        )
        if (cancelled) return
        if (res?.ok && Array.isArray(res.data?.items)) {
          const {
            storeById: latestStoreById,
            isFullScope: latestIsFullScope,
            offlineStores: latestOfflineStores,
            patrolScope: latestPatrolScope,
            inspectorName: latestInspectorName
          } = searchDepsRef.current
          const mapped: PatrolStoreCardItem[] = res.data.items
            /* 线下巡检仅针对已开业（营业中）门店，筹备中门店仅有开店任务 */
            .filter((s) => s.status === '营业中')
            .filter((s) => {
              if (latestIsFullScope) return true
              const localMatch = latestStoreById.get(s.id)
              const region = [s.province || localMatch?.province, s.city || localMatch?.city]
                .filter(Boolean)
                .join(' · ')
              const mgr = (s.regionalManager || localMatch?.regionalManager || '').trim()
              const myName = latestInspectorName.trim()
              return (
                (Boolean(myName) && mgr === myName) ||
                latestOfflineStores.some((o) => o.id === s.id) ||
                latestPatrolScope.matchesStoreName(s.name, undefined, s.id, region)
              )
            })
            .map((s) => {
              const localMatch = latestStoreById.get(s.id)
              const region =
                [s.province, s.city].filter(Boolean).join(' · ') ||
                [localMatch?.province, localMatch?.city].filter(Boolean).join(' · ') ||
                '待完善区域'
              return {
                id: s.id,
                name: s.name,
                region,
                address:
                  s.address && s.address !== '-'
                    ? s.address
                    : localMatch?.address && localMatch.address !== '-'
                      ? localMatch.address
                      : region,
                lat: s.lat ?? localMatch?.lat,
                lng: s.lng ?? localMatch?.lng,
                checkInRadius: s.checkInRadius ?? localMatch?.checkInRadius,
                scheduledDate: todayIsoDate(),
                supervisorName: s.regionalManager || localMatch?.regionalManager || undefined,
                statusTag: s.status || localMatch?.status
              }
            })
          setRemoteSearchStores(mapped)
        } else {
          setRemoteSearchStores([])
        }
      } catch {
        if (!cancelled) setRemoteSearchStores([])
      } finally {
        if (!cancelled) setRemoteSearching(false)
      }
    }, 240)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [activeModule, searchKeyword])

  const priorityOfflineStores = useMemo(() => {
    const specialStoreIds = new Set<string>()
    const specialStoreNames = new Set<string>()
    for (const t of patrolRectifyTasks) {
      if (t.status !== 'escalated_special') continue
      if (t.storeId) specialStoreIds.add(t.storeId)
      if (t.storeName) specialStoreNames.add(t.storeName.trim())
    }
    return offlineStores.filter(
      (s) =>
        Boolean(s.scheduleId) ||
        specialStoreIds.has(s.id) ||
        specialStoreNames.has(s.name.trim())
    )
  }, [offlineStores, patrolRectifyTasks])

  const currentList = useMemo(() => {
    if (activeModule === 'offline') {
      const q = searchKeyword.trim().toLowerCase()
      if (!q) return priorityOfflineStores
      const localMatches = offlineStores.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q)
      )
      if (remoteSearchStores.length === 0) return localMatches
      const seen = new Set(localMatches.map((s) => s.id))
      const merged = [...localMatches]
      for (const rs of remoteSearchStores) {
        if (!seen.has(rs.id)) {
          seen.add(rs.id)
          merged.push(rs)
        }
      }
      return merged
    }
    const base = activeModule === 'online' ? onlineStores : openingStores
    const q = searchKeyword.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
    )
  }, [
    activeModule,
    openingStores,
    onlineStores,
    offlineStores,
    priorityOfflineStores,
    remoteSearchStores,
    searchKeyword
  ])

  /* 移动端「已提交」仅展示当前账号本人提交的巡检记录 */
  const myReports = useMemo(() => {
    const uname = (inspectorUsername ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    return patrolReports.filter((r) => {
      if (isSelfCheckReport(r)) return false
      if (r.inspectorUsername && uname) {
        return r.inspectorUsername.trim().toLowerCase() === uname
      }
      return Boolean(dname && r.inspectorName.trim() === dname)
    })
  }, [patrolReports, inspectorUsername, inspectorName])

  /* 开店巡检在「已提交」按门店/排班聚合成 1 张卡片，其余类型保持单条 */
  const mySubmittedEntries = useMemo<MobileSubmittedEntry[]>(() => {
    const openingByGroup = new Map<string, MobileOpeningSubmittedGroup>()
    const singleEntries: MobileSubmittedEntry[] = []

    for (const rep of myReports) {
      if (rep.category !== 'opening') {
        singleEntries.push({
          kind: 'single_report',
          id: rep.id,
          sortKey: rep.submittedAt || rep.patrolDate,
          report: rep
        })
        continue
      }
      const groupKey = getOpeningGroupKey(rep)
      const dayKey: OpeningDayKey = rep.openingData?.day ?? 'pre'
      const existing = openingByGroup.get(groupKey)
      if (!existing) {
        const stages: Partial<Record<OpeningDayKey, PatrolReportRecord>> = { [dayKey]: rep }
        openingByGroup.set(groupKey, {
          kind: 'opening_group',
          id: `mobile-opening:${groupKey}`,
          storeName: rep.storeName,
          region: rep.region,
          inspectorName: rep.inspectorName,
          patrolDate: rep.patrolDate,
          latestSubmittedAt: rep.submittedAt,
          sortKey: rep.submittedAt || rep.patrolDate,
          stages,
          submittedCount: 1,
          isClosed: false
        })
      } else {
        const prev = existing.stages[dayKey]
        if (!prev || rep.submittedAt > prev.submittedAt) {
          existing.stages[dayKey] = rep
        }
        if (rep.submittedAt > existing.latestSubmittedAt) {
          existing.latestSubmittedAt = rep.submittedAt
          existing.sortKey = rep.submittedAt || rep.patrolDate
          existing.patrolDate = rep.patrolDate
          existing.inspectorName = rep.inspectorName
        }
      }
    }

    for (const group of openingByGroup.values()) {
      const submittedCount = OPENING_STAGE_ORDER.filter((d) => Boolean(group.stages[d])).length
      const wrapRep = group.stages.wrap
      const isClosed =
        submittedCount === OPENING_STAGE_ORDER.length &&
        Boolean(wrapRep?.storeSignatureDataUrl)
      group.submittedCount = submittedCount
      group.isClosed = isClosed
      group.signerRole = wrapRep?.storeSignerRole
      group.signedAt = wrapRep?.storeSignedAt
    }

    return [...Array.from(openingByGroup.values()), ...singleEntries].sort((a, b) =>
      b.sortKey.localeCompare(a.sortKey)
    )
  }, [myReports])

  /* 默认仅显示近 7 天记录（若全部早于 7 天则兜底展示最近 10 条），避免列表无限膨胀 */
  const recentMyEntries = useMemo(() => {
    const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000
    const within7Days = mySubmittedEntries.filter((entry) => {
      const ts = Date.parse(entry.sortKey.replace(' ', 'T'))
      return Number.isNaN(ts) || ts >= cutoffMs
    })
    return within7Days.length > 0 ? within7Days : mySubmittedEntries.slice(0, 10)
  }, [mySubmittedEntries])

  const displayedEntries = showAllSubmitted ? mySubmittedEntries : recentMyEntries
  const olderEntryCount = Math.max(0, mySubmittedEntries.length - recentMyEntries.length)

  if (accessRole === 'store_admin') {
    const matchedStore =
      allStoreRecords.find(
        (s) => Boolean(session?.storeName && s.name === session.storeName)
      ) ?? null
    const selfStore: PatrolTargetStore = matchedStore
      ? {
          id: matchedStore.id,
          name: matchedStore.name,
          region: [matchedStore.province, matchedStore.city].filter(Boolean).join(' · ') || '门店自检',
          address: matchedStore.address || '',
          scheduledDate: todayIsoDate()
        }
      : {
          id: `self-${session?.username || 'store'}`,
          name: session?.storeName || '当前门店',
          region: '门店自检',
          address: '',
          scheduledDate: todayIsoDate()
        }
    const selfReports = patrolReports.filter(
      (r) =>
        isSelfCheckReport(r) &&
        (r.storeId === selfStore.id ||
          r.storeName === selfStore.name ||
          (inspectorUsername && r.inspectorUsername === inspectorUsername))
    )
    const selfOverlayClass = mode === 'responsive' ? 'fixed' : 'absolute'

    return (
      <div className="space-y-3.5 pt-1">
        <div className="ios-card rounded-[20px] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[var(--ios-ink-3)]">门店管理层自检</div>
              <div className="mt-1 truncate text-[16px] font-bold text-[var(--ios-ink)]">
                {selfStore.name}
              </div>
              {selfStore.region ? (
                <div className="mt-0.5 truncate text-[11.5px] text-[var(--ios-ink-3)]">
                  {selfStore.region}
                </div>
              ) : null}
            </div>
            <span className="shrink-0 rounded-full bg-[var(--ios-surface-2)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[var(--ios-ink-2)]">
              已自检 {selfReports.length} 次
            </span>
          </div>

          <button
            type="button"
            onClick={() =>
              setFormTarget({
                category: 'offline',
                store: selfStore
              })
            }
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--primary,#4f46e5)] text-[13.5px] font-semibold text-white transition-transform active:scale-[0.985]"
          >
            <Ico name="clipboard" size={16} />
            <span>开始门店自检巡检</span>
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[12.5px] font-semibold text-[var(--ios-ink-2)]">历史自检记录</span>
            <span className="text-[11px] tabular-nums text-[var(--ios-ink-3)]">
              共 {selfReports.length} 条
            </span>
          </div>
          {selfReports.length === 0 ? (
            <div className="ios-card rounded-[20px] px-5 py-8 text-center text-[12.5px] text-[var(--ios-ink-3)]">
              暂无门店自检记录
            </div>
          ) : (
            selfReports.map((rep) => {
              const issueCount =
                rep.checklist?.filter((item) => !item.passed).length ?? 0
              return (
                <div key={rep.id} className="ios-card rounded-[18px] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13.5px] font-semibold text-[var(--ios-ink)]">
                      {rep.patrolDate} · {rep.inspectorName}
                    </span>
                    {typeof rep.score === 'number' ? (
                      <span className="shrink-0 rounded-full bg-[var(--ios-surface-2)] px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-[var(--primary,#4f46e5)]">
                        {rep.score} 分
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                    <span>{PATROL_CATEGORY_BY_KEY[rep.category].stageName}</span>
                    <span>·</span>
                    <span>{issueCount > 0 ? `异常 ${issueCount} 项` : '全部合格'}</span>
                  </div>
                  {rep.summary ? (
                    <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                      {rep.summary}
                    </p>
                  ) : null}
                </div>
              )
            })
          )}
        </div>

        <PatrolInspectFormModal
          key={formTarget ? `self-${formTarget.category}-${formTarget.store.id}` : 'self-closed'}
          open={Boolean(formTarget)}
          category={formTarget?.category ?? 'offline'}
          templateMode="self_check"
          store={formTarget?.store ?? null}
          inspectorName={`${inspectorName}（门店自检）`}
          inspectorUsername={inspectorUsername}
          overlayPositionClass={selfOverlayClass}
          onClose={() => setFormTarget(null)}
          onSubmitted={(rep) => {
            onNotice?.(`「${rep.storeName}」自检已提交至巡店后台`)
          }}
        />
      </div>
    )
  }

  const openingStageScope = (store: { scheduleId?: string }, stageKey: OpeningDayKey): string =>
    store.scheduleId ? `${store.scheduleId}:${stageKey}` : stageKey

  const getCheckIn = (
    category: 'opening' | 'offline',
    storeId: string,
    stageScope?: string
  ) => checkIns[patrolCheckInKey(category, storeId, inspectorKey, stageScope)]

  const handleQuickTestCheckIn = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem,
    stageScope?: string
  ) => {
    recordQuickTestCheckIn({
      category,
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      inspectorName,
      inspectorUsername,
      stageScope
    })
    onNotice?.(`「${store.name}」已签到到店`)
  }

  const handleCheckOut = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem,
    stageScope?: string
  ) => {
    recordPatrolCheckOut({
      category,
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      inspectorName,
      inspectorUsername,
      address: store.address,
      stageScope
    })
    onNotice?.(`「${store.name}」已签离`)
  }

  const openBypassModal = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem,
    stageScope?: string
  ) => {
    setBypassTarget({ category, store, stageScope })
    setBypassReason('')
  }

  const submitBypassApply = () => {
    if (!bypassTarget) return
    const reason = bypassReason.trim()
    if (!reason) {
      onNotice?.('请填写无法打卡原因')
      return
    }
    applyCheckInBypass({
      category: bypassTarget.category,
      storeId: bypassTarget.store.id,
      storeName: bypassTarget.store.name,
      region: bypassTarget.store.region,
      inspectorName,
      inspectorUsername,
      reason,
      stageScope: bypassTarget.stageScope
    })
    onNotice?.(`已向领导提交「${bypassTarget.store.name}」免打卡申请`)
    setBypassTarget(null)
  }

  const requestLocation = (store: PatrolStoreCardItem) => {
    setGeoStatus('locating')
    setGeoError('')
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('error')
      setGeoError('当前设备不支持定位，可填写现场位置后拍照打卡')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        setGeoLat(lat)
        setGeoLng(lng)
        if (store.lat !== undefined && store.lng !== undefined) {
          const [gLat, gLng] = wgs84ToGcj02(lat, lng)
          setGeoDistance(calcDistanceMeters(gLat, gLng, store.lat, store.lng))
        } else {
          setGeoDistance(undefined)
        }
        setGeoStatus('success')
      },
      () => {
        setGeoStatus('error')
        setGeoError('未获取定位，可使用测试「打卡」或提交「申请」')
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 15000 }
    )
  }

  const openGpsModal = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem,
    stageScope?: string
  ) => {
    setGpsTarget({ category, store, stageScope })
    setGeoLat(undefined)
    setGeoLng(undefined)
    setGeoDistance(undefined)
    setManualAddress(store.address || store.region)
    setPhotoDataUrl(null)
    setGeoError('')
    requestLocation(store)
  }

  const handleCapturePhoto = async (file: File | undefined) => {
    if (!file || !gpsTarget) return
    setPhotoBusy(true)
    try {
      const locationText =
        geoStatus === 'success' && geoLat !== undefined && geoLng !== undefined
          ? `${manualAddress || gpsTarget.store.address} (${geoLat}, ${geoLng})${
              geoDistance !== undefined ? ` · 距门店 ${formatDistance(geoDistance)}` : ''
            }`
          : manualAddress || gpsTarget.store.address || '现场打卡'
      const watermarked = await renderWatermarkCheckInPhoto(file, {
        storeName: gpsTarget.store.name,
        inspectorName,
        timestamp: nowTimestamp(true),
        locationLine: locationText
      })
      setPhotoDataUrl(watermarked)
    } catch {
      onNotice?.('照片水印生成失败，请重试')
    } finally {
      setPhotoBusy(false)
      if (cameraInputRef.current) cameraInputRef.current.value = ''
    }
  }

  const confirmGpsCheckIn = () => {
    if (!gpsTarget) return
    if (!photoDataUrl) {
      onNotice?.('请先拍摄门店现场水印照片')
      return
    }
    recordGpsCheckIn({
      category: gpsTarget.category,
      storeId: gpsTarget.store.id,
      storeName: gpsTarget.store.name,
      region: gpsTarget.store.region,
      inspectorName,
      inspectorUsername,
      address: manualAddress.trim() || gpsTarget.store.address,
      photoDataUrl,
      stageScope: gpsTarget.stageScope
    })
    onNotice?.(`「${gpsTarget.store.name}」定位水印打卡成功`)
    setGpsTarget(null)
  }

  const enterPatrolForm = (
    category: PatrolCategory,
    store: PatrolStoreCardItem,
    openingDay?: OpeningDayKey
  ) => {
    const stageScope =
      category === 'opening' && openingDay ? openingStageScope(store, openingDay) : undefined
    const checkIn =
      category === 'online' ? undefined : getCheckIn(category, store.id, stageScope)
    if (category === 'offline' && !isPatrolUnlocked(checkIn)) {
      onNotice?.('请先完成打卡，或点击「申请」经上级批准后再进入')
      return
    }
    const nextTarget = {
      category,
      store: {
        id: store.id,
        name: store.name,
        region: store.region,
        address: store.address,
        scheduledDate: store.scheduledDate,
        scheduleId: store.scheduleId
      },
      openingDay,
      stageScope,
      checkIn
    }
    setFormTarget(nextTarget)
    if (accessRole === 'supervisor') {
      saveActivePatrolFormSession(nextTarget)
    }
  }

  const overlayPositionClass = mode === 'responsive' ? 'fixed inset-0' : 'absolute inset-0'

  const activeTabIndex =
    viewMode === 'reports'
      ? 3
      : Math.max(0, PATROL_CATEGORIES.findIndex((c) => c.key === activeModule))

  return (
    <div className="space-y-4 pt-1">
      {/* 统一四档切换：开店 / 线下 / 线上 / 已提交（纯 CSS 滑块锁死容器坐标） */}
      <div
        role="tablist"
        aria-label="巡店板块"
        className="relative grid grid-cols-4 rounded-[15px] bg-[var(--ios-surface-2)] p-1"
      >
        <span
          aria-hidden="true"
          style={{
            width: 'calc((100% - 8px) / 4)',
            transform: `translate3d(${activeTabIndex * 100}%, 0, 0)`
          }}
          className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-[11px] bg-[var(--ios-surface)] shadow-[0_2px_8px_rgba(15,23,42,0.07)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        {PATROL_CATEGORIES.map((cat) => {
          const active = viewMode === 'work' && activeModule === cat.key
          const shortLabel = cat.moduleLabel.replace('巡检', '')
          return (
            <button
              key={cat.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setViewMode('work')
                setActiveModule(cat.key)
                setSearchKeyword('')
                setRemoteSearchStores([])
              }}
              className={`relative z-10 flex items-center justify-center gap-1 whitespace-nowrap rounded-[11px] py-2 text-[12px] font-semibold transition-colors active:scale-[0.985] ${
                active ? 'text-[var(--ios-ink)]' : 'text-[var(--ios-ink-3)]'
              }`}
            >
              <span>{shortLabel}</span>
              <span
                className={`font-mono text-[10.5px] font-semibold tabular-nums ${
                  active ? 'text-[var(--ios-orange)]' : 'text-[var(--ios-ink-3)]/80'
                }`}
              >
                {moduleCounts[cat.key]}
              </span>
            </button>
          )
        })}
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'reports'}
          onClick={() => {
            setViewMode('reports')
            void refreshCloudStateIfChanged().catch(() => undefined)
          }}
          className={`relative z-10 flex items-center justify-center gap-1 whitespace-nowrap rounded-[11px] py-2 text-[12px] font-semibold transition-colors active:scale-[0.985] ${
            viewMode === 'reports' ? 'text-[var(--ios-ink)]' : 'text-[var(--ios-ink-3)]'
          }`}
        >
          <span>已提交</span>
          <span
            className={`font-mono text-[10.5px] font-semibold tabular-nums ${
              viewMode === 'reports' ? 'text-[var(--ios-orange)]' : 'text-[var(--ios-ink-3)]/80'
            }`}
          >
            {mySubmittedEntries.length}
          </span>
        </button>
      </div>

      {viewMode === 'work' ? (
        <>

          {/* 搜索栏（线下巡检与线上巡检常驻搜索框，按需从后端拉取；开店巡检超过3家或搜索时显示） */}
          {activeModule !== 'opening' || currentList.length > 3 || searchKeyword ? (
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--ios-ink-3)]">
                <Ico name="search" size={14} />
              </span>
              <input
                type="search"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="输入门店名称或城市搜索…"
                className="h-10 w-full rounded-2xl bg-[var(--ios-surface)] pr-3 pl-9 text-[13px] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
              />
            </div>
          ) : null}

          {/* 门店任务列表 */}
          {activeModule === 'offline' && !searchKeyword.trim() && currentList.length === 0 ? (
            <div className="ios-card flex min-h-[200px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
                <Ico name="search" size={20} />
              </div>
              <p className="text-[14px] font-semibold text-[var(--ios-ink)]">
                搜索门店开始线下巡检
              </p>
            </div>
          ) : activeModule === 'offline' && remoteSearching && currentList.length === 0 ? (
            <div className="ios-card flex min-h-[160px] items-center justify-center rounded-[22px] px-6 py-10 text-[13px] text-[var(--ios-ink-3)]">
              正在检索门店…
            </div>
          ) : currentList.length === 0 ? (
            <div className="ios-card flex min-h-[220px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
                <Ico name="store" size={20} />
              </div>
              <p className="text-[14px] font-semibold text-[var(--ios-ink)]">
                {activeModule === 'opening'
                  ? '暂无分配给您的开店巡检门店'
                  : activeModule === 'online'
                    ? searchKeyword.trim()
                      ? `未找到已生成线上巡检的「${searchKeyword.trim()}」`
                      : '暂无待处理的线上巡检任务'
                    : '未找到匹配门店'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {currentList.map((store) => {
                if (activeModule === 'opening') {
                  const submittedReportsByDay: Partial<Record<OpeningDayKey, PatrolReportRecord>> = {}
                  for (const rep of patrolReports) {
                    if (rep.category !== 'opening') continue
                    if (store.scheduleId) {
                      if (rep.openingData?.scheduleId !== store.scheduleId) continue
                    } else if (rep.storeId !== store.id && rep.storeName !== store.name) {
                      continue
                    }
                    const dayKey = rep.openingData?.day
                    if (
                      dayKey &&
                      (!submittedReportsByDay[dayKey] ||
                        rep.submittedAt > submittedReportsByDay[dayKey]!.submittedAt)
                    ) {
                      submittedReportsByDay[dayKey] = rep
                    }
                  }
                  return (
                    <OpeningStoreStepCard
                      key={`opening-${store.scheduleId || store.id}`}
                      store={store}
                      showSupervisor={isFullScope}
                      submittedReportsByDay={submittedReportsByDay}
                      getStageCheckIn={(stageKey) =>
                        getCheckIn('opening', store.id, openingStageScope(store, stageKey))
                      }
                      onQuickCheckIn={(stageKey) =>
                        handleQuickTestCheckIn(
                          'opening',
                          store,
                          openingStageScope(store, stageKey)
                        )
                      }
                      onOpenGpsCheckIn={(stageKey) =>
                        openGpsModal('opening', store, openingStageScope(store, stageKey))
                      }
                      onOpenBypassCheckIn={(stageKey) =>
                        openBypassModal('opening', store, openingStageScope(store, stageKey))
                      }
                      onApproveBypass={(checkInKey) => {
                        reviewCheckInBypass(checkInKey, 'approved', '上级领导(测试批准)')
                        onNotice?.(`已批准「${store.name}」免打卡进入`)
                      }}
                      onCheckOut={(stageKey) =>
                        handleCheckOut('opening', store, openingStageScope(store, stageKey))
                      }
                      onOpenStageForm={(stageKey) =>
                        enterPatrolForm('opening', store, stageKey)
                      }
                    />
                  )
                }

                const needsCheckIn = activeModule !== 'online'
                const checkIn = needsCheckIn
                  ? getCheckIn(activeModule as 'opening' | 'offline', store.id)
                  : undefined
                const unlocked = !needsCheckIn || isPatrolUnlocked(checkIn)
                const isPendingApproval = checkIn?.status === 'pending_approval'
                const isRejected = checkIn?.status === 'rejected'
                const storeVisits = needsCheckIn
                  ? patrolVisits.filter(
                      (v) =>
                        v.category === activeModule &&
                        v.storeId === store.id &&
                        (v.inspectorUsername || v.inspectorName).trim().toLowerCase() ===
                          inspectorKey.trim().toLowerCase()
                    )
                  : []
                const latestVisit = storeVisits[0]
                const storeFocusTasks =
                  activeModule === 'offline'
                    ? getActiveFocusTasksForStore(patrolFocusTasks, {
                        name: store.name,
                        region: store.region
                      })
                    : []
                const storeSpecialTasks =
                  activeModule === 'offline'
                    ? patrolRectifyTasks.filter(
                        (t) =>
                          t.status === 'escalated_special' &&
                          ((t.storeId && t.storeId === store.id) ||
                            t.storeName.trim() === store.name.trim())
                      )
                    : []

                return (
                  <div key={`${activeModule}-${store.id}`} className="ios-card rounded-[22px] p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Ico name="store" size={14} className="shrink-0 text-[var(--ios-orange)]" />
                          <h3 className="truncate text-[14px] font-bold text-[var(--ios-ink)]">
                            {store.name}
                          </h3>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                          {store.region}
                          {store.address && store.address !== store.region
                            ? ` · ${store.address}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {needsCheckIn ? (
                          checkIn?.status === 'checked_in' ? (
                            <span className="rounded-full bg-[var(--ios-lime-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)]">
                              在店中
                            </span>
                          ) : checkIn?.status === 'approved' ? (
                            <span className="rounded-full bg-[var(--ios-lime-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)]">
                              已特批
                            </span>
                          ) : isPendingApproval ? (
                            <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                              审批中
                            </span>
                          ) : isRejected ? (
                            <span className="rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                              已驳回
                            </span>
                          ) : (
                            <span className="rounded-full bg-[var(--ios-surface-2)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--ios-ink-3)]">
                              待签到
                            </span>
                          )
                        ) : (
                          <span className="rounded-full bg-[var(--ios-surface-2)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--ios-ink-2)]">
                            免打卡
                          </span>
                        )}
                      </div>
                    </div>

                    {storeFocusTasks.length > 0 || storeSpecialTasks.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {storeSpecialTasks.map((st) => (
                          <span
                            key={st.id}
                            className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:bg-rose-500/18 dark:text-rose-300"
                          >
                            <span>
                              {st.isManualSpecial ? '稽核专项' : '专项巡检'}
                              {st.issues[0] ? ` · ${st.issues[0]}` : ''}
                            </span>
                          </span>
                        ))}
                        {storeFocusTasks.map((ft) => (
                          <span
                            key={ft.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--primary,#4f46e5)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary,#4f46e5)] dark:bg-[#637BFF]/18 dark:text-[#9BB0FF]"
                          >
                            <Ico name="thumbtack" size={10} />
                            <span>重点 · {ft.itemTitle}</span>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                      {store.scheduleRange ? (
                        <span className="inline-flex items-center gap-1">
                          <Ico name="calendar" size={11} />
                          {store.scheduleRange}
                        </span>
                      ) : null}
                      {store.supervisorName && isFullScope ? (
                        <span>督导：{store.supervisorName}</span>
                      ) : null}
                      {checkIn?.checkedInAt ? (
                        <span className="text-[var(--ios-ink-2)]">
                          本次签到 {checkIn.checkedInAt.slice(11, 16)}
                        </span>
                      ) : latestVisit?.checkOutAt ? (
                        <span>
                          上次签离 {latestVisit.checkOutAt.slice(5, 16)}
                        </span>
                      ) : null}
                      {storeVisits.length > 0 ? (
                        <span className="font-medium text-[var(--ios-ink-2)]">
                          到店 {storeVisits.length} 次
                        </span>
                      ) : null}
                    </div>

                    {/* 审批中时：展示申请原因 + 测试批准按钮 */}
                    {isPendingApproval && checkIn ? (
                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-amber-500/10 px-3 py-2 text-[11.5px]">
                        <span className="min-w-0 truncate text-amber-600 dark:text-amber-300">
                          申请原因：{checkIn.applyReason}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            reviewCheckInBypass(checkIn.key, 'approved', '上级领导(测试批准)')
                            onNotice?.(`已批准「${store.name}」免打卡进入`)
                          }}
                          className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white active:scale-95"
                        >
                          批准
                        </button>
                      </div>
                    ) : null}

                    {/* 操作栏：未签到显示签到；在店中支持填写报告与签离 */}
                    {needsCheckIn ? (
                      <div className="flex items-center gap-2 pt-0.5">
                        {!unlocked ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickTestCheckIn(
                                  activeModule as 'opening' | 'offline',
                                  store
                                )
                              }
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[12px] bg-[var(--ios-lime)] px-3.5 text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)] transition-transform active:scale-[0.985]"
                            >
                              签到
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openGpsModal(activeModule as 'opening' | 'offline', store)
                              }
                              aria-label="定位水印签到"
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-[12px] bg-[var(--ios-surface-2)] px-2.5 text-[12px] font-semibold text-[var(--ios-ink)] transition-transform active:scale-[0.985]"
                            >
                              <Ico name="pin" size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openBypassModal(activeModule as 'opening' | 'offline', store)
                              }
                              className="inline-flex min-h-[38px] items-center justify-center rounded-[12px] bg-amber-500/15 px-3 text-[12px] font-semibold text-amber-600 dark:text-amber-400 transition-transform active:scale-[0.985]"
                            >
                              申请
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleCheckOut(activeModule as 'opening' | 'offline', store)
                            }
                            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--ios-surface-2)] px-3.5 text-[12.5px] font-semibold text-[var(--ios-ink)] transition-transform active:scale-[0.985]"
                          >
                            签离
                          </button>
                        )}

                        {(() => {
                          const canEnterForm = unlocked
                          return (
                            <button
                              type="button"
                              disabled={!canEnterForm}
                              onClick={() => enterPatrolForm(activeModule, store)}
                              className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[12px] text-[12.5px] font-bold transition-all active:scale-[0.985] ${
                                canEnterForm
                                  ? 'bg-[var(--ios-lime)] text-[var(--ios-lime-ink,#ffffff)]'
                                  : 'cursor-not-allowed bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)] opacity-60'
                              }`}
                            >
                              <Ico name={canEnterForm ? 'clipboard' : 'lock'} size={13} />
                              <span>
                                {canEnterForm
                                  ? activeModule === 'offline' &&
                                    hasOfflinePatrolDraft(store.id, store.name, store.scheduledDate)
                                    ? '继续填写线下巡检'
                                    : `进入${PATROL_CATEGORY_BY_KEY[activeModule].moduleLabel}`
                                  : '签到后进入'}
                              </span>
                            </button>
                          )
                        })()}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => enterPatrolForm('online', store)}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--ios-lime)] text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)] transition-transform active:scale-[0.985]"
                      >
                        <Ico name="clipboard" size={13} />
                        <span>开始线上巡检</span>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      ) : (
        /* ==================== 已提交报告记录（只读状态 + 一键总结复制群发话术） ==================== */
        <div className="space-y-3">
          {displayedEntries.length === 0 ? (
            <div className="ios-card rounded-[22px] px-5 py-10 text-center text-[13px] text-[var(--ios-ink-3)]">
              暂无已提交巡检报告
            </div>
          ) : (
            displayedEntries.map((entry) => {
              if (entry.kind === 'opening_group') {
                const isSummaryOpen = expandedSummaryId === entry.id
                const summaryScript = isSummaryOpen ? buildOpeningGroupSummary(entry) : ''
                return (
                  <div key={entry.id} className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded-full bg-[var(--ios-lime-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ios-orange)]">
                            开店报告
                          </span>
                          <h4 className="truncate text-[13.5px] font-bold text-[var(--ios-ink)]">
                            {entry.storeName}
                          </h4>
                        </div>
                        <p className="mt-1 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                          {entry.latestSubmittedAt} · 已完成 {entry.submittedCount}/5 阶段
                        </p>
                      </div>
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          entry.isClosed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : entry.submittedCount === OPENING_STAGE_META.length
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                        }`}
                      >
                        {entry.isClosed
                          ? '已闭环'
                          : entry.submittedCount === OPENING_STAGE_META.length
                            ? '待签字'
                            : `进行中 ${entry.submittedCount}/5`}
                      </span>
                    </div>

                    {/* 5 阶段完成状态条 */}
                    <div className="flex flex-wrap gap-1.5">
                      {OPENING_STAGE_META.map((stage) => {
                        const done = Boolean(entry.stages[stage.key])
                        return (
                          <span
                            key={stage.key}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              done
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]/70'
                            }`}
                          >
                            {done ? <Ico name="check" size={11} /> : null}
                            <span>{stage.label}</span>
                          </span>
                        )
                      })}
                    </div>

                    {/* 底部操作栏：一键总结 */}
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--ios-border)] pt-2.5">
                      <span className="text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                        {entry.isClosed
                          ? `门店${entry.signerRole ?? '店长'}已签字确认`
                          : `已完成 ${entry.submittedCount}/5 阶段`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSummaryId((prev) => (prev === entry.id ? null : entry.id))
                        }
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition active:scale-95 ${
                          isSummaryOpen
                            ? 'bg-[var(--ios-surface-2)] text-[var(--ios-ink)]'
                            : 'bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]'
                        }`}
                      >
                        <Ico name="file" size={12} />
                        <span>{isSummaryOpen ? '收起总结' : '一键总结'}</span>
                      </button>
                    </div>

                    {/* 展开的开店带教总结与一键复制群发话术区 */}
                    {isSummaryOpen ? (
                      <div className="space-y-2.5 rounded-[14px] bg-[var(--ios-surface-2)] p-3">
                        <pre className="whitespace-pre-wrap break-words font-sans text-[12px] leading-[1.6] text-[var(--ios-ink)] select-text">
                          {summaryScript}
                        </pre>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(summaryScript)
                            onNotice?.(
                              ok
                                ? '已复制群发话术，可直接粘贴发群'
                                : '复制失败，请长按上方文字手动复制'
                            )
                          }}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[11px] bg-[var(--primary,#4f46e5)] text-[12.5px] font-semibold text-white transition active:scale-[0.985]"
                        >
                          <Ico name="check" size={13} />
                          <span>一键复制群发话术</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                )
              }

              const rep = entry.report
              const cat = PATROL_CATEGORY_BY_KEY[rep.category]
              const isSummaryOpen = expandedSummaryId === rep.id
              const failedCount = (rep.checklist ?? []).filter(
                (c) => !c.passed && !c.notApplicable
              ).length
              const summaryScript = isSummaryOpen ? buildPatrolGroupSummary(rep) : ''
              return (
                <div key={rep.id} className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-[var(--ios-lime-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ios-orange)]">
                          {cat.stageName}
                        </span>
                        <h4 className="truncate text-[13.5px] font-bold text-[var(--ios-ink)]">
                          {rep.storeName}
                        </h4>
                      </div>
                      <p className="mt-1 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                        {rep.submittedAt} · 已读只读
                      </p>
                    </div>
                    {rep.score !== undefined ? (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular-nums ${
                          rep.score >= 90
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : rep.score >= 80
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {rep.score} 分
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                    {rep.summary}
                  </p>

                  {/* 底部操作栏：一键总结 */}
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--ios-border)] pt-2.5">
                    <span className="text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                      {failedCount > 0 ? `扣分 / 异常 ${failedCount} 项` : '无扣分项'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSummaryId((prev) => (prev === rep.id ? null : rep.id))
                      }
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition active:scale-95 ${
                        isSummaryOpen
                          ? 'bg-[var(--ios-surface-2)] text-[var(--ios-ink)]'
                          : 'bg-[var(--primary,#4f46e5)]/14 text-[var(--primary,#4f46e5)]'
                      }`}
                    >
                      <Ico name="file" size={12} />
                      <span>{isSummaryOpen ? '收起总结' : '一键总结'}</span>
                    </button>
                  </div>

                  {/* 展开的扣分总结与一键复制群发话术区 */}
                  {isSummaryOpen ? (
                    <div className="space-y-2.5 rounded-[14px] bg-[var(--ios-surface-2)] p-3">
                      <pre className="whitespace-pre-wrap break-words font-sans text-[12px] leading-[1.6] text-[var(--ios-ink)] select-text">
                        {summaryScript}
                      </pre>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(summaryScript)
                          onNotice?.(
                            ok ? '已复制群发话术，可直接粘贴发群' : '复制失败，请长按上方文字手动复制'
                          )
                        }}
                        className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-[11px] bg-[var(--primary,#4f46e5)] text-[12.5px] font-semibold text-white transition active:scale-[0.985]"
                      >
                        <Ico name="check" size={13} />
                        <span>一键复制群发话术</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
          {olderEntryCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowAllSubmitted((v) => !v)}
              className="flex h-10 w-full items-center justify-center rounded-[14px] bg-[var(--ios-surface-2)] text-[12px] font-semibold text-[var(--ios-ink-3)] transition active:scale-[0.985]"
            >
              {showAllSubmitted ? '仅看近 7 天' : `查看更早记录 (${olderEntryCount})`}
            </button>
          ) : null}
        </div>
      )}

      {/* ==================== 巡检表单弹窗（开店 / 线下 / 线上） ==================== */}
      {(() => {
        const activeStageScope =
          formTarget?.stageScope ??
          (formTarget?.category === 'opening' && formTarget.openingDay
            ? openingStageScope(formTarget.store, formTarget.openingDay)
            : undefined)
        const liveFormCheckIn =
          formTarget && formTarget.category !== 'online'
            ? getCheckIn(formTarget.category, formTarget.store.id, activeStageScope)
            : formTarget?.checkIn
        const formStoreCard: PatrolStoreCardItem | null = formTarget
          ? {
              ...formTarget.store,
              lat: storeById.get(formTarget.store.id)?.lat,
              lng: storeById.get(formTarget.store.id)?.lng,
              checkInRadius:
                storeById.get(formTarget.store.id)?.checkInRadius ??
                DEFAULT_CHECKIN_RADIUS_METERS
            }
          : null
        const isOpeningForm = formTarget?.category === 'opening' && Boolean(formStoreCard)
        return (
          <PatrolInspectFormModal
            key={
              formTarget
                ? `${formTarget.category}-${formTarget.store.scheduleId || formTarget.store.id}-${formTarget.openingDay || 'all'}`
                : 'closed'
            }
            open={Boolean(formTarget)}
            category={formTarget?.category ?? 'opening'}
            store={formTarget?.store ?? null}
            inspectorName={inspectorName}
            inspectorUsername={inspectorUsername}
            checkInRecord={liveFormCheckIn}
            initialOpeningDay={formTarget?.openingDay}
            lockOpeningDay={formTarget?.category === 'opening' && Boolean(formTarget?.openingDay)}
            overlayPositionClass={overlayPositionClass}
            onQuickCheckIn={
              isOpeningForm && formStoreCard
                ? () => handleQuickTestCheckIn('opening', formStoreCard, activeStageScope)
                : undefined
            }
            onOpenGpsCheckIn={
              isOpeningForm && formStoreCard
                ? () => openGpsModal('opening', formStoreCard, activeStageScope)
                : undefined
            }
            onOpenBypassCheckIn={
              isOpeningForm && formStoreCard
                ? () => openBypassModal('opening', formStoreCard, activeStageScope)
                : undefined
            }
            onApproveBypass={
              isOpeningForm && liveFormCheckIn && formStoreCard
                ? () => {
                    reviewCheckInBypass(
                      liveFormCheckIn.key,
                      'approved',
                      '上级领导(测试批准)'
                    )
                    onNotice?.(`已批准「${formStoreCard.name}」免打卡进入`)
                  }
                : undefined
            }
            onClose={() => {
              clearActivePatrolFormSession()
              setFormTarget(null)
            }}
            onSubmitted={(rep) => {
              clearActivePatrolFormSession()
              if (
                rep.category === 'opening' &&
                rep.openingData?.day === 'wrap' &&
                rep.storeSignatureDataUrl
              ) {
                if (liveFormCheckIn && isPatrolUnlocked(liveFormCheckIn) && formStoreCard) {
                  recordPatrolCheckOut({
                    category: 'opening',
                    storeId: formStoreCard.id,
                    storeName: formStoreCard.name,
                    region: formStoreCard.region,
                    inspectorName,
                    inspectorUsername,
                    address: formStoreCard.address,
                    stageScope: activeStageScope
                  })
                }
                onNotice?.(`「${rep.storeName}」开店巡检已完成并签字闭环，已移至「已提交」`)
                return
              }
              const stageLabel = PATROL_CATEGORY_BY_KEY[rep.category].stageName
              onNotice?.(`「${rep.storeName}」已提交至巡店后台 · ${stageLabel}`)
            }}
          />
        )
      })()}

      {/* ==================== 无法打卡 · 申请上级领导批准弹窗 ==================== */}
      <AnimatePresence>
        {bypassTarget ? (
          <motion.div
            key="bypass-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={BACKDROP_TRANSITION}
            onClick={() => setBypassTarget(null)}
            className={`${overlayPositionClass} z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={SPRING_PANEL}
              onClick={(e) => e.stopPropagation()}
              className="ios-card w-full max-w-[380px] rounded-[24px] p-4 text-left text-[var(--ios-ink)] shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">申请免打卡进入</h3>
                <button
                  type="button"
                  onClick={() => setBypassTarget(null)}
                  className="grid h-7 w-7 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)]"
                >
                  ×
                </button>
              </div>
              <p className="mb-2.5 text-[12px] text-[var(--ios-ink-3)]">
                门店：{bypassTarget.store.name}
              </p>
              <textarea
                rows={3}
                value={bypassReason}
                onChange={(e) => setBypassReason(e.target.value)}
                placeholder="请说明无法打卡原因（如定位偏差、商场信号弱、临时调整等）…"
                className="w-full resize-none rounded-2xl bg-[var(--ios-surface-2)] px-3 py-2.5 text-[12.5px] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
              />
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBypassTarget(null)}
                  className="min-h-[40px] rounded-2xl bg-[var(--ios-surface-2)] text-[12.5px] font-semibold text-[var(--ios-ink)] active:scale-[0.985]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={submitBypassApply}
                  className="min-h-[40px] rounded-2xl bg-[var(--ios-lime)] text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)] active:scale-[0.985]"
                >
                  提交领导审批
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* ==================== 定位水印打卡弹窗 ==================== */}
      <AnimatePresence>
        {gpsTarget ? (
          <motion.div
            key="gps-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={BACKDROP_TRANSITION}
            onClick={() => setGpsTarget(null)}
            className={`${overlayPositionClass} z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={SPRING_PANEL}
              onClick={(e) => e.stopPropagation()}
              className="ios-card flex max-h-[86%] w-full max-w-[400px] flex-col rounded-[24px] p-4 text-left text-[var(--ios-ink)] shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">定位水印打卡</h3>
                  <p className="text-[11px] text-[var(--ios-ink-3)]">{gpsTarget.store.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setGpsTarget(null)}
                  className="grid h-7 w-7 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)]"
                >
                  ×
                </button>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto">
                <MobileCheckInMap
                  storeName={gpsTarget.store.name}
                  storeLat={gpsTarget.store.lat}
                  storeLng={gpsTarget.store.lng}
                  userLat={geoLat}
                  userLng={geoLng}
                  radiusMeters={gpsTarget.store.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS}
                />
                {geoStatus === 'locating' ? (
                  <p className="text-[11.5px] text-[var(--ios-ink-3)]">正在获取定位…</p>
                ) : geoDistance !== undefined ? (
                  <p className="text-[11.5px] text-emerald-500">
                    当前距门店约 {formatDistance(geoDistance)}
                  </p>
                ) : null}
                {geoError ? (
                  <p className="text-[11.5px] text-amber-500">{geoError}</p>
                ) : null}
                <input
                  type="text"
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="现场地址"
                  className="w-full rounded-xl bg-[var(--ios-surface-2)] px-3 py-2 text-[12px] text-[var(--ios-ink)] focus:outline-none"
                />
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--ios-surface-2)] text-[12.5px] font-semibold text-[var(--ios-ink)] active:scale-[0.985]"
                  >
                    <Ico name="camera" size={14} />
                    <span>{photoBusy ? '正在生成水印…' : photoDataUrl ? '重拍水印照' : '拍摄现场水印照'}</span>
                  </button>
                  {photoDataUrl ? (
                    <img
                      src={photoDataUrl}
                      alt="水印照预览"
                      className="max-h-40 w-full rounded-2xl object-cover"
                    />
                  ) : null}
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleCapturePhoto(e.target.files?.[0])}
                  />
                </div>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGpsTarget(null)}
                  className="min-h-[40px] rounded-2xl bg-[var(--ios-surface-2)] text-[12.5px] font-semibold text-[var(--ios-ink)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={confirmGpsCheckIn}
                  className="min-h-[40px] rounded-2xl bg-[var(--ios-lime)] text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)]"
                >
                  确认打卡
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

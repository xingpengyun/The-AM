import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileCheckInMap, { wgs84ToGcj02 } from '@/components/MobileCheckInMap'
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
  isPatrolUnlocked,
  isSelfCheckReport,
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
    lines.push('', '请店长对照以上明细及时整改落实，完成后在群内拍照反馈，辛苦配合！')
  } else if (rep.issues?.trim()) {
    lines.push('', '待整改明细：', rep.issues.trim(), '', '请店长及时跟进整改并在群内反馈！')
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
  } | null>(() => (accessRole === 'supervisor' ? loadActivePatrolFormSession() : null))

  /* 申请上级批准弹窗 */
  const [bypassTarget, setBypassTarget] = useState<{
    category: 'opening' | 'offline'
    store: PatrolStoreCardItem
  } | null>(null)
  const [bypassReason, setBypassReason] = useState('')

  /* GPS 定位水印打卡弹窗 */
  const [gpsTarget, setGpsTarget] = useState<{
    category: 'opening' | 'offline'
    store: PatrolStoreCardItem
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

  /* 1. 开店巡检门店列表：严格仅显示分配给当前督导的筹备开店门店 */
  const openingStores = useMemo<PatrolStoreCardItem[]>(() => {
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const item of ganttItems) {
      if (item.taskKind === 'inspection' || item.taskKind === 'teaching' || item.taskKind === 'special') continue
      if (!itemBelongsToMe(item)) continue
      if (seen.has(item.storeId)) continue
      seen.add(item.storeId)
      const s = storeById.get(item.storeId)
      const region = s
        ? [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
        : '筹备中'
      list.push({
        id: item.storeId,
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
  }, [ganttItems, myLaneIds, isFullScope, storeById, laneNameById, inspectorName])

  /* 2. 线下巡检门店列表：包含已排期的例行巡检与专项巡检任务；若无排期则显示名下营业中门店 */
  const offlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const item of ganttItems) {
      if (item.taskKind !== 'inspection' && item.taskKind !== 'special') continue
      if (!itemBelongsToMe(item)) continue
      if (seen.has(item.storeId)) continue
      seen.add(item.storeId)
      const s = storeById.get(item.storeId)
      const region = s
        ? [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
        : '营业中'
      list.push({
        id: item.storeId,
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
      if (!isFullScope && s.regionalManager?.trim() !== dname) continue
      seen.add(s.id)
      const region = [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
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
  }, [ganttItems, allStoreRecords, myLaneIds, isFullScope, storeById, laneNameById, inspectorName])

  /* 3. 线上巡检门店列表：仅来自线下巡检闭环满 7 天后自动生成的待巡检任务 */
  const onlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const uname = (inspectorUsername ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const task of onlinePatrolTasks) {
      if (getEffectiveOnlineTaskStatus(task) !== 'ready') continue
      const s = storeById.get(task.storeId)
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
        }>(`/api/stores?keyword=${encodeURIComponent(kw)}&page=1&pageSize=20`)
        if (cancelled) return
        if (res?.ok && Array.isArray(res.data?.items)) {
          const mapped: PatrolStoreCardItem[] = res.data.items
            .filter((s) => s.status !== '闭店')
            .filter((s) => {
              if (isFullScope) return true
              const localMatch = storeById.get(s.id)
              const region = [s.province || localMatch?.province, s.city || localMatch?.city]
                .filter(Boolean)
                .join(' · ')
              const mgr = s.regionalManager || localMatch?.regionalManager
              return (
                offlineStores.some((o) => o.id === s.id) ||
                patrolScope.matchesStoreName(s.name, mgr, s.id, region)
              )
            })
            .map((s) => {
              const localMatch = storeById.get(s.id)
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
  }, [activeModule, searchKeyword, storeById, isFullScope, offlineStores, patrolScope])

  const currentList = useMemo(() => {
    if (activeModule === 'offline') {
      return remoteSearchStores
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
  }, [activeModule, openingStores, onlineStores, remoteSearchStores, searchKeyword])

  /* 移动端「已提交」仅展示当前账号本人提交的巡检记录 */
  const myReports = useMemo(() => {
    const uname = (inspectorUsername ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    return patrolReports.filter((r) => {
      if (r.inspectorUsername && uname) {
        return r.inspectorUsername.trim().toLowerCase() === uname
      }
      return Boolean(dname && r.inspectorName.trim() === dname)
    })
  }, [patrolReports, inspectorUsername, inspectorName])

  /* 默认仅显示近 7 天记录（若全部早于 7 天则兜底展示最近 10 条），避免列表无限膨胀 */
  const recentMyReports = useMemo(() => {
    const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000
    const within7Days = myReports.filter((r) => {
      const ts = Date.parse((r.submittedAt || r.patrolDate).replace(' ', 'T'))
      return Number.isNaN(ts) || ts >= cutoffMs
    })
    return within7Days.length > 0 ? within7Days : myReports.slice(0, 10)
  }, [myReports])

  const displayedReports = showAllSubmitted ? myReports : recentMyReports
  const olderReportCount = Math.max(0, myReports.length - recentMyReports.length)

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

  const getCheckIn = (category: 'opening' | 'offline', storeId: string) =>
    checkIns[patrolCheckInKey(category, storeId, inspectorKey)]

  const handleQuickTestCheckIn = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem
  ) => {
    recordQuickTestCheckIn({
      category,
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      inspectorName,
      inspectorUsername
    })
    onNotice?.(`「${store.name}」已签到到店`)
  }

  const handleCheckOut = (
    category: 'opening' | 'offline',
    store: PatrolStoreCardItem
  ) => {
    recordPatrolCheckOut({
      category,
      storeId: store.id,
      storeName: store.name,
      region: store.region,
      inspectorName,
      inspectorUsername,
      address: store.address
    })
    onNotice?.(`「${store.name}」已签离`)
  }

  const openBypassModal = (category: 'opening' | 'offline', store: PatrolStoreCardItem) => {
    setBypassTarget({ category, store })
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
      reason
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

  const openGpsModal = (category: 'opening' | 'offline', store: PatrolStoreCardItem) => {
    setGpsTarget({ category, store })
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
      photoDataUrl
    })
    onNotice?.(`「${gpsTarget.store.name}」定位水印打卡成功`)
    setGpsTarget(null)
  }

  const enterPatrolForm = (category: PatrolCategory, store: PatrolStoreCardItem) => {
    const checkIn = category === 'online' ? undefined : getCheckIn(category, store.id)
    if (category !== 'online' && !isPatrolUnlocked(checkIn)) {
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
        scheduledDate: store.scheduledDate
      },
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
            {myReports.length}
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
          {activeModule === 'offline' && !searchKeyword.trim() ? (
            <div className="ios-card flex min-h-[200px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
                <Ico name="search" size={20} />
              </div>
              <p className="text-[14px] font-semibold text-[var(--ios-ink)]">
                搜索门店开始线下巡检
              </p>
            </div>
          ) : activeModule === 'offline' && remoteSearching ? (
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

                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => enterPatrolForm(activeModule, store)}
                          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[12px] text-[12.5px] font-bold transition-all active:scale-[0.985] ${
                            unlocked
                              ? 'bg-[var(--ios-lime)] text-[var(--ios-lime-ink,#ffffff)]'
                              : 'cursor-not-allowed bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)] opacity-60'
                          }`}
                        >
                          <Ico name={unlocked ? 'clipboard' : 'lock'} size={13} />
                          <span>
                            {unlocked
                              ? activeModule === 'offline' &&
                                hasOfflinePatrolDraft(store.id, store.name, store.scheduledDate)
                                ? '继续填写线下巡检'
                                : `进入${PATROL_CATEGORY_BY_KEY[activeModule].moduleLabel}`
                              : '签到后进入'}
                          </span>
                        </button>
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
          {displayedReports.length === 0 ? (
            <div className="ios-card rounded-[22px] px-5 py-10 text-center text-[13px] text-[var(--ios-ink-3)]">
              暂无已提交巡检报告
            </div>
          ) : (
            displayedReports.map((rep) => {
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
          {olderReportCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowAllSubmitted((v) => !v)}
              className="flex h-10 w-full items-center justify-center rounded-[14px] bg-[var(--ios-surface-2)] text-[12px] font-semibold text-[var(--ios-ink-3)] transition active:scale-[0.985]"
            >
              {showAllSubmitted ? '仅看近 7 天' : `查看更早记录 (${olderReportCount})`}
            </button>
          ) : null}
        </div>
      )}

      {/* ==================== 巡检表单弹窗（开店 / 线下 / 线上） ==================== */}
      <PatrolInspectFormModal
        key={formTarget ? `${formTarget.category}-${formTarget.store.id}` : 'closed'}
        open={Boolean(formTarget)}
        category={formTarget?.category ?? 'opening'}
        store={formTarget?.store ?? null}
        inspectorName={inspectorName}
        inspectorUsername={inspectorUsername}
        checkInRecord={formTarget?.checkIn}
        overlayPositionClass={overlayPositionClass}
        onClose={() => {
          clearActivePatrolFormSession()
          setFormTarget(null)
        }}
        onSubmitted={(rep) => {
          clearActivePatrolFormSession()
          const stageLabel = PATROL_CATEGORY_BY_KEY[rep.category].stageName
          onNotice?.(`「${rep.storeName}」已提交至巡店后台 · ${stageLabel}`)
        }}
      />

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
            className={`${overlayPositionClass} z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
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
            className={`${overlayPositionClass} z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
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

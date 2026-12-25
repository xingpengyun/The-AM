import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileCheckInMap, { wgs84ToGcj02 } from '@/components/MobileCheckInMap'
import {
  PatrolInspectFormModal,
  type PatrolTargetStore
} from '@/components/PatrolInspectFormModal'
import { useStoresStore } from '@/data/stores'
import { quyuSupervisorStore } from '@/data/peixun-gantt'
import { buildSyncedQuyuLanes } from '@/lib/quyu-access'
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
  PATROL_CATEGORIES,
  PATROL_CATEGORY_BY_KEY,
  patrolCheckInKey,
  recordGpsCheckIn,
  recordQuickTestCheckIn,
  reviewCheckInBypass,
  usePatrolCheckIns,
  usePatrolReports,
  type PatrolCategory,
  type PatrolCheckInRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_PILL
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

export default function MobileInspectionPanel({
  accessRole,
  inspectorName,
  mode = 'phone',
  onNotice
}: MobileInspectionPanelProps) {
  const session = getSession()
  const quyuRole = resolveQuyuRole(session)
  const isFullScope = session?.role === 'admin' || quyuRole === 'gm'
  const inspectorUsername = session?.username
  const inspectorKey = inspectorUsername || inspectorName

  const allStoreRecords = useStoresStore()
  const ganttItems = quyuSupervisorStore.useItems()
  const rawLanes = quyuSupervisorStore.useLanes()
  const syncedLanes = useMemo(() => buildSyncedQuyuLanes(rawLanes), [rawLanes])

  const checkIns = usePatrolCheckIns()
  const patrolReports = usePatrolReports()

  const [activeModule, setActiveModule] = useState<PatrolCategory>('opening')
  const [viewMode, setViewMode] = useState<'work' | 'reports'>('work')
  const [searchKeyword, setSearchKeyword] = useState('')

  /* 巡检表单弹窗 */
  const [formTarget, setFormTarget] = useState<{
    category: PatrolCategory
    store: PatrolTargetStore
    checkIn?: PatrolCheckInRecord
  } | null>(null)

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
      if (item.taskKind === 'inspection' || item.taskKind === 'teaching') continue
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
    if (list.length === 0) {
      const today = todayIsoDate()
      list.push({
        id: 'demo-opening-shihezi-001',
        name: '石河子 幸福路店',
        region: '新疆 · 石河子',
        address: '新疆石河子市幸福路商业街 108 号',
        lat: 44.3059,
        lng: 86.0804,
        checkInRadius: DEFAULT_CHECKIN_RADIUS_METERS,
        scheduledDate: today,
        scheduleRange: `${today.slice(5)} ~ 试营业`,
        supervisorName: inspectorName || '巡检督导',
        statusTag: '筹备中'
      })
    }
    return list
  }, [ganttItems, myLaneIds, isFullScope, storeById, laneNameById, inspectorName])

  /* 2. 线下巡检门店列表：优先显示已排期的线下巡检任务；若无排期则显示名下营业中门店 */
  const offlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const seen = new Set<string>()
    const list: PatrolStoreCardItem[] = []
    for (const item of ganttItems) {
      if (item.taskKind !== 'inspection') continue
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
        statusTag: '已排期巡检'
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
    if (list.length === 0) {
      list.push({
        id: 'demo-offline-shihezi-001',
        name: '石河子 幸福路店',
        region: '新疆 · 石河子',
        address: '新疆石河子市幸福路商业街 108 号',
        lat: 44.3059,
        lng: 86.0804,
        checkInRadius: DEFAULT_CHECKIN_RADIUS_METERS,
        scheduledDate: todayIsoDate(),
        supervisorName: inspectorName || '巡检督导',
        statusTag: '已排期巡检'
      })
    }
    return list
  }, [ganttItems, allStoreRecords, myLaneIds, isFullScope, storeById, laneNameById, inspectorName])

  /* 3. 线上巡检门店列表：无需打卡，直接巡检 */
  const onlineStores = useMemo<PatrolStoreCardItem[]>(() => {
    const dname = inspectorName.trim()
    return allStoreRecords
      .filter((s) => s.status === '营业中' || s.status === '筹备中')
      .filter((s) => isFullScope || !s.regionalManager?.trim() || s.regionalManager.trim() === dname)
      .map((s) => {
        const region = [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
        return {
          id: s.id,
          name: s.name,
          region,
          address: s.address && s.address !== '-' ? s.address : region,
          scheduledDate: todayIsoDate(),
          supervisorName: s.regionalManager || undefined,
          statusTag: s.status
        }
      })
  }, [allStoreRecords, isFullScope, inspectorName])

  const moduleCounts: Record<PatrolCategory, number> = {
    opening: openingStores.length,
    offline: offlineStores.length,
    online: onlineStores.length
  }

  const currentList = useMemo(() => {
    const raw =
      activeModule === 'opening'
        ? openingStores
        : activeModule === 'offline'
          ? offlineStores
          : onlineStores
    const q = searchKeyword.trim().toLowerCase()
    if (!q) return raw
    return raw.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
    )
  }, [activeModule, openingStores, offlineStores, onlineStores, searchKeyword])

  const myReports = useMemo(() => {
    if (isFullScope) return patrolReports
    const uname = (inspectorUsername ?? '').trim().toLowerCase()
    const dname = inspectorName.trim()
    return patrolReports.filter(
      (r) =>
        (uname && r.inspectorUsername?.trim().toLowerCase() === uname) ||
        r.inspectorName.trim() === dname
    )
  }, [patrolReports, isFullScope, inspectorUsername, inspectorName])

  if (accessRole === 'store_admin') {
    return (
      <div className="space-y-4 pt-1">
        <div className="ios-card flex min-h-[240px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
            <Ico name="store" size={22} />
          </div>
          <p className="text-[14.5px] font-semibold text-[var(--ios-ink)]">门店管理功能预留区</p>
        </div>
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
    onNotice?.(`「${store.name}」打卡成功，已解锁进入巡检`)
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
    setFormTarget({
      category,
      store: {
        id: store.id,
        name: store.name,
        region: store.region,
        address: store.address,
        scheduledDate: store.scheduledDate
      },
      checkIn
    })
  }

  const overlayPositionClass = mode === 'responsive' ? 'fixed inset-0' : 'absolute inset-0'

  return (
    <div className="space-y-4 pt-1">
      {/* 顶栏操作（右侧已提交入口） */}
      <div className="brand-top-header flex items-center justify-end gap-2 px-0.5">
        <button
          type="button"
          onClick={() => setViewMode((v) => (v === 'work' ? 'reports' : 'work'))}
          className={`brand-top-action inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all active:scale-[0.985] ${
            viewMode === 'reports'
              ? 'bg-[var(--ios-lime)] text-[var(--ios-lime-ink,#ffffff)]'
              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink)]'
          }`}
        >
          <Ico name="clipboard" size={12} />
          <span>{viewMode === 'reports' ? '返回巡店' : `已提交 (${myReports.length})`}</span>
        </button>
      </div>

      {viewMode === 'work' ? (
        <>
          {/* 三大板块切换：克制 iOS 浮起白胶囊分段器 */}
          <div
            role="tablist"
            aria-label="巡店三大板块"
            className="grid grid-cols-3 gap-1 rounded-[15px] bg-[var(--ios-surface-2)] p-1"
          >
            {PATROL_CATEGORIES.map((cat) => {
              const active = activeModule === cat.key
              return (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveModule(cat.key)}
                  className={`relative flex items-center justify-center gap-1 rounded-[11px] py-2 text-[12.5px] font-semibold transition-colors active:scale-[0.985] ${
                    active ? 'text-[var(--ios-ink)]' : 'text-[var(--ios-ink-3)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="mobile-patrol-module-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-[11px] bg-[var(--ios-surface)] shadow-[0_2px_8px_rgba(15,23,42,0.07)]"
                    />
                  ) : null}
                  <span className="relative z-10">{cat.moduleLabel}</span>
                  <span
                    className={`relative z-10 font-mono text-[10.5px] font-semibold tabular-nums ${
                      active ? 'text-[var(--ios-orange)]' : 'text-[var(--ios-ink-3)]/80'
                    }`}
                  >
                    {moduleCounts[cat.key]}
                  </span>
                </button>
              )
            })}
          </div>

          {/* 搜索栏 */}
          {currentList.length > 3 || searchKeyword ? (
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[var(--ios-ink-3)]">
                <Ico name="search" size={14} />
              </span>
              <input
                type="search"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索门店名称或城市…"
                className="h-10 w-full rounded-2xl bg-[var(--ios-surface)] pr-3 pl-9 text-[13px] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
              />
            </div>
          ) : null}

          {/* 门店任务列表 */}
          {currentList.length === 0 ? (
            <div className="ios-card flex min-h-[220px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
                <Ico name="store" size={20} />
              </div>
              <p className="text-[14px] font-semibold text-[var(--ios-ink)]">
                {activeModule === 'opening'
                  ? '暂无分配给您的开店巡检门店'
                  : activeModule === 'offline'
                    ? '暂无待线下巡检门店'
                    : '暂无可线上巡检门店'}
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
                              已打卡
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
                              待打卡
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
                          打卡 {checkIn.checkedInAt.slice(11, 16)}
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

                    {/* 操作栏 */}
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
                              打卡
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openGpsModal(activeModule as 'opening' | 'offline', store)
                              }
                              aria-label="定位水印打卡"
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
                        ) : null}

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
                              ? `进入${PATROL_CATEGORY_BY_KEY[activeModule].moduleLabel}`
                              : '打卡后进入'}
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
        /* ==================== 已提交报告记录 ==================== */
        <div className="space-y-3">
          {myReports.length === 0 ? (
            <div className="ios-card rounded-[22px] px-5 py-10 text-center text-[13px] text-[var(--ios-ink-3)]">
              暂无已提交巡检报告
            </div>
          ) : (
            myReports.map((rep) => {
              const cat = PATROL_CATEGORY_BY_KEY[rep.category]
              return (
                <div key={rep.id} className="ios-card rounded-[20px] p-3.5 space-y-2">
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
                        {rep.submittedAt} · 已同步至合规管理部 S8
                      </p>
                    </div>
                    {rep.score !== undefined ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-emerald-500">
                        {rep.score} 分
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                    {rep.summary}
                  </p>
                </div>
              )
            })
          )}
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
        onClose={() => setFormTarget(null)}
        onSubmitted={(rep) => {
          const stageLabel = PATROL_CATEGORY_BY_KEY[rep.category].stageName
          onNotice?.(`「${rep.storeName}」已提交至运营中心合规管理部 S8 · ${stageLabel}`)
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

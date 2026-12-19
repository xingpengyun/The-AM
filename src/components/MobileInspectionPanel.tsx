import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileCheckInMap, { wgs84ToGcj02 } from '@/components/MobileCheckInMap'
import MobileGlassDateTimePicker from '@/components/MobileGlassDateTimePicker'
import { OpeningPreForm } from '@/components/OpeningPreForm'
import { useStoresStore } from '@/data/stores'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import {
  addMobileInspectionTask,
  calcDistanceMeters,
  checkInMobileInspectionTask,
  checkOutMobileInspectionTask,
  DEFAULT_CHECKIN_RADIUS_METERS,
  nowTimestamp,
  removeMobileInspectionTask,
  renderWatermarkCheckInPhoto,
  saveMobileInspectionCheck,
  useMobileInspectionTasks,
  type MobileInspectionCheckItem,
  type MobileInspectionTask
} from '@/data/mobile-inspection-tasks'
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

interface UnifiedStoreOption {
  id: string
  name: string
  region: string
  address: string
  lat?: number
  lng?: number
  checkInRadius?: number
  managerName: string
}

type InspectionSubTab = 'tasks' | 'reports'
type GeoStatus = 'idle' | 'locating' | 'success' | 'error'

function todayIsoDate(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters} m`
}

function statusMeta(status: MobileInspectionTask['status']): {
  label: string
  className: string
} {
  switch (status) {
    case 'checked_in':
      return {
        label: '已签到',
        className: 'bg-sky-500/15 text-sky-400'
      }
    case 'inspecting':
      return {
        label: '已巡检 · 待签离',
        className: 'bg-amber-500/15 text-amber-400'
      }
    case 'completed':
      return {
        label: '已签离',
        className: 'bg-emerald-500/15 text-emerald-400'
      }
    default:
      return {
        label: '待签到',
        className: 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
      }
  }
}

export default function MobileInspectionPanel({
  accessRole,
  inspectorName,
  mode = 'phone',
  onNotice
}: MobileInspectionPanelProps) {
  const storeRecords = useStoresStore()
  const { stores: trainingStores, inspections: systemInspections } = useInspectionTrainingStore()
  const tasks = useMobileInspectionTasks()

  const [subTab, setSubTab] = useState<InspectionSubTab>('tasks')

  /* 两步式添加任务弹窗：step 1 选门店 -> step 2 选日期 */
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [storeKeyword, setStoreKeyword] = useState('')
  const [pickingStore, setPickingStore] = useState<UnifiedStoreOption | null>(null)
  const [scheduleDate, setScheduleDate] = useState(todayIsoDate)

  /* 签到打卡 + 水印相机弹窗状态 */
  const [checkInTask, setCheckInTask] = useState<MobileInspectionTask | null>(null)
  const [geoStatus, setGeoStatus] = useState<GeoStatus>('idle')
  const [geoLat, setGeoLat] = useState<number | undefined>(undefined)
  const [geoLng, setGeoLng] = useState<number | undefined>(undefined)
  const [geoDistance, setGeoDistance] = useState<number | undefined>(undefined)
  const [geoError, setGeoError] = useState('')
  const [manualAddress, setManualAddress] = useState('')
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)

  /* 巡店检查表弹窗 */
  const [inspectingTask, setInspectingTask] = useState<MobileInspectionTask | null>(null)
  const [draftChecklist, setDraftChecklist] = useState<MobileInspectionCheckItem[]>([])
  const [draftSummary, setDraftSummary] = useState('')
  const [inspectFormType, setInspectFormType] = useState<'daily' | 'opening'>('daily')
  const [openingDay, setOpeningDay] = useState<'pre' | 'day1' | 'day2' | 'day3' | 'wrap'>('pre')
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null)

  /* 合并系统全门店与演示门店 */
  const allStores = useMemo<UnifiedStoreOption[]>(() => {
    const map = new Map<string, UnifiedStoreOption>()
    for (const s of storeRecords) {
      const region = [s.province, s.city].filter(Boolean).join(' · ') || s.warehouse || '未分区'
      map.set(s.id, {
        id: s.id,
        name: s.name,
        region,
        address: s.checkInAddress || (s.address && s.address !== '-' ? s.address : region),
        lat: s.lat,
        lng: s.lng,
        checkInRadius: s.checkInRadius ?? 1000,
        managerName: s.franchiseeName || s.regionalManager || '门店负责人'
      })
    }
    for (const s of trainingStores) {
      const existsByName = Array.from(map.values()).some((item) => item.name === s.name)
      if (!map.has(s.id) && !existsByName) {
        const region = [s.province, s.city].filter(Boolean).join(' · ') || '未分区'
        map.set(s.id, {
          id: s.id,
          name: s.name,
          region,
          address: s.address,
          lat: s.lat,
          lng: s.lng,
          managerName: s.managerName
        })
      }
    }
    return Array.from(map.values())
  }, [storeRecords, trainingStores])

  const filteredStores = useMemo(() => {
    const q = storeKeyword.trim().toLowerCase()
    if (!q) return allStores
    return allStores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
    )
  }, [allStores, storeKeyword])

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed'),
    [tasks]
  )
  const completedReports = useMemo(
    () => tasks.filter((t) => t.status === 'completed'),
    [tasks]
  )

  const totalReportsCount = completedReports.length + systemInspections.length

  /* 门店管理员：权限已打开，内容先留空占位，随后补充 */
  if (accessRole === 'store_admin') {
    return (
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[24px] font-bold tracking-tight text-[var(--ios-ink)]">
            巡店
          </h2>
          <span className="rounded-full bg-[var(--ios-surface-2)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-ink-2)]">
            门店管理权限
          </span>
        </div>

        <div className="ios-card flex min-h-[260px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
            <Ico name="store" size={22} />
          </div>
          <p className="text-[14.5px] font-semibold text-[var(--ios-ink)]">
            门店管理功能预留区
          </p>
          <p className="mt-1.5 max-w-[240px] text-[12px] leading-relaxed text-[var(--ios-ink-3)]">
            当前门店管理员权限已开启，后续将在此补充门店专属功能。
          </p>
        </div>
      </div>
    )
  }

  const openAddTaskFlow = () => {
    setStoreKeyword('')
    setPickingStore(null)
    setScheduleDate(todayIsoDate())
    setAddModalOpen(true)
  }

  const closeAddTaskFlow = () => {
    setAddModalOpen(false)
    setPickingStore(null)
  }

  const confirmAddTask = () => {
    if (!pickingStore) return
    if (!scheduleDate) {
      onNotice?.('请选择巡店日期')
      return
    }
    addMobileInspectionTask({
      storeId: pickingStore.id,
      storeName: pickingStore.name,
      region: pickingStore.region,
      address: pickingStore.address,
      storeLat: pickingStore.lat,
      storeLng: pickingStore.lng,
      checkInRadius: pickingStore.checkInRadius,
      managerName: pickingStore.managerName,
      scheduledDate: scheduleDate,
      inspectorName
    })
    onNotice?.(`已将「${pickingStore.name}」加入巡店任务（${scheduleDate}）`)
    closeAddTaskFlow()
  }

  const requestLocation = (task: MobileInspectionTask) => {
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
        if (task.storeLat !== undefined && task.storeLng !== undefined) {
          const [gLat, gLng] = wgs84ToGcj02(lat, lng)
          setGeoDistance(calcDistanceMeters(gLat, gLng, task.storeLat, task.storeLng))
        } else {
          setGeoDistance(undefined)
        }
        setGeoStatus('success')
      },
      (err) => {
        setGeoStatus('error')
        const msg =
          err.code === 1
            ? '未授予定位权限，请在手机/浏览器允许定位或补充现场位置'
            : '定位获取超时，请重试或补充现场位置'
        setGeoError(msg)
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    )
  }

  const openCheckInModal = (task: MobileInspectionTask) => {
    setCheckInTask(task)
    setGeoLat(task.checkInLat)
    setGeoLng(task.checkInLng)
    setGeoDistance(task.checkInDistanceMeters)
    setManualAddress(task.checkInAddress || task.address || task.region)
    setPhotoDataUrl(task.checkInPhotoDataUrl ?? null)
    setGeoError('')
    requestLocation(task)
  }

  const handleCapturePhoto = async (file: File | undefined) => {
    if (!file || !checkInTask) return
    setPhotoBusy(true)
    try {
      const locationText =
        geoStatus === 'success' && geoLat !== undefined && geoLng !== undefined
          ? `${manualAddress || checkInTask.address || checkInTask.region} (${geoLat}, ${geoLng})${
              geoDistance !== undefined ? ` · 距门店 ${formatDistance(geoDistance)}` : ''
            }`
          : manualAddress || checkInTask.address || checkInTask.region || '现场打卡'

      const watermarked = await renderWatermarkCheckInPhoto(file, {
        storeName: checkInTask.storeName,
        inspectorName,
        timestamp: nowTimestamp(true),
        locationLine: locationText
      })
      setPhotoDataUrl(watermarked)
    } catch {
      onNotice?.('照片水印生成失败，请重新拍摄')
    } finally {
      setPhotoBusy(false)
      if (cameraInputRef.current) cameraInputRef.current.value = ''
    }
  }

  const handleConfirmCheckIn = () => {
    if (!checkInTask) return
    if (!photoDataUrl) {
      onNotice?.('请先使用水印相机拍摄门店现场照片')
      return
    }
    const radius = checkInTask.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS
    const outOfRange = geoDistance !== undefined && geoDistance > radius
    const addressSummary =
      geoStatus === 'success' && geoLat !== undefined && geoLng !== undefined
        ? `${manualAddress || checkInTask.address || checkInTask.region}${
            geoDistance !== undefined ? `（距门店 ${formatDistance(geoDistance)}）` : ''
          }`
        : manualAddress.trim() || checkInTask.address || checkInTask.region

    const res = checkInMobileInspectionTask(checkInTask.id, {
      mode: geoStatus === 'success' ? 'gps' : 'manual',
      lat: geoLat,
      lng: geoLng,
      address: addressSummary,
      distanceMeters: geoDistance,
      photoDataUrl
    })
    if (res) {
      onNotice?.(
        outOfRange
          ? `「${checkInTask.storeName}」已异常范围签到（距门店 ${formatDistance(geoDistance!)}）`
          : `「${checkInTask.storeName}」定位水印签到成功`
      )
    }
    setCheckInTask(null)
  }

  const openInspectModal = (task: MobileInspectionTask) => {
    setInspectingTask(task)
    setDraftChecklist(task.checklist.map((item) => ({ ...item })))
    setDraftSummary(task.summary ?? '')
    setInspectFormType('daily')
    setOpeningDay('pre')
  }

  const handleSaveInspect = () => {
    if (!inspectingTask) return
    const res = saveMobileInspectionCheck(inspectingTask.id, draftChecklist, draftSummary)
    if (res) {
      onNotice?.(`「${inspectingTask.storeName}」巡店记录已保存（得分 ${res.score ?? 100} 分）`)
    }
    setInspectingTask(null)
  }

  const handleCheckOut = (task: MobileInspectionTask) => {
    const res = checkOutMobileInspectionTask(task.id)
    if (res) {
      onNotice?.(`「${task.storeName}」已签离，巡店报告已生成`)
    }
  }

  const overlayPositionClass = mode === 'responsive' ? 'fixed inset-0' : 'absolute inset-0'
  const checkInRadius = checkInTask?.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS
  const isOutOfRange = geoDistance !== undefined && geoDistance > checkInRadius

  return (
    <div className="space-y-4 pt-1">
      {/* 顶栏标题 */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[24px] font-bold tracking-tight text-[var(--ios-ink)]">
            巡店
          </h2>
          <p className="text-[11px] text-[var(--ios-ink-3)]">
            公司督导工作台 · {inspectorName}
          </p>
        </div>
        {subTab === 'tasks' && activeTasks.length > 0 ? (
          <button
            type="button"
            onClick={openAddTaskFlow}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--ios-lime)] px-3.5 py-1.5 text-[11.5px] font-bold text-[#090b14] transition-transform active:scale-[0.985]"
          >
            <Ico name="plus" size={12} />
            添加任务
          </button>
        ) : (
          <span className="rounded-full bg-[var(--ios-surface-2)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--ios-ink-2)]">
            督导权限
          </span>
        )}
      </div>

      {/* 分段控制器：任务 / 报告 */}
      <div
        role="tablist"
        aria-label="巡店子板块"
        className="ios-card grid grid-cols-2 gap-1 rounded-[16px] p-1"
      >
        {(
          [
            { key: 'tasks', label: '任务', count: activeTasks.length },
            { key: 'reports', label: '报告', count: totalReportsCount }
          ] as const
        ).map((item) => {
          const active = subTab === item.key
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(item.key)}
              className={`relative flex items-center justify-center gap-1.5 rounded-[12px] py-2 text-[13px] font-semibold transition-colors active:scale-[0.985] ${
                active ? 'text-[#090b14]' : 'text-[var(--ios-ink-3)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-inspection-subtab-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-[12px] bg-[var(--ios-lime)]"
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
              <span
                className={`relative z-10 rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                  active
                    ? 'bg-black/15 text-[#090b14]'
                    : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                }`}
              >
                {item.count}
              </span>
            </button>
          )
        })}
      </div>

      {subTab === 'tasks' ? (
        activeTasks.length === 0 ? (
          /* 空白任务页：仅展示一个「添加任务」按钮 */
          <div className="ios-card flex min-h-[260px] flex-col items-center justify-center rounded-[22px] px-6 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
              <Ico name="clipboard" size={22} />
            </div>
            <p className="text-[14.5px] font-semibold text-[var(--ios-ink)]">
              暂无巡店任务
            </p>
            <p className="mt-1 max-w-[230px] text-[11.5px] leading-relaxed text-[var(--ios-ink-3)]">
              点击下方按钮选择门店并设定巡店时间，即可开始现场签到与巡店
            </p>
            <button
              type="button"
              onClick={openAddTaskFlow}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[var(--ios-lime)] px-5 py-2.5 text-[13px] font-bold text-[#090b14] transition-transform active:scale-[0.985]"
            >
              <Ico name="plus" size={14} />
              添加任务
            </button>
          </div>
        ) : (
          /* 已加入的任务列表 */
          <div className="space-y-3">
            {activeTasks.map((task) => {
              const meta = statusMeta(task.status)
              const isCheckedIn = task.status === 'checked_in' || task.status === 'inspecting'
              const isInspected = task.status === 'inspecting'
              return (
                <div key={task.id} className="ios-card rounded-[22px] p-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Ico name="store" size={14} className="shrink-0 text-[var(--ios-orange)]" />
                        <h3 className="truncate text-[14px] font-bold text-[var(--ios-ink)]">
                          {task.storeName}
                        </h3>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                        {task.region}
                        {task.address && task.address !== task.region ? ` · ${task.address}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}>
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        aria-label={`移除 ${task.storeName}`}
                        onClick={() => {
                          removeMobileInspectionTask(task.id)
                          onNotice?.(`已移除「${task.storeName}」巡店任务`)
                        }}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--ios-ink-3)] transition-colors hover:bg-rose-500/15 hover:text-rose-400 active:scale-95"
                      >
                        <Ico name="trash" size={12} />
                      </button>
                    </div>
                  </div>

                  {/* 排期与签到打卡信息 */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                    <span className="inline-flex items-center gap-1">
                      <Ico name="calendar" size={12} />
                      {task.scheduledDate}
                    </span>
                    {task.checkedInAt ? (
                      <span className="inline-flex items-center gap-1 text-sky-400">
                        <Ico name="pin" size={11} />
                        已签到 {task.checkedInAt.slice(11, 16)}
                      </span>
                    ) : null}
                    {task.score !== undefined ? (
                      <span className="font-semibold text-emerald-400">
                        评分 {task.score} 分
                      </span>
                    ) : null}
                  </div>

                  {/* 已拍水印签到照缩略预览 */}
                  {task.checkInPhotoDataUrl ? (
                    <div className="flex items-center gap-2.5 rounded-[14px] bg-[var(--ios-surface-2)] p-2">
                      <img
                        src={task.checkInPhotoDataUrl}
                        alt={`${task.storeName} 签到水印照`}
                        className="h-12 w-16 shrink-0 rounded-[10px] object-cover"
                      />
                      <div className="min-w-0 flex-1 text-[10.5px] text-[var(--ios-ink-3)]">
                        <p className="truncate font-semibold text-[var(--ios-ink)]">
                          水印签到照已保存
                        </p>
                        <p className="mt-0.5 truncate">
                          {task.checkInAddress || task.address || '已定位打卡'}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {/* 门店下方三个核心操作按钮：签到 / 巡店 / 签离 */}
                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openCheckInModal(task)}
                      className={`inline-flex items-center justify-center gap-1 rounded-[12px] py-2 text-[12px] font-bold transition-all active:scale-[0.985] ${
                        isCheckedIn
                          ? 'bg-sky-500/15 text-sky-400'
                          : 'bg-[var(--ios-lime)] text-[#090b14]'
                      }`}
                    >
                      <Ico name="pin" size={13} />
                      {isCheckedIn ? '已签到' : '签到'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openInspectModal(task)}
                      className={`inline-flex items-center justify-center gap-1 rounded-[12px] py-2 text-[12px] font-semibold transition-all active:scale-[0.985] ${
                        isInspected
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink)]'
                      }`}
                    >
                      <Ico name="clipboard" size={13} />
                      {isInspected ? '继续巡店' : '巡店'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCheckOut(task)}
                      className="inline-flex items-center justify-center gap-1 rounded-[12px] bg-emerald-500/15 py-2 text-[12px] font-semibold text-emerald-400 transition-all active:scale-[0.985]"
                    >
                      <Ico name="logout" size={13} />
                      签离
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : (
        /* ==================== 报告子页 ==================== */
        <div className="space-y-3">
          {completedReports.length === 0 && systemInspections.length === 0 ? (
            <div className="ios-card rounded-[22px] px-4 py-10 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--ios-surface-2)] text-[var(--ios-orange)]">
                <Ico name="file" size={20} />
              </div>
              <p className="text-[13px] font-semibold text-[var(--ios-ink)]">
                暂无巡店报告
              </p>
              <p className="mt-1 text-[11.5px] text-[var(--ios-ink-3)]">
                在「任务」中完成门店签离后，将自动生成巡店报告
              </p>
            </div>
          ) : (
            <>
              {completedReports.map((rep) => {
                const expanded = expandedReportId === rep.id
                const passedCount = rep.checklist.filter((c) => c.passed).length
                return (
                  <div key={rep.id} className="ios-card rounded-[22px] p-3.5 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedReportId(expanded ? null : rep.id)}
                      className="flex w-full items-start justify-between gap-2 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-bold text-[var(--ios-ink)]">
                            {rep.storeName}
                          </span>
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            已签离
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                          {rep.scheduledDate} · 督导 {rep.inspectorName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[18px] font-bold tabular-nums text-[var(--ios-orange)]">
                          {rep.score ?? 100}
                          <span className="ml-0.5 text-[10.5px] font-medium text-[var(--ios-ink-3)]">
                            分
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--ios-ink-3)]">
                          合格 {passedCount}/{rep.checklist.length}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] tabular-nums text-[var(--ios-ink-3)]">
                      <span>签到：{rep.checkedInAt ?? '—'}</span>
                      <span>签离：{rep.checkedOutAt ?? '—'}</span>
                    </div>

                    {expanded ? (
                      <div className="space-y-2.5 border-t border-[var(--ios-border)] pt-2.5">
                        {rep.checkInAddress ? (
                          <p className="text-[11px] text-[var(--ios-ink-3)]">
                            打卡位置：{rep.checkInAddress}
                          </p>
                        ) : null}
                        {rep.checkInPhotoDataUrl ? (
                          <img
                            src={rep.checkInPhotoDataUrl}
                            alt={`${rep.storeName} 水印签到照`}
                            className="w-full rounded-[14px] object-cover"
                          />
                        ) : null}
                        <div className="space-y-1.5">
                          {rep.checklist.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 text-[11.5px]"
                            >
                              <span className="text-[var(--ios-ink)]">
                                [{item.category}] {item.title}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  item.passed
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-rose-500/15 text-rose-400'
                                }`}
                              >
                                {item.passed ? '达标' : '待整改'}
                              </span>
                            </div>
                          ))}
                        </div>
                        {rep.summary ? (
                          <p className="rounded-[12px] bg-[var(--ios-surface-2)] px-3 py-2 text-[11.5px] text-[var(--ios-ink)]">
                            巡店总结：{rep.summary}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )
              })}

              {systemInspections.map((rec) => {
                const expanded = expandedReportId === rec.id
                return (
                  <div key={rec.id} className="ios-card rounded-[22px] p-3.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setExpandedReportId(expanded ? null : rec.id)}
                      className="flex w-full items-start justify-between gap-2 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-bold text-[var(--ios-ink)]">
                            {rec.storeName}
                          </span>
                          <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                            系统档案
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                          {rec.inspectedAt} · 督导 {rec.inspectorName}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[18px] font-bold tabular-nums text-[var(--ios-orange)]">
                          {rec.totalScore}
                          <span className="ml-0.5 text-[10.5px] font-medium text-[var(--ios-ink-3)]">
                            分
                          </span>
                        </div>
                      </div>
                    </button>
                    {expanded ? (
                      <div className="space-y-1.5 border-t border-[var(--ios-border)] pt-2 text-[11.5px] text-[var(--ios-ink)]">
                        <p className="text-[var(--ios-ink-3)]">签到地点：{rec.checkInAddress}</p>
                        <p>{rec.summary}</p>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}

      {/* ==================== 弹窗 1：添加任务（居中毛玻璃风格 + 自定义毛玻璃日历时间选择） ==================== */}
      <AnimatePresence>
        {addModalOpen ? (
          <motion.div
            key="add-task-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={BACKDROP_TRANSITION}
            onClick={closeAddTaskFlow}
            className={`${overlayPositionClass} z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={SPRING_PANEL}
              onClick={(e) => e.stopPropagation()}
              className="ios-card flex max-h-[86%] w-full max-w-[336px] flex-col rounded-[26px] border border-[var(--ios-border)] p-4 text-left text-[var(--ios-ink)] shadow-2xl backdrop-blur-2xl"
            >
              {!pickingStore ? (
                <>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">
                        选择巡店门店
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[var(--ios-ink-3)]">
                        第 1 步 · 从全部门店中选择目标门店
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={closeAddTaskFlow}
                      aria-label="关闭弹窗"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)] active:scale-95"
                    >
                      ×
                    </button>
                  </div>

                  <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--ios-border)] bg-[var(--ios-surface-2)]/80 px-3 py-2 backdrop-blur-md">
                    <Ico name="search" size={14} className="shrink-0 text-[var(--ios-ink-3)]" />
                    <input
                      type="text"
                      value={storeKeyword}
                      onChange={(e) => setStoreKeyword(e.target.value)}
                      placeholder="搜索门店名称或城市区域..."
                      className="w-full bg-transparent text-[12.5px] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
                    />
                  </div>

                  <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                    {filteredStores.length === 0 ? (
                      <div className="py-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                        未找到匹配的门店
                      </div>
                    ) : (
                      filteredStores.map((store) => (
                        <button
                          key={store.id}
                          type="button"
                          onClick={() => setPickingStore(store)}
                          className="flex w-full items-center justify-between gap-2.5 rounded-2xl bg-[var(--ios-surface-2)]/75 px-3 py-2.5 text-left transition active:scale-[0.985]"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-semibold text-[var(--ios-ink)]">
                              {store.name}
                            </p>
                            <p className="mt-0.5 truncate text-[10.5px] text-[var(--ios-ink-3)]">
                              {store.address || store.region}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--ios-lime)] px-2.5 py-1 text-[10.5px] font-bold text-[#090b14]">
                            选择
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              ) : (
                <div className="flex max-h-full flex-col space-y-3 overflow-y-auto">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">
                        选择巡店日期
                      </h3>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                        第 2 步 · {pickingStore.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={closeAddTaskFlow}
                      aria-label="关闭弹窗"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)] active:scale-95"
                    >
                      ×
                    </button>
                  </div>

                  <MobileGlassDateTimePicker
                    date={scheduleDate}
                    onChangeDate={setScheduleDate}
                  />

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPickingStore(null)}
                      className="min-h-[42px] rounded-2xl bg-[var(--ios-surface-2)] text-[13px] font-semibold text-[var(--ios-ink)] transition active:scale-[0.98]"
                    >
                      重选门店
                    </button>
                    <button
                      type="button"
                      onClick={confirmAddTask}
                      className="min-h-[42px] rounded-2xl bg-[var(--ios-lime)] text-[13px] font-bold text-[#090b14] transition active:scale-[0.98]"
                    >
                      加入任务
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* ==================== 弹窗 2：定位签到 + 水印相机（居中毛玻璃风格） ==================== */}
      <AnimatePresence>
        {checkInTask ? (
          <motion.div
            key="checkin-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={BACKDROP_TRANSITION}
            onClick={() => setCheckInTask(null)}
            className={`${overlayPositionClass} z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={SPRING_PANEL}
              onClick={(e) => e.stopPropagation()}
              className="ios-card flex max-h-[86%] w-full max-w-[336px] flex-col rounded-[26px] border border-[var(--ios-border)] p-4 text-left text-[var(--ios-ink)] shadow-2xl backdrop-blur-2xl"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">
                    门店定位签到
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                    {checkInTask.storeName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckInTask(null)}
                  aria-label="关闭弹窗"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)] active:scale-95"
                >
                  ×
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
                {/* 定位地图（高德中文底图 + 门店打卡围栏 + 我的位置） */}
                <MobileCheckInMap
                  storeName={checkInTask.storeName}
                  storeLat={checkInTask.storeLat}
                  storeLng={checkInTask.storeLng}
                  userLat={geoLat}
                  userLng={geoLng}
                  radiusMeters={checkInRadius}
                  onPickPoint={(lat, lng) => {
                    setGeoLat(lat)
                    setGeoLng(lng)
                    setGeoStatus('success')
                    setGeoError('')
                    if (
                      checkInTask.storeLat !== undefined &&
                      checkInTask.storeLng !== undefined
                    ) {
                      setGeoDistance(
                        calcDistanceMeters(lat, lng, checkInTask.storeLat, checkInTask.storeLng)
                      )
                    }
                  }}
                />

                {/* 定位校验状态卡片 */}
                <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)]/70 p-3 space-y-2 backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ios-ink)]">
                      <Ico name="pin" size={14} className="text-[var(--ios-orange)]" />
                      GPS 定位校验
                    </span>
                    <button
                      type="button"
                      onClick={() => requestLocation(checkInTask)}
                      className="rounded-full bg-[var(--ios-surface)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)] active:scale-95"
                    >
                      {geoStatus === 'locating' ? '定位中…' : '重新定位'}
                    </button>
                  </div>

                  {geoStatus === 'locating' ? (
                    <p className="text-[11px] text-[var(--ios-ink-3)]">
                      正在获取当前位置并与门店坐标比对…
                    </p>
                  ) : geoStatus === 'success' && geoLat !== undefined && geoLng !== undefined ? (
                    <div className="space-y-1 text-[11px]">
                      <p className="tabular-nums text-[var(--ios-ink-2)]">
                        当前坐标：{geoLat}, {geoLng}
                      </p>
                      {geoDistance !== undefined ? (
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            isOutOfRange
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {isOutOfRange
                            ? `超出打卡范围（距门店 ${formatDistance(geoDistance)}，要求 ≤ ${checkInRadius}m）`
                            : `已在门店范围内（距门店 ${formatDistance(geoDistance)}）`}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-sky-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-sky-400">
                          已获取 GPS（该门店暂未配置经纬度）
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-400">
                      {geoError || '暂未获取定位，可点击重新定位或填写现场位置'}
                    </p>
                  )}

                  <input
                    type="text"
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder="打卡显示地址（自动带入门店地址，可微调）"
                    className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-surface)] px-3 py-2 text-[11.5px] text-[var(--ios-ink)] placeholder:text-[var(--ios-ink-3)] focus:outline-none"
                  />
                </div>

                {/* 水印相机拍照 */}
                <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)]/70 p-3 space-y-2.5 backdrop-blur-md">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ios-ink)]">
                      <Ico name="camera" size={14} className="text-[var(--ios-orange)]" />
                      水印相机拍照
                    </span>
                    <span className="text-[10px] text-[var(--ios-ink-3)]">
                      自动叠加时间/门店/定位
                    </span>
                  </div>

                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      void handleCapturePhoto(e.target.files?.[0])
                    }}
                  />

                  {photoDataUrl ? (
                    <div className="space-y-2">
                      <img
                        src={photoDataUrl}
                        alt="水印签到预览"
                        className="w-full rounded-xl object-cover"
                      />
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => cameraInputRef.current?.click()}
                        className="w-full rounded-xl bg-[var(--ios-surface)] py-2 text-[12px] font-semibold text-[var(--ios-ink)] active:scale-[0.985]"
                      >
                        {photoBusy ? '正在合成水印…' : '重新拍摄'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[var(--ios-border)] bg-[var(--ios-surface)]/70 py-5 text-[var(--ios-ink)] transition active:scale-[0.985]"
                    >
                      <Ico name="camera" size={22} className="text-[var(--ios-orange)]" />
                      <span className="text-[12.5px] font-semibold text-[var(--ios-ink)]">
                        {photoBusy ? '正在合成水印照片…' : '点击打开水印相机拍照'}
                      </span>
                      <span className="text-[10.5px] text-[var(--ios-ink-3)]">
                        自动加盖实时时间、督导与定位水印
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCheckInTask(null)}
                  className="min-h-[42px] rounded-2xl bg-[var(--ios-surface-2)] text-[13px] font-semibold text-[var(--ios-ink)] active:scale-[0.98]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={handleConfirmCheckIn}
                  className="min-h-[42px] rounded-2xl bg-[var(--ios-lime)] text-[13px] font-bold text-[#090b14] disabled:opacity-50 active:scale-[0.98]"
                >
                  确认签到
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* ==================== 弹窗 3：巡店检查记录（居中毛玻璃风格） ==================== */}
      <AnimatePresence>
        {inspectingTask ? (
          <motion.div
            key="inspect-backdrop"
            variants={BACKDROP_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={BACKDROP_TRANSITION}
            onClick={() => setInspectingTask(null)}
            className={`${overlayPositionClass} z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md`}
          >
            <motion.div
              variants={MODAL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={SPRING_PANEL}
              onClick={(e) => e.stopPropagation()}
              className="ios-card flex max-h-[88%] w-full max-w-[440px] flex-col rounded-[26px] border border-[var(--ios-border)] p-4 text-left text-[var(--ios-ink)] shadow-2xl backdrop-blur-2xl"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-bold text-[var(--ios-ink)]">
                    现场巡店检查
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                    {inspectingTask.storeName} · {inspectingTask.scheduledDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingTask(null)}
                  aria-label="关闭弹窗"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ios-surface-2)] text-[14px] text-[var(--ios-ink-2)] active:scale-95"
                >
                  ×
                </button>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-[var(--ios-surface-2)]/80 p-1">
                {(
                  [
                    { key: 'daily', label: '巡店日报' },
                    { key: 'opening', label: '开业日报' }
                  ] as const
                ).map((item) => {
                  const active = inspectFormType === item.key
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setInspectFormType(item.key)}
                      className={`rounded-xl py-2 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                        active
                          ? 'bg-[var(--ios-surface)] text-[var(--ios-ink)] shadow-sm'
                          : 'text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
                {inspectFormType === 'daily' ? (
                  <>
                    {(
                      [
                        { key: 'qsc', title: 'QSC 检查项' },
                        { key: 'opportunity', title: '经营机会点' },
                        { key: 'issues', title: '问题清单' }
                      ] as const
                    ).map((sec) => (
                      <section
                        key={sec.key}
                        className="rounded-2xl bg-[var(--ios-surface-2)]/75 px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[12.5px] font-semibold text-[var(--ios-ink)]">
                            {sec.title}
                          </h4>
                          <span className="rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ios-ink-3)]">
                            待补充
                          </span>
                        </div>
                        <div className="mt-2.5 flex min-h-[64px] items-center justify-center rounded-xl border border-dashed border-[var(--ios-border)] text-[11px] text-[var(--ios-ink-3)]">
                          表单内容暂空
                        </div>
                      </section>
                    ))}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                      {(
                        [
                          { key: 'pre', label: '前置' },
                          { key: 'day1', label: '第1天' },
                          { key: 'day2', label: '第2天' },
                          { key: 'day3', label: '第3天' },
                          { key: 'wrap', label: '收尾' }
                        ] as const
                      ).map((d) => {
                        const active = openingDay === d.key
                        return (
                          <button
                            key={d.key}
                            type="button"
                            onClick={() => setOpeningDay(d.key)}
                            className={`shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition active:scale-[0.97] ${
                              active
                                ? 'bg-[var(--min-blue-soft,#EAF3FC)] text-[var(--min-blue-ink,#2270C4)]'
                                : 'bg-[var(--ios-surface-2)]/75 text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                            }`}
                          >
                            {d.label}
                          </button>
                        )
                      })}
                    </div>

                    {openingDay === 'pre' ? (
                      <OpeningPreForm
                        storeName={inspectingTask.storeName}
                        inspectorName={inspectingTask.inspectorName}
                        defaultDate={inspectingTask.scheduledDate}
                      />
                    ) : (
                      <section className="rounded-2xl bg-[var(--ios-surface-2)]/75 px-3.5 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[12.5px] font-semibold text-[var(--ios-ink)]">
                            开业日报 ·{' '}
                            {openingDay === 'day1'
                              ? '第 1 天'
                              : openingDay === 'day2'
                                ? '第 2 天'
                                : openingDay === 'day3'
                                  ? '第 3 天'
                                  : '收尾'}
                          </h4>
                          <span className="rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ios-ink-3)]">
                            待补充
                          </span>
                        </div>
                        <div className="mt-2.5 flex min-h-[168px] items-center justify-center rounded-xl border border-dashed border-[var(--ios-border)] text-[11px] text-[var(--ios-ink-3)]">
                          表单内容暂空
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setInspectingTask(null)}
                  className="min-h-[42px] rounded-2xl bg-[var(--ios-surface-2)] text-[13px] font-semibold text-[var(--ios-ink)] active:scale-[0.98]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveInspect}
                  className="min-h-[42px] rounded-2xl bg-[var(--ios-lime)] text-[13px] font-bold text-[#090b14] active:scale-[0.98]"
                >
                  保存记录
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

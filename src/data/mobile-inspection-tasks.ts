import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'

export type MobileInspectionTaskStatus =
  | 'pending'
  | 'checked_in'
  | 'inspecting'
  | 'completed'

export interface MobileInspectionCheckItem {
  id: string
  category: 'Q' | 'S' | 'C'
  title: string
  passed: boolean
  note?: string
}

export interface MobileInspectionTask {
  id: string
  storeId: string
  storeName: string
  region: string
  address: string
  storeLat?: number
  storeLng?: number
  checkInRadius?: number
  managerName: string
  scheduledDate: string
  scheduledTime?: string
  inspectorName: string
  status: MobileInspectionTaskStatus
  checkedInAt?: string
  checkInMode?: 'gps' | 'manual'
  checkInLat?: number
  checkInLng?: number
  checkInAddress?: string
  checkInDistanceMeters?: number
  checkInPhotoDataUrl?: string
  inspectedAt?: string
  checkedOutAt?: string
  score?: number
  summary?: string
  checklist: MobileInspectionCheckItem[]
  createdAt: string
}

export const MOBILE_INSPECTION_TASKS_KEY = 'bonbon:mobile-inspection-tasks-v1'
export const DEFAULT_CHECKIN_RADIUS_METERS = 500

export const DEFAULT_MOBILE_CHECKLIST: MobileInspectionCheckItem[] = [
  { id: 'chk-q1', category: 'Q', title: '核心饮品标准配方与出品温度达标', passed: true },
  { id: 'chk-q2', category: 'Q', title: '开封效期标签齐全，无过期临期原料', passed: true },
  { id: 'chk-s1', category: 'S', title: '前厅迎宾话术、仪容仪表与出杯动线规范', passed: true },
  { id: 'chk-s2', category: 'S', title: '客诉响应与高峰期叫号衔接顺畅', passed: true },
  { id: 'chk-c1', category: 'C', title: '操作台、制冰机及冷藏柜内外整洁无积水', passed: true },
  { id: 'chk-c2', category: 'C', title: '后厨垃圾桶加盖及时清理，防虫防鼠到位', passed: true }
]

const listeners = new Set<() => void>()
let cachedSnapshot: MobileInspectionTask[] | null = null

export function nowTimestamp(withSeconds = false): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  return withSeconds ? `${base}:${pad(d.getSeconds())}` : base
}

/** Haversine 球面距离计算（单位：米） */
export function calcDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371000
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c)
}

/** 前端水印相机：将现场照片压缩并叠加不可篡改打卡水印（品牌、门店、督导、时间、定位） */
export async function renderWatermarkCheckInPhoto(
  file: File,
  meta: {
    storeName: string
    inspectorName: string
    timestamp: string
    locationLine: string
  }
): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片读取失败'))
      el.src = objectUrl
    })

    const maxWidth = 960
    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1
    const width = Math.max(320, Math.round(img.naturalWidth * scale))
    const height = Math.max(240, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('浏览器不支持画布水印')

    ctx.drawImage(img, 0, 0, width, height)

    /* 底部渐变遮罩，保证亮暗照片上水印都清晰可读 */
    const barHeight = Math.max(118, Math.round(height * 0.22))
    const grad = ctx.createLinearGradient(0, height - barHeight - 24, 0, height)
    grad.addColorStop(0, 'rgba(15, 23, 42, 0)')
    grad.addColorStop(0.32, 'rgba(15, 23, 42, 0.56)')
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.86)')
    ctx.fillStyle = grad
    ctx.fillRect(0, height - barHeight - 24, width, barHeight + 24)

    const padX = Math.round(width * 0.035)
    const baseSize = Math.max(14, Math.round(width * 0.022))
    const titleSize = Math.round(baseSize * 1.25)
    const lineGap = Math.round(baseSize * 1.48)

    /* 左侧竖向品牌标识条 */
    const blockTop = height - barHeight + Math.round(baseSize * 0.6)
    ctx.fillStyle = '#4F46E5'
    ctx.fillRect(padX, blockTop, 4, barHeight - Math.round(baseSize * 1.4))

    const textX = padX + 14
    ctx.textBaseline = 'top'

    /* 行 1：时间 + 品牌标签 */
    ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(`云阿蛮巡店签到 · ${meta.timestamp}`, textX, blockTop)

    /* 行 2：门店 + 督导 */
    ctx.font = `600 ${baseSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
    ctx.fillText(
      `门店：${meta.storeName}   督导：${meta.inspectorName}`,
      textX,
      blockTop + lineGap + 4
    )

    /* 行 3：定位地址 / 坐标与距离 */
    ctx.font = `500 ${Math.round(baseSize * 0.92)}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`
    ctx.fillStyle = 'rgba(226, 232, 240, 0.9)'
    ctx.fillText(`定位：${meta.locationLine}`, textX, blockTop + lineGap * 2 + 4)

    return canvas.toDataURL('image/jpeg', 0.78)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function readTasksFromStorage(): MobileInspectionTask[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(MOBILE_INSPECTION_TASKS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as MobileInspectionTask[]) : []
  } catch {
    return []
  }
}

function writeTasksToStorage(tasks: MobileInspectionTask[]): void {
  cachedSnapshot = tasks
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MOBILE_INSPECTION_TASKS_KEY, JSON.stringify(tasks))
    } catch {
      // ignore quota errors
    }
  }
  listeners.forEach((fn) => fn())
}

function getSnapshot(): MobileInspectionTask[] {
  if (cachedSnapshot === null) {
    cachedSnapshot = readTasksFromStorage()
  }
  return cachedSnapshot
}

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedSnapshot = readTasksFromStorage()
    listeners.forEach((fn) => fn())
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === MOBILE_INSPECTION_TASKS_KEY) {
      cachedSnapshot = readTasksFromStorage()
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function useMobileInspectionTasks(): MobileInspectionTask[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function addMobileInspectionTask(input: {
  storeId: string
  storeName: string
  region: string
  address: string
  storeLat?: number
  storeLng?: number
  checkInRadius?: number
  managerName: string
  scheduledDate: string
  scheduledTime?: string
  inspectorName: string
}): MobileInspectionTask {
  const next: MobileInspectionTask = {
    id: `mit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region || '未分区',
    address: input.address || '',
    storeLat: input.storeLat,
    storeLng: input.storeLng,
    checkInRadius: input.checkInRadius ?? DEFAULT_CHECKIN_RADIUS_METERS,
    managerName: input.managerName || '门店负责人',
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
    inspectorName: input.inspectorName || '区域督导',
    status: 'pending',
    checklist: DEFAULT_MOBILE_CHECKLIST.map((item) => ({ ...item })),
    createdAt: nowTimestamp()
  }
  writeTasksToStorage([next, ...getSnapshot()])
  return next
}

export function checkInMobileInspectionTask(
  taskId: string,
  payload: {
    mode: 'gps' | 'manual'
    lat?: number
    lng?: number
    address: string
    distanceMeters?: number
    photoDataUrl?: string
  }
): MobileInspectionTask | null {
  const tasks = getSnapshot()
  let updated: MobileInspectionTask | null = null
  const next = tasks.map((item) => {
    if (item.id !== taskId) return item
    updated = {
      ...item,
      status: item.status === 'completed' ? 'completed' : 'checked_in',
      checkedInAt: nowTimestamp(true),
      checkInMode: payload.mode,
      checkInLat: payload.lat,
      checkInLng: payload.lng,
      checkInAddress: payload.address,
      checkInDistanceMeters: payload.distanceMeters,
      checkInPhotoDataUrl: payload.photoDataUrl ?? item.checkInPhotoDataUrl
    }
    return updated
  })
  if (updated) writeTasksToStorage(next)
  return updated
}

export function saveMobileInspectionCheck(
  taskId: string,
  checklist: MobileInspectionCheckItem[],
  summary: string
): MobileInspectionTask | null {
  const tasks = getSnapshot()
  const passedCount = checklist.filter((c) => c.passed).length
  const score = checklist.length > 0 ? Math.round((passedCount / checklist.length) * 100) : 100
  let updated: MobileInspectionTask | null = null
  const next = tasks.map((item) => {
    if (item.id !== taskId) return item
    updated = {
      ...item,
      status: item.status === 'completed' ? 'completed' : 'inspecting',
      checkedInAt: item.checkedInAt ?? nowTimestamp(true),
      inspectedAt: nowTimestamp(),
      checklist: checklist.map((c) => ({ ...c })),
      score,
      summary: summary.trim()
    }
    return updated
  })
  if (updated) writeTasksToStorage(next)
  return updated
}

export function checkOutMobileInspectionTask(taskId: string): MobileInspectionTask | null {
  const tasks = getSnapshot()
  let updated: MobileInspectionTask | null = null
  const next = tasks.map((item) => {
    if (item.id !== taskId) return item
    const passedCount = item.checklist.filter((c) => c.passed).length
    const fallbackScore =
      item.checklist.length > 0 ? Math.round((passedCount / item.checklist.length) * 100) : 100
    updated = {
      ...item,
      status: 'completed',
      checkedInAt: item.checkedInAt ?? nowTimestamp(true),
      inspectedAt: item.inspectedAt ?? nowTimestamp(),
      checkedOutAt: nowTimestamp(true),
      score: item.score ?? fallbackScore
    }
    return updated
  })
  if (updated) writeTasksToStorage(next)
  return updated
}

export function removeMobileInspectionTask(taskId: string): void {
  writeTasksToStorage(getSnapshot().filter((item) => item.id !== taskId))
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT, flushCloudSyncNow } from '@/api/cloud-sync'

export type EffectiveOnlineTaskStatus = 'waiting' | 'ready' | 'completed'

export interface OnlinePatrolTask {
  id: string
  sourceReportId: string
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  offlineClosedAt: string
  scheduledAt: string
  scheduledDate: string
  status: 'pending' | 'completed'
  completedReportId?: string
  completedAt?: string
  completedBy?: string
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:online-patrol-tasks:v1'
const FOLLOWUP_DELAY_MS = 7 * 24 * 60 * 60 * 1000

let cachedRaw: string | null = null
let cachedList: OnlinePatrolTask[] = []
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

function toLocalDateIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function readAll(): OnlinePatrolTask[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedList
    cachedRaw = raw
    if (!raw) {
      cachedList = []
      return cachedList
    }
    const parsed: unknown = JSON.parse(raw)
    cachedList = Array.isArray(parsed) ? (parsed as OnlinePatrolTask[]) : []
    return cachedList
  } catch {
    return []
  }
}

function writeAll(next: OnlinePatrolTask[]): void {
  if (typeof window !== 'undefined') {
    try {
      const raw = JSON.stringify(next)
      window.localStorage.setItem(STORAGE_KEY, raw)
      cachedRaw = raw
    } catch {
      cachedRaw = null
    }
  }
  cachedList = next
  emitChange()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === STORAGE_KEY) {
      cachedRaw = null
      emitChange()
    }
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedRaw = null
    emitChange()
  })
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useOnlinePatrolTasks(): OnlinePatrolTask[] {
  return useSyncExternalStore(subscribe, readAll, () => [])
}

export function getEffectiveOnlineTaskStatus(
  task: Pick<OnlinePatrolTask, 'status' | 'scheduledAt'>,
  nowMs = Date.now()
): EffectiveOnlineTaskStatus {
  if (task.status === 'completed') return 'completed'
  const ts = Date.parse(task.scheduledAt)
  if (!Number.isFinite(ts) || nowMs >= ts) return 'ready'
  return 'waiting'
}

export function formatOnlineTaskCountdown(
  scheduledAt: string,
  nowMs = Date.now()
): string {
  const ts = Date.parse(scheduledAt)
  if (!Number.isFinite(ts) || nowMs >= ts) return '已生成'
  const diffDays = Math.ceil((ts - nowMs) / (24 * 60 * 60 * 1000))
  if (diffDays <= 0) return '今日生成'
  return `${diffDays} 天后生成`
}

export function scheduleOnlinePatrolAfterOfflineClose(input: {
  sourceReportId: string
  storeId?: string
  storeName: string
  region?: string
  inspectorName: string
  inspectorUsername?: string
  closedAt?: string
}): OnlinePatrolTask {
  const current = readAll()
  const existing = current.find((t) => t.sourceReportId === input.sourceReportId)
  if (existing && existing.status === 'completed') {
    return existing
  }

  const closedMs = input.closedAt ? Date.parse(input.closedAt) : Date.now()
  const validClosedMs = Number.isFinite(closedMs) ? closedMs : Date.now()
  const closedIso = new Date(validClosedMs).toISOString()
  const scheduledDateObj = new Date(validClosedMs + FOLLOWUP_DELAY_MS)
  const scheduledAt = scheduledDateObj.toISOString()
  const scheduledDate = toLocalDateIso(scheduledDateObj)
  const nowIso = new Date().toISOString()

  if (existing) {
    const updated: OnlinePatrolTask = {
      ...existing,
      storeId: input.storeId || existing.storeId,
      storeName: input.storeName || existing.storeName,
      region: input.region || existing.region,
      inspectorName: input.inspectorName || existing.inspectorName,
      inspectorUsername: input.inspectorUsername ?? existing.inspectorUsername,
      offlineClosedAt: closedIso,
      scheduledAt,
      scheduledDate,
      status: 'pending',
      updatedAt: nowIso
    }
    writeAll(current.map((t) => (t.id === existing.id ? updated : t)))
    void flushCloudSyncNow()
    return updated
  }

  const created: OnlinePatrolTask = {
    id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceReportId: input.sourceReportId,
    storeId: input.storeId || input.storeName,
    storeName: input.storeName,
    region: input.region || '待完善区域',
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    offlineClosedAt: closedIso,
    scheduledAt,
    scheduledDate,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso
  }
  writeAll([created, ...current])
  void flushCloudSyncNow()
  return created
}

export function completeOnlinePatrolTaskForStore(params: {
  storeId?: string
  storeName: string
  completedReportId: string
  completedBy?: string
}): number {
  const current = readAll()
  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const norm = (v?: string) =>
    (v ?? '').trim().replace(/[（(]/g, '(').replace(/[）)]/g, ')').replace(/\s+/g, '').toLowerCase()
  const nameKey = norm(params.storeName)
  let count = 0
  const next = current.map((task) => {
    /* 仅核销已到期的 ready 线上巡检任务，避免误杀尚未到期的 7 天后预约任务 */
    if (getEffectiveOnlineTaskStatus(task, nowMs) !== 'ready') return task
    const matchId = Boolean(params.storeId && task.storeId && task.storeId === params.storeId)
    const matchName = Boolean(nameKey && norm(task.storeName) === nameKey)
    if (!matchId && !matchName) return task
    count += 1
    return {
      ...task,
      status: 'completed' as const,
      completedReportId: params.completedReportId,
      completedAt: nowIso,
      completedBy: params.completedBy,
      updatedAt: nowIso
    }
  })
  if (count > 0) {
    writeAll(next)
    void flushCloudSyncNow()
  }
  return count
}

/** 测试辅助：立即激活待生成的线上巡检任务，移动端立即可搜到该门店 */
export function activateOnlinePatrolTaskNowForTest(taskId: string): OnlinePatrolTask | null {
  const current = readAll()
  const target = current.find((t) => t.id === taskId)
  if (!target || target.status === 'completed') return null
  const nowDate = new Date()
  const updated: OnlinePatrolTask = {
    ...target,
    scheduledAt: new Date(nowDate.getTime() - 60_000).toISOString(),
    scheduledDate: toLocalDateIso(nowDate),
    updatedAt: nowDate.toISOString()
  }
  writeAll(current.map((t) => (t.id === taskId ? updated : t)))
  void flushCloudSyncNow()
  return updated
}

export function deleteOnlinePatrolTasksBySourceReportId(sourceReportId: string): void {
  const current = readAll()
  const next = current.filter((t) => !(t.sourceReportId === sourceReportId && t.status === 'pending'))
  if (next.length !== current.length) {
    writeAll(next)
    void flushCloudSyncNow()
  }
}

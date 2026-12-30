import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import type { DepartmentKey } from '@/types/domain'
import type { Session } from '@/utils/auth'

export type NotificationKind =
  | 'lead_assign'
  | 'handover_review'
  | 'handover_rejected'
  | 'kefu_handoff'
  | 'store_assigned'
export type NotificationTargetRole = 'zhaoshang_leader' | 'kefu_team'

export interface AppNotification {
  id: string
  recipientName: string
  kind?: NotificationKind
  targetRole?: NotificationTargetRole
  targetPath?: string
  caseId: string
  customerTitle: string
  note?: string
  assignedBy: string
  dept: DepartmentKey
  createdAt: string
  read: boolean
  /** 标记为已处理的时间戳，满 30 天后自动清理 */
  processedAt?: string
}

const STORAGE_KEY = 'bonbon.notifications.v1'
const PATROL_MAIL_STATE_KEY = 'bonbon:patrol-mail-state:v1'
const LEGACY_PATROL_READ_KEY = 'bonbon:topbar-patrol-notice-read:v1'
const PROCESSED_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_NOTIFICATIONS = 120
const MAX_DELETED_PATROL_MAIL_IDS = 200

let cachedRaw: string | null = null
let cachedList: AppNotification[] = []
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((listener) => listener())
}

function isExpiredProcessed(item: AppNotification, nowMs: number): boolean {
  if (!item.read) return false
  const stamp = Date.parse(item.processedAt || item.createdAt)
  if (!Number.isFinite(stamp)) return false
  return nowMs - stamp >= PROCESSED_TTL_MS
}

function pruneNotifications(list: AppNotification[], nowMs = Date.now()): AppNotification[] {
  const fresh = list.filter((item) => !isExpiredProcessed(item, nowMs))
  if (fresh.length <= MAX_NOTIFICATIONS) return fresh
  const unread = fresh.filter((item) => !item.read)
  const read = fresh.filter((item) => item.read)
  const keepReadCount = Math.max(0, MAX_NOTIFICATIONS - unread.length)
  return [...unread, ...read.slice(0, keepReadCount)]
}

function readAll(): AppNotification[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedList
    cachedRaw = raw
    if (!raw) {
      cachedList = []
      return cachedList
    }
    const parsed: unknown = JSON.parse(raw)
    const rawList = Array.isArray(parsed) ? (parsed as AppNotification[]) : []
    const pruned = pruneNotifications(rawList, Date.now())
    if (pruned.length !== rawList.length) {
      const nextRaw = JSON.stringify(pruned)
      window.localStorage.setItem(STORAGE_KEY, nextRaw)
      cachedRaw = nextRaw
    }
    cachedList = pruned
    return cachedList
  } catch {
    return []
  }
}

function writeAll(next: AppNotification[]): void {
  try {
    const raw = JSON.stringify(next)
    window.localStorage.setItem(STORAGE_KEY, raw)
    cachedRaw = raw
    cachedList = next
  } catch {
    cachedList = next
  }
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

export function notificationMatchesSession(
  item: AppNotification,
  session: Pick<Session, 'displayName' | 'role' | 'department' | 'departments' | 'quyuRole'> | null
): boolean {
  if (!session) return false
  const name = session.displayName.trim()
  if (name && item.recipientName === name) return true
  if (item.targetRole === 'zhaoshang_leader') {
    return (
      session.role === 'admin' ||
      (session.role === 'dept_admin' && session.department === 'zhaoshang')
    )
  }
  if (item.targetRole === 'kefu_team') {
    return session.role === 'admin' || session.department === 'kefu'
  }
  /* 选址评估对话同步给区域运营部/招商中心部门主管可见（排除自己发出的通知） */
  const isLocationDialog =
    Boolean(item.targetPath?.includes('locationId=')) || Boolean(item.caseId?.startsWith('loc-'))
  if (isLocationDialog && (!name || item.assignedBy.trim() !== name)) {
    const depts = session.departments?.length
      ? session.departments
      : session.department
        ? [session.department]
        : []
    const isDeptManager =
      session.quyuRole === 'gm' ||
      (session.role === 'dept_admin' && (depts.includes('quyu') || depts.includes('zhaoshang')))
    if (isDeptManager) return true
  }
  return false
}

export function pushLeadAssignNotification(input: {
  recipientName: string
  kind?: NotificationKind
  targetRole?: NotificationTargetRole
  targetPath?: string
  caseId: string
  customerTitle: string
  note?: string
  assignedBy: string
  dept: DepartmentKey
}): AppNotification {
  const kind = input.kind ?? 'lead_assign'
  const recipientKey = input.recipientName.trim()
  const nowIso = new Date().toISOString()
  const current = readAll()
  const existingIdx = current.findIndex(
    (n) =>
      !n.read &&
      n.recipientName.trim() === recipientKey &&
      n.caseId === input.caseId &&
      (n.kind ?? 'lead_assign') === kind
  )
  if (existingIdx >= 0) {
    const updated: AppNotification = {
      ...current[existingIdx],
      customerTitle: input.customerTitle,
      note: input.note?.trim() || undefined,
      assignedBy: input.assignedBy,
      targetPath: input.targetPath ?? current[existingIdx].targetPath,
      targetRole: input.targetRole ?? current[existingIdx].targetRole,
      dept: input.dept,
      createdAt: nowIso
    }
    const rest = current.filter((_, i) => i !== existingIdx)
    writeAll(pruneNotifications([updated, ...rest]))
    return updated
  }
  const item: AppNotification = {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recipientName: input.recipientName,
    kind,
    targetRole: input.targetRole,
    targetPath: input.targetPath,
    caseId: input.caseId,
    customerTitle: input.customerTitle,
    note: input.note?.trim() || undefined,
    assignedBy: input.assignedBy,
    dept: input.dept,
    createdAt: nowIso,
    read: false
  }
  writeAll(pruneNotifications([item, ...current]))
  return item
}

export function markNotificationRead(id: string): void {
  const current = readAll()
  const now = new Date().toISOString()
  let changed = false
  const next = current.map((item) => {
    if (item.id === id && !item.read) {
      changed = true
      return { ...item, read: true, processedAt: now }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function removeNotificationsByCaseIds(caseIds: string[]): void {
  if (caseIds.length === 0) return
  const targetSet = new Set(caseIds.filter(Boolean))
  if (targetSet.size === 0) return
  const current = readAll()
  const next = current.filter((item) => !targetSet.has(item.caseId))
  if (next.length !== current.length) {
    writeAll(next)
  }
}

export function markCaseNotificationsRead(caseId: string, kind?: NotificationKind): void {
  const current = readAll()
  const now = new Date().toISOString()
  let changed = false
  const next = current.map((item) => {
    if (item.caseId === caseId && (!kind || item.kind === kind) && !item.read) {
      changed = true
      return { ...item, read: true, processedAt: now }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function markAllNotificationsReadForSession(
  session: Pick<Session, 'displayName' | 'role' | 'department' | 'departments' | 'quyuRole'> | null
): void {
  if (!session) return
  const current = readAll()
  const now = new Date().toISOString()
  let changed = false
  const next = current.map((item) => {
    if (notificationMatchesSession(item, session) && !item.read) {
      changed = true
      return { ...item, read: true, processedAt: now }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function deleteNotification(id: string): void {
  const current = readAll()
  const next = current.filter((item) => item.id !== id)
  if (next.length !== current.length) writeAll(next)
}

export function clearProcessedNotificationsForSession(
  session: Pick<Session, 'displayName' | 'role' | 'department' | 'departments' | 'quyuRole'> | null
): void {
  if (!session) return
  const current = readAll()
  const next = current.filter(
    (item) => !(notificationMatchesSession(item, session) && item.read)
  )
  if (next.length !== current.length) writeAll(next)
}

/* ---------------- 巡检预警邮件的已处理 / 30 天过期 / 手动删除状态（PC 与移动共享） ---------------- */

export interface PatrolMailState {
  processedAt: Record<string, number>
  deletedIds: string[]
}

const patrolStateListeners = new Set<() => void>()
let cachedPatrolRaw: string | null = null
let cachedPatrolState: PatrolMailState = { processedAt: {}, deletedIds: [] }

function emitPatrolState(): void {
  patrolStateListeners.forEach((fn) => fn())
}

export function readPatrolMailState(): PatrolMailState {
  try {
    const raw = window.localStorage.getItem(PATROL_MAIL_STATE_KEY)
    if (raw === cachedPatrolRaw && raw !== null) return cachedPatrolState
    let state: PatrolMailState = { processedAt: {}, deletedIds: [] }
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PatrolMailState>
      state = {
        processedAt:
          parsed.processedAt && typeof parsed.processedAt === 'object' ? parsed.processedAt : {},
        deletedIds: Array.isArray(parsed.deletedIds)
          ? parsed.deletedIds.filter((x): x is string => typeof x === 'string')
          : []
      }
    } else {
      /* 兼容旧版巡检已读列表 */
      const legacyRaw = window.localStorage.getItem(LEGACY_PATROL_READ_KEY)
      if (legacyRaw) {
        const legacyIds = JSON.parse(legacyRaw)
        if (Array.isArray(legacyIds)) {
          const now = Date.now()
          for (const id of legacyIds) {
            if (typeof id === 'string') state.processedAt[id] = now
          }
        }
      }
    }

    const nowMs = Date.now()
    let expired = false
    const nextProcessed: Record<string, number> = {}
    const deletedSet = new Set(state.deletedIds)
    for (const [id, ts] of Object.entries(state.processedAt)) {
      if (typeof ts === 'number' && nowMs - ts >= PROCESSED_TTL_MS) {
        deletedSet.add(id)
        expired = true
      } else if (typeof ts === 'number') {
        nextProcessed[id] = ts
      }
    }
    const cappedDeleted = Array.from(deletedSet).slice(-MAX_DELETED_PATROL_MAIL_IDS)
    const normalized: PatrolMailState = {
      processedAt: nextProcessed,
      deletedIds: cappedDeleted
    }
    const serialized = JSON.stringify(normalized)
    if (expired || !raw || cappedDeleted.length !== deletedSet.size) {
      window.localStorage.setItem(PATROL_MAIL_STATE_KEY, serialized)
    }
    cachedPatrolRaw = serialized
    cachedPatrolState = normalized
    return normalized
  } catch {
    return { processedAt: {}, deletedIds: [] }
  }
}

function writePatrolMailState(next: PatrolMailState): void {
  try {
    const raw = JSON.stringify(next)
    window.localStorage.setItem(PATROL_MAIL_STATE_KEY, raw)
    cachedPatrolRaw = raw
    cachedPatrolState = next
  } catch {
    cachedPatrolState = next
  }
  emitPatrolState()
}

export function usePatrolMailState(): PatrolMailState {
  return useSyncExternalStore(
    (listener) => {
      patrolStateListeners.add(listener)
      return () => patrolStateListeners.delete(listener)
    },
    readPatrolMailState,
    () => ({ processedAt: {}, deletedIds: [] })
  )
}

export function markPatrolMailsProcessed(ids: string[]): void {
  if (ids.length === 0) return
  const cur = readPatrolMailState()
  const now = Date.now()
  const nextProcessed = { ...cur.processedAt }
  let changed = false
  for (const id of ids) {
    if (!nextProcessed[id]) {
      nextProcessed[id] = now
      changed = true
    }
  }
  if (changed) writePatrolMailState({ ...cur, processedAt: nextProcessed })
}

export function deletePatrolMails(ids: string[]): void {
  if (ids.length === 0) return
  const cur = readPatrolMailState()
  const nextDeleted = new Set(cur.deletedIds)
  const nextProcessed = { ...cur.processedAt }
  for (const id of ids) {
    nextDeleted.add(id)
    delete nextProcessed[id]
  }
  writePatrolMailState({
    processedAt: nextProcessed,
    deletedIds: Array.from(nextDeleted).slice(-MAX_DELETED_PATROL_MAIL_IDS)
  })
}

export function useNotificationsFor(
  session: Pick<Session, 'displayName' | 'role' | 'department' | 'departments' | 'quyuRole'> | null
): {
  all: AppNotification[]
  unread: AppNotification[]
} {
  const list = useSyncExternalStore(subscribe, readAll, () => [])
  if (!session) return { all: [], unread: [] }
  const mine = list.filter((item) => notificationMatchesSession(item, session))
  const unread = mine.filter((item) => !item.read)
  return { all: mine, unread }
}

/* 拼接通知跳转地址，附带 caseId 以便目标页面自动定位对应客户与任务节点 */
export function notificationTargetUrl(
  item: Pick<AppNotification, 'targetPath' | 'caseId' | 'dept'> | undefined,
  fallback = '/dept/zhaoshang?stage=tab2'
): string {
  const base = item?.targetPath || (item?.dept ? `/dept/${item.dept}` : fallback)
  if (!item?.caseId) return base
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}caseId=${encodeURIComponent(item.caseId)}`
}

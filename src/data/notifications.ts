import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import type { DepartmentKey } from '@/types/domain'
import { getSession, type Session } from '@/utils/auth'

export type NotificationKind =
  | 'lead_assign'
  | 'handover_review'
  | 'handover_rejected'
  | 'kefu_handoff'
  | 'store_assigned'
  | 'schedule_assigned'
  | 'health_cert_review'
  | 'staff_inventory_resign'
export type NotificationTargetRole =
  | 'zhaoshang_leader'
  | 'kefu_team'
  | 'staff_compliance_reviewers'

export interface AppNotification {
  id: string
  recipientName: string
  recipientUsername?: string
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
  /** 标记为已处理的时间戳，满 7 天后自动清理 */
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

export type NotificationSessionLike = Pick<
  Session,
  'displayName' | 'role' | 'department' | 'departments' | 'quyuRole'
> & { username?: string }

export function notificationMatchesSession(
  item: AppNotification,
  session: NotificationSessionLike | null
): boolean {
  if (!session) return false
  const uname = session.username?.trim().toLowerCase()
  if (uname && item.recipientUsername?.trim().toLowerCase() === uname) return true
  const name = session.displayName.trim()
  if (name && item.recipientName.trim() === name) return true
  if (uname && item.recipientName.trim().toLowerCase() === uname) return true
  if (item.targetRole === 'zhaoshang_leader') {
    return (
      session.role === 'admin' ||
      (session.role === 'dept_admin' && session.department === 'zhaoshang')
    )
  }
  if (item.targetRole === 'kefu_team') {
    return session.role === 'admin' || session.department === 'kefu'
  }
  if (item.targetRole === 'staff_compliance_reviewers') {
    if (session.role === 'admin') return true
    const depts = session.departments?.length
      ? session.departments
      : session.department
        ? [session.department]
        : []
    return depts.some((d) => d === 'quyu' || d === 'kefu' || d === 'peixun')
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
  recipientUsername?: string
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
  const recipientUname = input.recipientUsername?.trim().toLowerCase() || undefined
  const nowIso = new Date().toISOString()
  const current = readAll()
  const existingIdx = current.findIndex(
    (n) =>
      !n.read &&
      (n.recipientName.trim() === recipientKey ||
        (recipientUname && n.recipientUsername?.trim().toLowerCase() === recipientUname)) &&
      n.caseId === input.caseId &&
      (n.kind ?? 'lead_assign') === kind
  )
  if (existingIdx >= 0) {
    const updated: AppNotification = {
      ...current[existingIdx],
      recipientName: input.recipientName,
      recipientUsername: recipientUname ?? current[existingIdx].recipientUsername,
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
    ...(recipientUname ? { recipientUsername: recipientUname } : {}),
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
  session: NotificationSessionLike | null
): void {
  if (!session) return
  const current = readAll()
  const next = current.filter(
    (item) => !(notificationMatchesSession(item, session) && item.read)
  )
  if (next.length !== current.length) writeAll(next)
}

/* ---------------- 巡检预警邮件的已处理 / 7 天过期 / 手动删除状态（按账号隔离，PC 与移动共享） ---------------- */

export interface PatrolMailState {
  processedAt: Record<string, number>
  deletedIds: string[]
}

interface PatrolMailStoreEnvelope {
  byUser: Record<string, PatrolMailState>
}

const patrolStateListeners = new Set<() => void>()
let cachedPatrolRaw: string | null = null
let cachedPatrolUserKey: string | null = null
let cachedPatrolState: PatrolMailState = { processedAt: {}, deletedIds: [] }

function currentPatrolMailUserKey(): string {
  const s = getSession()
  const uname = s?.username?.trim().toLowerCase()
  return uname || '__guest__'
}

function emitPatrolState(): void {
  patrolStateListeners.forEach((fn) => fn())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === PATROL_MAIL_STATE_KEY) {
      cachedPatrolRaw = null
      emitPatrolState()
    }
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedPatrolRaw = null
    emitPatrolState()
  })
}

function normalizeUserMailState(rawState?: Partial<PatrolMailState>): {
  state: PatrolMailState
  changed: boolean
} {
  const baseProcessed =
    rawState?.processedAt && typeof rawState.processedAt === 'object' ? rawState.processedAt : {}
  const baseDeleted = Array.isArray(rawState?.deletedIds)
    ? rawState.deletedIds.filter((x): x is string => typeof x === 'string')
    : []
  const nowMs = Date.now()
  let changed = false
  const nextProcessed: Record<string, number> = {}
  const deletedSet = new Set(baseDeleted)
  for (const [id, ts] of Object.entries(baseProcessed)) {
    if (typeof ts === 'number' && nowMs - ts >= PROCESSED_TTL_MS) {
      deletedSet.add(id)
      changed = true
    } else if (typeof ts === 'number') {
      nextProcessed[id] = ts
    }
  }
  const cappedDeleted = Array.from(deletedSet).slice(-MAX_DELETED_PATROL_MAIL_IDS)
  if (cappedDeleted.length !== deletedSet.size) changed = true
  return {
    state: { processedAt: nextProcessed, deletedIds: cappedDeleted },
    changed
  }
}

function readPatrolMailEnvelope(): { envelope: PatrolMailStoreEnvelope; raw: string | null } {
  try {
    const raw = window.localStorage.getItem(PATROL_MAIL_STATE_KEY)
    if (!raw) {
      const legacyRaw = window.localStorage.getItem(LEGACY_PATROL_READ_KEY)
      if (legacyRaw) {
        const legacyIds = JSON.parse(legacyRaw)
        if (Array.isArray(legacyIds)) {
          const now = Date.now()
          const processedAt: Record<string, number> = {}
          for (const id of legacyIds) {
            if (typeof id === 'string') processedAt[id] = now
          }
          const userKey = currentPatrolMailUserKey()
          return {
            envelope: { byUser: { [userKey]: { processedAt, deletedIds: [] } } },
            raw: null
          }
        }
      }
      return { envelope: { byUser: {} }, raw: null }
    }
    const parsed = JSON.parse(raw) as Partial<PatrolMailStoreEnvelope> & Partial<PatrolMailState>
    if (parsed.byUser && typeof parsed.byUser === 'object') {
      return { envelope: { byUser: { ...parsed.byUser } }, raw }
    }
    /* 旧版全局共享格式：仅保留为空隔离结构，不再让单人历史污染全员 */
    return { envelope: { byUser: {} }, raw }
  } catch {
    return { envelope: { byUser: {} }, raw: null }
  }
}

export function readPatrolMailState(): PatrolMailState {
  try {
    const userKey = currentPatrolMailUserKey()
    const raw = window.localStorage.getItem(PATROL_MAIL_STATE_KEY)
    if (raw === cachedPatrolRaw && userKey === cachedPatrolUserKey && raw !== null) {
      return cachedPatrolState
    }
    const { envelope } = readPatrolMailEnvelope()
    const { state, changed } = normalizeUserMailState(envelope.byUser[userKey])
    if (changed || !raw) {
      envelope.byUser[userKey] = state
      const serialized = JSON.stringify(envelope)
      window.localStorage.setItem(PATROL_MAIL_STATE_KEY, serialized)
      cachedPatrolRaw = serialized
    } else {
      cachedPatrolRaw = raw
    }
    cachedPatrolUserKey = userKey
    cachedPatrolState = state
    return state
  } catch {
    return { processedAt: {}, deletedIds: [] }
  }
}

function writePatrolMailState(next: PatrolMailState): void {
  const userKey = currentPatrolMailUserKey()
  try {
    const { envelope } = readPatrolMailEnvelope()
    envelope.byUser[userKey] = next
    const raw = JSON.stringify(envelope)
    window.localStorage.setItem(PATROL_MAIL_STATE_KEY, raw)
    cachedPatrolRaw = raw
    cachedPatrolUserKey = userKey
    cachedPatrolState = next
  } catch {
    cachedPatrolUserKey = userKey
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
  session: NotificationSessionLike | null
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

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
}

const STORAGE_KEY = 'bonbon.notifications.v1'

let cachedRaw: string | null = null
let cachedList: AppNotification[] = []
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((listener) => listener())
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
    cachedList = Array.isArray(parsed) ? (parsed as AppNotification[]) : []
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
  session: Pick<Session, 'displayName' | 'role' | 'department'> | null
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
  const item: AppNotification = {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recipientName: input.recipientName,
    kind: input.kind ?? 'lead_assign',
    targetRole: input.targetRole,
    targetPath: input.targetPath,
    caseId: input.caseId,
    customerTitle: input.customerTitle,
    note: input.note?.trim() || undefined,
    assignedBy: input.assignedBy,
    dept: input.dept,
    createdAt: new Date().toISOString(),
    read: false
  }
  const current = readAll()
  writeAll([item, ...current])
  return item
}

export function markNotificationRead(id: string): void {
  const current = readAll()
  let changed = false
  const next = current.map((item) => {
    if (item.id === id && !item.read) {
      changed = true
      return { ...item, read: true }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function markCaseNotificationsRead(caseId: string, kind?: NotificationKind): void {
  const current = readAll()
  let changed = false
  const next = current.map((item) => {
    if (item.caseId === caseId && (!kind || item.kind === kind) && !item.read) {
      changed = true
      return { ...item, read: true }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function markAllNotificationsReadForSession(
  session: Pick<Session, 'displayName' | 'role' | 'department'> | null
): void {
  if (!session) return
  const current = readAll()
  let changed = false
  const next = current.map((item) => {
    if (notificationMatchesSession(item, session) && !item.read) {
      changed = true
      return { ...item, read: true }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function useNotificationsFor(
  session: Pick<Session, 'displayName' | 'role' | 'department'> | null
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

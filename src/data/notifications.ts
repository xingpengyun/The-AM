import { useSyncExternalStore } from 'react'
import type { DepartmentKey } from '@/types/domain'

export interface AppNotification {
  id: string
  recipientName: string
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
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function pushLeadAssignNotification(input: {
  recipientName: string
  caseId: string
  customerTitle: string
  note?: string
  assignedBy: string
  dept: DepartmentKey
}): AppNotification {
  const item: AppNotification = {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recipientName: input.recipientName,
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

export function markAllNotificationsReadFor(recipientName: string): void {
  const target = recipientName.trim()
  if (!target) return
  const current = readAll()
  let changed = false
  const next = current.map((item) => {
    if (item.recipientName === target && !item.read) {
      changed = true
      return { ...item, read: true }
    }
    return item
  })
  if (changed) writeAll(next)
}

export function useNotificationsFor(recipientName?: string | null): {
  all: AppNotification[]
  unread: AppNotification[]
} {
  const list = useSyncExternalStore(subscribe, readAll, () => [])
  const target = recipientName?.trim() ?? ''
  if (!target) return { all: [], unread: [] }
  const mine = list.filter((item) => item.recipientName === target)
  const unread = mine.filter((item) => !item.read)
  return { all: mine, unread }
}

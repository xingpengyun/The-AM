import { useSyncExternalStore } from 'react'
import { fetchCloudState, pushCloudState } from '@/api/client'

const EXCLUDED_SYNC_KEYS = new Set([
  'bonbon-theme',
  'bonbon:theme',
  'bonbon:session',
  'bonbon_session',
  'bonbon-sidebar-collapsed'
])

export type CloudSyncMode = 'local' | 'syncing' | 'cloud' | 'offline'

export interface CloudSyncStatus {
  mode: CloudSyncMode
  configured: boolean
  lastSyncedAt: string | null
}

let statusState: CloudSyncStatus = {
  mode: 'local',
  configured: false,
  lastSyncedAt: null
}

const statusListeners = new Set<() => void>()

function setStatus(patch: Partial<CloudSyncStatus>): void {
  statusState = { ...statusState, ...patch }
  statusListeners.forEach((fn) => fn())
}

export function useCloudSyncStatus(): CloudSyncStatus {
  return useSyncExternalStore(
    (fn) => {
      statusListeners.add(fn)
      return () => statusListeners.delete(fn)
    },
    () => statusState,
    () => statusState
  )
}

export function isCloudSyncKey(key: string): boolean {
  return key.startsWith('bonbon') && !EXCLUDED_SYNC_KEYS.has(key)
}

let installed = false
let suppressHook = false
let cloudAvailable = false
const pendingEntries: Record<string, string | null> = {}
let flushTimer: number | null = null

function scheduleFlush(): void {
  if (!cloudAvailable || typeof window === 'undefined') return
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer)
  }
  flushTimer = window.setTimeout(() => {
    flushTimer = null
    void flushPending()
  }, 500)
}

async function flushPending(): Promise<void> {
  const keys = Object.keys(pendingEntries)
  if (!cloudAvailable || keys.length === 0) return

  const batch: Record<string, string | null> = {}
  for (const k of keys) {
    batch[k] = pendingEntries[k] ?? null
    delete pendingEntries[k]
  }

  setStatus({ mode: 'syncing' })
  const ok = await pushCloudState(batch)
  if (ok) {
    setStatus({
      mode: 'cloud',
      configured: true,
      lastSyncedAt: new Date().toISOString()
    })
  } else {
    /* 写回失败时放回待同步队列，待下次操作重试 */
    for (const [k, v] of Object.entries(batch)) {
      if (!(k in pendingEntries)) pendingEntries[k] = v
    }
    setStatus({ mode: 'offline' })
  }
}

function installStorageSyncHook(): void {
  if (installed || typeof window === 'undefined' || typeof Storage === 'undefined') return
  installed = true

  const rawSetItem = Storage.prototype.setItem
  const rawRemoveItem = Storage.prototype.removeItem

  Storage.prototype.setItem = function (key: string, value: string): void {
    rawSetItem.call(this, key, value)
    if (!suppressHook && this === window.localStorage && isCloudSyncKey(key)) {
      pendingEntries[key] = value
      scheduleFlush()
    }
  }

  Storage.prototype.removeItem = function (key: string): void {
    rawRemoveItem.call(this, key)
    if (!suppressHook && this === window.localStorage && isCloudSyncKey(key)) {
      pendingEntries[key] = null
      scheduleFlush()
    }
  }
}

function collectLocalSyncEntries(): Record<string, string> {
  const entries: Record<string, string> = {}
  if (typeof window === 'undefined') return entries
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i)
    if (!key || !isCloudSyncKey(key)) continue
    const val = window.localStorage.getItem(key)
    if (typeof val === 'string') {
      entries[key] = val
    }
  }
  return entries
}

export async function initCloudSync(): Promise<void> {
  if (typeof window === 'undefined') return
  installStorageSyncHook()

  const remote = await fetchCloudState(3000)
  if (!remote.ok || !remote.configured) {
    cloudAvailable = false
    setStatus({ mode: 'local', configured: false })
    return
  }

  cloudAvailable = true
  const remoteEntries = remote.entries ?? {}
  const remoteKeys = Object.keys(remoteEntries)

  if (remoteKeys.length > 0) {
    suppressHook = true
    try {
      for (const [key, value] of Object.entries(remoteEntries)) {
        if (isCloudSyncKey(key) && typeof value === 'string') {
          window.localStorage.setItem(key, value)
        }
      }
    } finally {
      suppressHook = false
    }
    setStatus({
      mode: 'cloud',
      configured: true,
      lastSyncedAt: new Date().toISOString()
    })
    return
  }

  /* 若云端暂为空库而本地已有业务数据，首次自动上传初始化云端数据 */
  const localEntries = collectLocalSyncEntries()
  if (Object.keys(localEntries).length > 0) {
    await pushCloudState(localEntries)
  }

  setStatus({
    mode: 'cloud',
    configured: true,
    lastSyncedAt: new Date().toISOString()
  })
}

export async function forcePushAllToCloud(): Promise<boolean> {
  const localEntries = collectLocalSyncEntries()
  if (Object.keys(localEntries).length === 0) return true
  setStatus({ mode: 'syncing' })
  const ok = await pushCloudState(localEntries)
  if (ok) {
    cloudAvailable = true
    setStatus({
      mode: 'cloud',
      configured: true,
      lastSyncedAt: new Date().toISOString()
    })
  } else {
    setStatus({ mode: 'offline' })
  }
  return ok
}

export function exportAllLocalStateJson(): string {
  const entries = collectLocalSyncEntries()
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      entries
    },
    null,
    2
  )
}

export async function importAllLocalStateJson(raw: string): Promise<number> {
  if (typeof window === 'undefined') return 0
  const parsed = JSON.parse(raw) as { entries?: Record<string, string> } | null
  const entries = parsed?.entries
  if (!entries || typeof entries !== 'object') {
    throw new Error('备份文件格式无效')
  }
  let count = 0
  suppressHook = true
  try {
    for (const [key, val] of Object.entries(entries)) {
      if (isCloudSyncKey(key) && typeof val === 'string') {
        window.localStorage.setItem(key, val)
        count += 1
      }
    }
  } finally {
    suppressHook = false
  }
  if (cloudAvailable) {
    await forcePushAllToCloud()
  }
  return count
}

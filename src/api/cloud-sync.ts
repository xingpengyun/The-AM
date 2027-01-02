import { useSyncExternalStore } from 'react'
import {
  apiUrl,
  COS_LEARNER_STATE_URL,
  fetchCloudState,
  fetchCloudStateVersion,
  IS_STANDALONE_LEARNER,
  pushCloudState,
  type CloudSyncScope
} from '@/api/client'

export type { CloudSyncScope }

export const CLOUD_STATE_HYDRATED_EVENT = 'bonbon:cloud-state-hydrated'
export const PATROL_REPORTS_REMOTE_CHANGED_EVENT = 'bonbon:patrol-reports-remote-changed'
export const PATROL_RECTIFY_REMOTE_CHANGED_EVENT = 'bonbon:patrol-rectify-remote-changed'

const PATROL_REPORTS_KEY = 'bonbon:patrol-reports:v1'
const PATROL_RECTIFY_KEY = 'bonbon:patrol-rectify-tasks:v1'

const SESSION_STORAGE_KEY = 'bonbon.session.v1'
const INSPECTION_TRAINING_KEY = 'bonbon.inspection-training.v1'

const EXCLUDED_SYNC_KEYS = new Set([
  'bonbon-theme',
  'bonbon:theme',
  'bonbon.theme.v1',
  'bonbon.workspace-theme.v1',
  'bonbon:session',
  'bonbon_session',
  'bonbon.session.v1',
  'bonbon.login-guard.v1',
  'bonbon-sidebar-collapsed',
  'bonbon:sidebar-collapsed',
  'bonbon:backend-jwt',
  'bonbon:floating-bot-pos',
  'bonbon:api-trace-enabled',
  'bonbon:patrol-active-session:v1',
  'bonbon:operation-logs:v1',
  'bonbon:patrol-reports:v1',
  'bonbon:patrol-rectify-tasks:v1'
])

/* 加盟商管理开通的外部账号仅可访问移动端课程学习，本地仅保留以下必要缓存键 */
const EXTERNAL_ALLOWED_LOCAL_KEYS = new Set([
  SESSION_STORAGE_KEY,
  'bonbon.login-guard.v1',
  'bonbon.theme.v1',
  'bonbon.workspace-theme.v1',
  'bonbon-theme',
  'bonbon:theme',
  INSPECTION_TRAINING_KEY,
  'bonbon.course-manage.v2',
  'bonbon.course-manage.old-tier.v1',
  'bonbon:training-exam:v1',
  'bonbon:media-cloud-urls:v1',
  'bonbon:course-study-seconds',
  'bonbon:item-study-seconds',
  'bonbon:learner-added-courses',
  'bonbon:learner-study-history',
  'bonbon:learner-study-progress',
  'bonbon:learner-study-elapsed',
  'bonbon:learner-checked-days',
  'bonbon:learner-checked-days:v2',
  'bonbon:learner-active-skin',
  'bonbon:learner-active-title-tier',
  'bonbon:mobile-inspection-tasks-v1',
  'bonbon:patrol-config:v1',
  'bonbon:staff-health-cert:v1',
  'bonbon:patrol-reports:v1',
  'bonbon:patrol-rectify-tasks:v1'
])

const EXTERNAL_SYNC_KEYS = new Set([
  'bonbon.course-manage.v2',
  'bonbon.course-manage.old-tier.v1',
  'bonbon:training-exam:v1',
  'bonbon:media-cloud-urls:v1',
  'bonbon:course-study-seconds',
  'bonbon:item-study-seconds',
  'bonbon:patrol-config:v1',
  'bonbon:staff-health-cert:v1',
  'bonbon.notifications.v1',
  INSPECTION_TRAINING_KEY
])

const EXTERNAL_PUSH_KEYS = new Set([
  'bonbon:course-study-seconds',
  'bonbon:item-study-seconds',
  'bonbon:staff-health-cert:v1',
  'bonbon.notifications.v1'
])

const AUTH_SYNC_KEYS = new Set([
  'bonbon.accounts.v1',
  INSPECTION_TRAINING_KEY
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
  if (key.startsWith('bonbon:patrol-draft:')) return false
  return key.startsWith('bonbon') && !EXCLUDED_SYNC_KEYS.has(key)
}

let installed = false
let suppressHook = false
let cloudAvailable = false
let activeScope: CloudSyncScope = 'full'
const pendingEntries: Record<string, string | null> = {}
let flushTimer: number | null = null
let flushingInFlight = false
let refreshingInFlight = false
let pendingRefreshAfterFlush = false
let lastKnownRev: number | null = null
let liveStarted = false
let pollTimer: number | null = null
let sseSource: EventSource | null = null
let sseReconnectTimer: number | null = null
let liveCleanup: (() => void) | null = null
const CLOUD_POLL_INTERVAL_MS = 10000

interface StorageSyncDispatcher {
  onSetItem: (key: string, value: string) => void
  onRemoveItem: (key: string) => void
}

declare global {
  interface Window {
    __bonbonStorageSyncInstalled?: boolean
    __bonbonStorageSyncDispatcher?: StorageSyncDispatcher
  }
}

export function detectStoredSessionScope(): CloudSyncScope {
  if (IS_STANDALONE_LEARNER) return 'external'
  if (typeof window === 'undefined') return 'auth'
  try {
    const raw =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ??
      window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return 'auth'
    const parsed = JSON.parse(raw) as { expiresAt?: number; isExternal?: boolean } | null
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      return 'auth'
    }
    return parsed.isExternal ? 'external' : 'full'
  } catch {
    return 'auth'
  }
}

export function isExternalCacheKey(key: string): boolean {
  return EXTERNAL_ALLOWED_LOCAL_KEYS.has(key)
}

function isAllowedInScope(key: string, scope: CloudSyncScope): boolean {
  if (!isCloudSyncKey(key)) return false
  if (scope === 'full') return true
  if (scope === 'auth') return AUTH_SYNC_KEYS.has(key)
  return EXTERNAL_SYNC_KEYS.has(key)
}

function dispatchHydratedEvent(scope: CloudSyncScope): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CLOUD_STATE_HYDRATED_EVENT, { detail: { scope } }))
}

function clearPendingEntries(): void {
  for (const k of Object.keys(pendingEntries)) {
    delete pendingEntries[k]
  }
  if (flushTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(flushTimer)
    flushTimer = null
  }
}

/* 清理外部门店账号不需要的后台本地缓存（仅在已接入云端时清理，避免纯本地离线演示丢数据） */
export function pruneNonExternalLocalCache(force = false): number {
  if (typeof window === 'undefined') return 0
  if (!force && !cloudAvailable) return 0

  /* 若当前登录的是内部管理员（例如在手机独立端用 admin 登录测试），保留账号表避免 getSession 校验失效回跳登录页 */
  let keepInternalAccounts = false
  try {
    const rawSession =
      window.localStorage.getItem(SESSION_STORAGE_KEY) ??
      window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as { isExternal?: boolean } | null
      if (parsed && !parsed.isExternal) {
        keepInternalAccounts = true
      }
    }
  } catch {
    /* ignore */
  }

  let removed = 0
  const keysToRemove: string[] = []
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i)
    if (!key) continue
    if (keepInternalAccounts && key === 'bonbon.accounts.v1') continue
    if (key.startsWith('bonbon') && !EXTERNAL_ALLOWED_LOCAL_KEYS.has(key)) {
      keysToRemove.push(key)
    }
  }

  suppressHook = true
  try {
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key)
      removed += 1
    }
  } finally {
    suppressHook = false
  }

  /* 顺带清理后台图纸缓存库（外部账号不会访问设计图纸） */
  if ('indexedDB' in window) {
    try {
      window.indexedDB.deleteDatabase('bonbon-drawing-files-db')
    } catch {
      /* 忽略浏览器隐私模式限制 */
    }
  }

  return removed
}

function canWriteKeyInScope(key: string): boolean {
  const effectiveScope = detectStoredSessionScope()
  if (effectiveScope !== activeScope) {
    activeScope = effectiveScope
  }
  if (activeScope === 'full') return true
  if (activeScope === 'auth') return key === 'bonbon.accounts.v1'
  return EXTERNAL_PUSH_KEYS.has(key)
}

export function enqueueCloudSyncKey(key: string, value: string | null): void {
  if (typeof window === 'undefined') return
  if (!isCloudSyncKey(key) || !canWriteKeyInScope(key)) return
  pendingEntries[key] = value
  scheduleFlush()
}

function scheduleFlush(): void {
  if (typeof window === 'undefined') return
  const keys = Object.keys(pendingEntries)
  if (activeScope !== 'full' && !keys.some((k) => canWriteKeyInScope(k))) {
    return
  }
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer)
  }
  flushTimer = window.setTimeout(() => {
    flushTimer = null
    void flushPending()
  }, 500)
}

async function flushPending(): Promise<void> {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer)
    flushTimer = null
  }
  const keys = Object.keys(pendingEntries)
  if (keys.length === 0) return
  if (activeScope !== 'full' && !keys.some((k) => canWriteKeyInScope(k))) {
    return
  }

  const batch: Record<string, string | null> = {}
  for (const k of keys) {
    if (activeScope !== 'full' && !canWriteKeyInScope(k)) continue
    batch[k] = pendingEntries[k] ?? null
    delete pendingEntries[k]
  }
  if (Object.keys(batch).length === 0) return

  flushingInFlight = true
  setStatus({ mode: 'syncing' })
  try {
    const ok = await pushCloudState(batch)
    if (ok) {
      cloudAvailable = true
      setStatus({
        mode: 'cloud',
        configured: true,
        lastSyncedAt: new Date().toISOString()
      })
    } else {
      cloudAvailable = false
      /* 写回失败时放回待同步队列，待下次操作重试 */
      for (const [k, v] of Object.entries(batch)) {
        if (!(k in pendingEntries)) pendingEntries[k] = v
      }
      setStatus({ mode: 'offline' })
    }
  } finally {
    flushingInFlight = false
    if (pendingRefreshAfterFlush) {
      pendingRefreshAfterFlush = false
      void refreshCloudStateIfChanged().catch(() => undefined)
    }
  }
}

export async function flushCloudSyncNow(): Promise<void> {
  await flushPending()
}

function installStorageSyncHook(): void {
  if (typeof window === 'undefined' || typeof Storage === 'undefined') return
  window.__bonbonStorageSyncDispatcher = {
    onSetItem: (key: string, value: string) => {
      if (!suppressHook && canWriteKeyInScope(key) && isCloudSyncKey(key)) {
        pendingEntries[key] = value
        scheduleFlush()
      }
    },
    onRemoveItem: (key: string) => {
      if (!suppressHook && activeScope === 'full' && isCloudSyncKey(key)) {
        pendingEntries[key] = null
        scheduleFlush()
      }
    }
  }

  if (installed || window.__bonbonStorageSyncInstalled) {
    installed = true
    return
  }
  installed = true
  window.__bonbonStorageSyncInstalled = true

  const rawSetItem = Storage.prototype.setItem
  const rawRemoveItem = Storage.prototype.removeItem

  Storage.prototype.setItem = function (key: string, value: string): void {
    rawSetItem.call(this, key, value)
    if (this === window.localStorage) {
      window.__bonbonStorageSyncDispatcher?.onSetItem(key, value)
    }
  }

  Storage.prototype.removeItem = function (key: string): void {
    rawRemoveItem.call(this, key)
    if (this === window.localStorage) {
      window.__bonbonStorageSyncDispatcher?.onRemoveItem(key)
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

function mergeAccountsJson(localRaw: string | null, remoteRaw: string): string {
  if (!localRaw) return remoteRaw
  try {
    const localList = JSON.parse(localRaw)
    const remoteList = JSON.parse(remoteRaw)
    if (!Array.isArray(localList) || !Array.isArray(remoteList)) return remoteRaw
    const map = new Map<string, Record<string, unknown>>()
    for (const item of remoteList) {
      if (item && typeof item === 'object' && typeof item.username === 'string') {
        map.set(item.username.toLowerCase(), item as Record<string, unknown>)
      }
    }
    for (const item of localList) {
      if (!item || typeof item !== 'object' || typeof item.username !== 'string') continue
      const key = item.username.toLowerCase()
      const existing = map.get(key)
      if (!existing) {
        map.set(key, item as Record<string, unknown>)
      } else {
        const localTime = Date.parse(String(item.updatedAt ?? '')) || 0
        const remoteTime = Date.parse(String(existing.updatedAt ?? '')) || 0
        if (localTime > remoteTime) {
          map.set(key, item as Record<string, unknown>)
        }
      }
    }
    return JSON.stringify(Array.from(map.values()))
  } catch {
    return remoteRaw
  }
}

export async function syncCloudScope(scope: CloudSyncScope): Promise<void> {
  if (typeof window === 'undefined') return
  installStorageSyncHook()
  /* 若此前还有未推送的本地改动（例如刚创建/注册账号就退出登录），先立即推上云端再切换 scope */
  if (Object.keys(pendingEntries).length > 0) {
    await flushPending()
  }
  activeScope = scope
  if (scope !== 'full') {
    clearPendingEntries()
  }

  const remote = await fetchCloudState(15000, scope)
  if (!remote.ok || !remote.configured) {
    cloudAvailable = false
    setStatus({ mode: 'local', configured: false })
    return
  }

  cloudAvailable = true
  if (typeof remote.rev === 'number') {
    lastKnownRev = remote.rev
  }
  const remoteEntries = remote.entries ?? {}
  const remoteKeys = Object.keys(remoteEntries)

  if (remoteKeys.length > 0) {
    let accountsMergedDiff: string | null = null
    suppressHook = true
    try {
      for (const [key, value] of Object.entries(remoteEntries)) {
        if (isAllowedInScope(key, scope) && typeof value === 'string') {
          if (key === 'bonbon.accounts.v1') {
            const merged = mergeAccountsJson(window.localStorage.getItem(key), value)
            window.localStorage.setItem(key, merged)
            if (merged !== value) {
              accountsMergedDiff = merged
            }
          } else {
            window.localStorage.setItem(key, value)
          }
        }
      }
    } finally {
      suppressHook = false
    }
    if (accountsMergedDiff !== null) {
      pendingEntries['bonbon.accounts.v1'] = accountsMergedDiff
      scheduleFlush()
    }
    if (scope === 'external') {
      pruneNonExternalLocalCache()
    }
    dispatchHydratedEvent(scope)
    setStatus({
      mode: 'cloud',
      configured: true,
      lastSyncedAt: new Date().toISOString()
    })
    return
  }

  if (scope === 'external') {
    pruneNonExternalLocalCache()
  }

  /* 仅完整后台模式且云端为空库时，首次自动上传初始化云端数据 */
  if (scope === 'full') {
    const localEntries = collectLocalSyncEntries()
    if (Object.keys(localEntries).length > 0) {
      await pushCloudState(localEntries)
    }
  }

  dispatchHydratedEvent(scope)
  setStatus({
    mode: 'cloud',
    configured: true,
    lastSyncedAt: new Date().toISOString()
  })
}

export async function refreshCloudStateIfChanged(
  scope?: CloudSyncScope,
  onlyKeys?: string[],
  removedKeys?: string[]
): Promise<boolean> {
  if (typeof window === 'undefined') return false
  if (flushingInFlight) {
    pendingRefreshAfterFlush = true
    return false
  }
  if (refreshingInFlight) return false
  if (Object.keys(pendingEntries).length > 0) return false

  const targetScope = scope ?? detectStoredSessionScope()
  activeScope = targetScope
  const allowedOnlyKeys = onlyKeys
    ? onlyKeys.filter((k) => isAllowedInScope(k, targetScope))
    : undefined
  const allowedRemovedKeys = removedKeys
    ? removedKeys.filter((k) => isAllowedInScope(k, targetScope))
    : undefined

  /* 若 SSE 推来的是当前范围完全不关心的键，直接跳过请求 */
  if (
    allowedOnlyKeys !== undefined &&
    allowedOnlyKeys.length === 0 &&
    (!allowedRemovedKeys || allowedRemovedKeys.length === 0)
  ) {
    return false
  }

  refreshingInFlight = true
  try {
    let changedCount = 0
    let accountsMergedDiff: string | null = null

    if (allowedOnlyKeys === undefined || allowedOnlyKeys.length > 0) {
      const remote = await fetchCloudState(15000, targetScope, allowedOnlyKeys)
      if (!remote.ok || !remote.configured) return false
      cloudAvailable = true
      if (typeof remote.rev === 'number') {
        lastKnownRev = remote.rev
      }
      const remoteEntries = remote.entries ?? {}

      suppressHook = true
      try {
        for (const [key, value] of Object.entries(remoteEntries)) {
          if (!isAllowedInScope(key, targetScope) || typeof value !== 'string') continue
          const localVal = window.localStorage.getItem(key)
          if (key === 'bonbon.accounts.v1') {
            const merged = mergeAccountsJson(localVal, value)
            if (merged !== localVal) {
              window.localStorage.setItem(key, merged)
              changedCount += 1
            }
            if (merged !== value) {
              accountsMergedDiff = merged
            }
          } else if (localVal !== value) {
            window.localStorage.setItem(key, value)
            changedCount += 1
          }
        }
      } finally {
        suppressHook = false
      }
    }

    if (allowedRemovedKeys && allowedRemovedKeys.length > 0) {
      suppressHook = true
      try {
        for (const key of allowedRemovedKeys) {
          if (key in pendingEntries) continue
          if (window.localStorage.getItem(key) !== null) {
            window.localStorage.removeItem(key)
            changedCount += 1
          }
        }
      } finally {
        suppressHook = false
      }
    }

    if (accountsMergedDiff !== null) {
      pendingEntries['bonbon.accounts.v1'] = accountsMergedDiff
      scheduleFlush()
    }

    if (changedCount > 0) {
      dispatchHydratedEvent(targetScope)
      setStatus({
        mode: 'cloud',
        configured: true,
        lastSyncedAt: new Date().toISOString()
      })
      return true
    }
    return false
  } finally {
    refreshingInFlight = false
  }
}

function stopCloudSyncLiveUpdates(): void {
  if (liveCleanup) {
    liveCleanup()
    liveCleanup = null
  }
  if (pollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(pollTimer)
    pollTimer = null
  }
  if (sseReconnectTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(sseReconnectTimer)
    sseReconnectTimer = null
  }
  if (sseSource) {
    sseSource.close()
    sseSource = null
  }
  liveStarted = false
}

function connectStateEventStream(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return
  if (COS_LEARNER_STATE_URL || IS_STANDALONE_LEARNER) return
  if (sseSource) {
    sseSource.close()
    sseSource = null
  }
  try {
    const es = new EventSource(apiUrl('/api/state/stream'))
    sseSource = es
    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string
          rev?: number
          keys?: string[]
          removedKeys?: string[]
        }
        if (msg.type === 'connected') {
          if (typeof msg.rev === 'number') {
            if (lastKnownRev !== null && msg.rev !== lastKnownRev) {
              void refreshCloudStateIfChanged().catch(() => undefined)
              window.dispatchEvent(new CustomEvent(PATROL_REPORTS_REMOTE_CHANGED_EVENT))
              window.dispatchEvent(new CustomEvent(PATROL_RECTIFY_REMOTE_CHANGED_EVENT))
            } else {
              lastKnownRev = msg.rev
            }
          }
          return
        }
        if (msg.type === 'change') {
          const incomingRev = typeof msg.rev === 'number' ? msg.rev : null
          const nextKeys = Array.isArray(msg.keys) ? msg.keys : []
          const nextRemoved = Array.isArray(msg.removedKeys) ? msg.removedKeys : []
          const hasPatrolReports =
            nextKeys.includes(PATROL_REPORTS_KEY) || nextRemoved.includes(PATROL_REPORTS_KEY)
          const hasPatrolRectify =
            nextKeys.includes(PATROL_RECTIFY_KEY) || nextRemoved.includes(PATROL_RECTIFY_KEY)
          if (hasPatrolReports) {
            window.dispatchEvent(new CustomEvent(PATROL_REPORTS_REMOTE_CHANGED_EVENT))
          }
          if (hasPatrolRectify) {
            window.dispatchEvent(new CustomEvent(PATROL_RECTIFY_REMOTE_CHANGED_EVENT))
          }
          const kvKeys = nextKeys.filter(
            (k) => k !== PATROL_REPORTS_KEY && k !== PATROL_RECTIFY_KEY
          )
          const kvRemoved = nextRemoved.filter(
            (k) => k !== PATROL_REPORTS_KEY && k !== PATROL_RECTIFY_KEY
          )
          if (kvKeys.length === 0 && kvRemoved.length === 0) {
            if (incomingRev !== null) lastKnownRev = incomingRev
            return
          }
          void refreshCloudStateIfChanged(undefined, kvKeys, kvRemoved)
            .then(() => {
              if (incomingRev !== null) lastKnownRev = incomingRev
            })
            .catch(() => undefined)
        }
      } catch {
        // ignore malformed sse payload
      }
    }
    es.onerror = () => {
      es.close()
      if (sseSource === es) sseSource = null
      if (sseReconnectTimer === null && liveStarted) {
        sseReconnectTimer = window.setTimeout(() => {
          sseReconnectTimer = null
          if (liveStarted) connectStateEventStream()
        }, 5000)
      }
    }
  } catch {
    // 忽略 EventSource 初始化失败，交由轻量版本号轮询兜底
  }
}

function startCloudSyncLiveUpdates(): void {
  if (liveStarted || typeof window === 'undefined' || typeof document === 'undefined') return
  liveStarted = true
  installStorageSyncHook()

  const checkVersionAndRefresh = () => {
    if (document.visibilityState !== 'visible') return
    void fetchCloudStateVersion()
      .then((res) => {
        if (!res.ok || typeof res.rev !== 'number') return
        if (lastKnownRev === null || res.rev !== lastKnownRev) {
          void refreshCloudStateIfChanged().catch(() => undefined)
          window.dispatchEvent(new CustomEvent(PATROL_REPORTS_REMOTE_CHANGED_EVENT))
          window.dispatchEvent(new CustomEvent(PATROL_RECTIFY_REMOTE_CHANGED_EVENT))
        }
      })
      .catch(() => undefined)
  }

  pollTimer = window.setInterval(checkVersionAndRefresh, CLOUD_POLL_INTERVAL_MS)
  window.addEventListener('focus', checkVersionAndRefresh)
  document.addEventListener('visibilitychange', checkVersionAndRefresh)
  liveCleanup = () => {
    window.removeEventListener('focus', checkVersionAndRefresh)
    document.removeEventListener('visibilitychange', checkVersionAndRefresh)
  }

  connectStateEventStream()
}

export async function initCloudSync(scope?: CloudSyncScope): Promise<void> {
  const targetScope = scope ?? detectStoredSessionScope()
  await syncCloudScope(targetScope)
  startCloudSyncLiveUpdates()
}

/* 模块加载/HMR 热更新后自动接通实时更新，无需已打开的网页手动按 F5 */
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    startCloudSyncLiveUpdates()
  }, 0)
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      stopCloudSyncLiveUpdates()
    })
  }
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

/* 一键清空全部业务数据（本地 + 云端），保留账号表、登录会话与界面主题偏好 */
export async function clearAllBusinessDataAndSync(): Promise<{
  removedLocalKeys: number
  syncedCloud: boolean
}> {
  if (typeof window === 'undefined') {
    return { removedLocalKeys: 0, syncedCloud: false }
  }

  clearPendingEntries()

  const keepKeys = new Set<string>([
    ...EXCLUDED_SYNC_KEYS,
    'bonbon.accounts.v1'
  ])

  const deletionBatch: Record<string, null> = {}
  const localKeysToRemove: string[] = []

  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i)
    if (!key) continue
    if (key.startsWith('bonbon') && !keepKeys.has(key)) {
      localKeysToRemove.push(key)
      if (isCloudSyncKey(key)) {
        deletionBatch[key] = null
      }
    }
  }

  /* 顺带确保云端可能存在的其他业务键也一并置空删除 */
  const remote = await fetchCloudState(4000, 'full').catch(() => null)
  if (remote?.ok && remote.entries) {
    for (const key of Object.keys(remote.entries)) {
      if (isCloudSyncKey(key) && !keepKeys.has(key)) {
        deletionBatch[key] = null
      }
    }
  }

  suppressHook = true
  try {
    for (const key of localKeysToRemove) {
      window.localStorage.removeItem(key)
    }
  } finally {
    suppressHook = false
  }

  let syncedCloud = false
  if (Object.keys(deletionBatch).length > 0) {
    setStatus({ mode: 'syncing' })
    syncedCloud = await pushCloudState(deletionBatch)
    if (syncedCloud) {
      cloudAvailable = true
      setStatus({
        mode: 'cloud',
        configured: true,
        lastSyncedAt: new Date().toISOString()
      })
    } else {
      setStatus({ mode: 'offline' })
    }
  }

  dispatchHydratedEvent('full')
  return {
    removedLocalKeys: localKeysToRemove.length,
    syncedCloud
  }
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT, flushCloudSyncNow } from '@/api/cloud-sync'
import { normalizeProvinceName } from '@/data/china-regions'
import { normalizeStoreNameForMatch } from '@/data/patrol-reports'

export type PatrolFocusScopeType = 'all' | 'region' | 'stores'

export interface PatrolFocusTask {
  id: string
  /** 重点检查项标题（如「绿植」） */
  itemTitle: string
  /** 所属检查分类（如「QSC管控 · 品牌形象」） */
  itemGroup: string
  /** 检查项 ID（用于巡检表单精准跳转） */
  itemId?: string
  /** 下发范围：全网门店 / 指定省份区域 / 指定涉及门店 */
  scopeType: PatrolFocusScopeType
  /** scopeType === 'region' 时的省份名称 */
  targetRegion?: string
  /** scopeType === 'stores' 时的门店名称列表 */
  targetStoreNames?: string[]
  /** 补充重点复核说明（选填） */
  note?: string
  /** 下发人 */
  dispatchedBy: string
  /** 下发时间 ISO */
  dispatchedAt: string
  /** 是否生效中 */
  active: boolean
}

const STORAGE_KEY = 'bonbon:patrol-focus-tasks:v1'

let cachedRaw: string | null = null
let cachedList: PatrolFocusTask[] = []
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

function readAll(): PatrolFocusTask[] {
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
    cachedList = Array.isArray(parsed) ? (parsed as PatrolFocusTask[]) : []
    return cachedList
  } catch {
    return []
  }
}

function writeAll(next: PatrolFocusTask[]): void {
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

export function usePatrolFocusTasks(): PatrolFocusTask[] {
  return useSyncExternalStore(subscribe, readAll, () => [])
}

function shortProvince(prov?: string): string {
  return (prov ?? '')
    .trim()
    .replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市)$/, '')
}

export function formatFocusTaskScopeLabel(task: PatrolFocusTask): string {
  if (task.scopeType === 'region' && task.targetRegion) {
    return `${shortProvince(task.targetRegion)}区域`
  }
  if (task.scopeType === 'stores') {
    return `${task.targetStoreNames?.length ?? 0} 家门店`
  }
  return '全部门店'
}

export function dispatchPatrolFocusTask(input: {
  itemTitle: string
  itemGroup: string
  itemId?: string
  scopeType: PatrolFocusScopeType
  targetRegion?: string
  targetStoreNames?: string[]
  note?: string
  dispatchedBy: string
}): PatrolFocusTask {
  const cleanTitle = input.itemTitle.trim()
  const cleanRegion = input.targetRegion?.trim() || undefined
  const cleanStores = input.targetStoreNames
    ? Array.from(new Set(input.targetStoreNames.map((s) => s.trim()).filter(Boolean)))
    : undefined
  const nowIso = new Date().toISOString()

  const current = readAll()
  const existing = current.find(
    (t) =>
      t.active &&
      t.itemTitle.trim() === cleanTitle &&
      t.scopeType === input.scopeType &&
      (input.scopeType !== 'region' ||
        normalizeProvinceName(t.targetRegion ?? '') === normalizeProvinceName(cleanRegion ?? ''))
  )

  if (existing) {
    const mergedStores =
      input.scopeType === 'stores'
        ? Array.from(new Set([...(existing.targetStoreNames ?? []), ...(cleanStores ?? [])]))
        : undefined
    const updated: PatrolFocusTask = {
      ...existing,
      itemGroup: input.itemGroup || existing.itemGroup,
      itemId: input.itemId || existing.itemId,
      targetRegion: input.scopeType === 'region' ? cleanRegion : undefined,
      targetStoreNames: mergedStores,
      note: input.note?.trim() || existing.note,
      dispatchedBy: input.dispatchedBy,
      dispatchedAt: nowIso,
      active: true
    }
    writeAll([updated, ...current.filter((t) => t.id !== existing.id)])
    void flushCloudSyncNow()
    return updated
  }

  const created: PatrolFocusTask = {
    id: `pft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    itemTitle: cleanTitle,
    itemGroup: input.itemGroup,
    itemId: input.itemId,
    scopeType: input.scopeType,
    targetRegion: input.scopeType === 'region' ? cleanRegion : undefined,
    targetStoreNames: input.scopeType === 'stores' ? cleanStores : undefined,
    note: input.note?.trim() || undefined,
    dispatchedBy: input.dispatchedBy,
    dispatchedAt: nowIso,
    active: true
  }
  writeAll([created, ...current])
  void flushCloudSyncNow()
  return created
}

export function cancelPatrolFocusTask(id: string): void {
  const current = readAll()
  const next = current.filter((t) => t.id !== id)
  if (next.length === current.length) return
  writeAll(next)
  void flushCloudSyncNow()
}

export function doesFocusTaskMatchStore(
  task: PatrolFocusTask,
  store: { name?: string; province?: string; region?: string }
): boolean {
  if (!task.active) return false
  if (task.scopeType === 'all') return true
  if (task.scopeType === 'region') {
    const targetNorm = normalizeProvinceName(task.targetRegion ?? '')
    const targetShort = shortProvince(task.targetRegion)
    if (!targetNorm && !targetShort) return false
    if (store.province && normalizeProvinceName(store.province) === targetNorm) {
      return true
    }
    const regText = (store.region ?? '').trim()
    if (regText && targetShort && regText.includes(targetShort)) {
      return true
    }
    return false
  }
  if (task.scopeType === 'stores') {
    const storeNorm = normalizeStoreNameForMatch(store.name)
    if (!storeNorm) return false
    return (task.targetStoreNames ?? []).some(
      (n) => normalizeStoreNameForMatch(n) === storeNorm
    )
  }
  return false
}

export function getActiveFocusTasksForStore(
  tasks: PatrolFocusTask[],
  store: { name?: string; province?: string; region?: string }
): PatrolFocusTask[] {
  const matched: PatrolFocusTask[] = []
  const seenTitles = new Set<string>()
  for (const task of tasks) {
    if (!doesFocusTaskMatchStore(task, store)) continue
    const key = task.itemTitle.trim()
    if (seenTitles.has(key)) continue
    seenTitles.add(key)
    matched.push(task)
  }
  return matched
}

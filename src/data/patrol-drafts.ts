import type {
  OpeningDayKey,
  PatrolCategory,
  PatrolCheckInRecord
} from '@/data/patrol-reports'
import type { SelfCheckShift } from '@/data/patrol-config'

export interface OfflineEntryDraft {
  selectedScore?: number
  notApplicable?: boolean
  redlineViolated?: boolean
  redlineResult?: 'pass' | 'fail'
  pureResult?: 'pass' | 'fail'
  note: string
  photos: string[]
}

export interface ActivePatrolFormSession {
  category: PatrolCategory
  store: {
    id: string
    name: string
    region: string
    address: string
    scheduledDate: string
    scheduleId?: string
  }
  openingDay?: OpeningDayKey
  stageScope?: string
  checkIn?: PatrolCheckInRecord
}

export interface SelfCheckItemDraft {
  passed: boolean
  judged?: boolean
  selectedScore?: number
  notApplicable?: boolean
  note?: string
  photos?: string[]
}

export interface SelfCheckDraft {
  items: Record<string, SelfCheckItemDraft>
  issues: string
}

const ACTIVE_SESSION_KEY = 'bonbon:patrol-active-session:v1'

const offlineMemoryCache = new Map<string, Record<string, OfflineEntryDraft>>()
const selfCheckMemoryCache = new Map<string, SelfCheckDraft>()

function offlineDraftKey(
  storeId: string | undefined,
  storeName: string,
  patrolDate: string
): string {
  const idPart = (storeId || storeName || 'unknown').trim()
  return `bonbon:patrol-draft:offline:${idPart}:${patrolDate}`
}

function selfCheckDraftKey(storeId: string, shift: SelfCheckShift, date: string): string {
  return `bonbon:patrol-draft:selfcheck:${storeId}:${shift}:${date}`
}

function isMeaningfulOfflineEntry(entry: OfflineEntryDraft | undefined): boolean {
  if (!entry) return false
  return Boolean(
    entry.notApplicable ||
      entry.selectedScore !== undefined ||
      entry.pureResult !== undefined ||
      entry.redlineResult !== undefined ||
      entry.redlineViolated ||
      entry.note.trim().length > 0 ||
      entry.photos.length > 0
  )
}

function safeSetJson(key: string, value: unknown, fallback?: () => unknown): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    if (fallback) {
      try {
        window.localStorage.setItem(key, JSON.stringify(fallback()))
      } catch {
        // 忽略存储空间不足，保留内存缓存
      }
    }
  }
}

export function loadOfflinePatrolDraft(
  storeId: string | undefined,
  storeName: string,
  patrolDate: string
): Record<string, OfflineEntryDraft> | null {
  const key = offlineDraftKey(storeId, storeName, patrolDate)
  const cached = offlineMemoryCache.get(key)
  if (cached && Object.values(cached).some(isMeaningfulOfflineEntry)) {
    return cached
  }
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, OfflineEntryDraft>
    if (!parsed || typeof parsed !== 'object') return null
    offlineMemoryCache.set(key, parsed)
    return parsed
  } catch {
    return null
  }
}

export function saveOfflinePatrolDraft(
  storeId: string | undefined,
  storeName: string,
  patrolDate: string,
  entries: Record<string, OfflineEntryDraft>
): void {
  const key = offlineDraftKey(storeId, storeName, patrolDate)
  const meaningfulEntries: Record<string, OfflineEntryDraft> = {}
  let hasAny = false
  for (const [id, entry] of Object.entries(entries)) {
    if (isMeaningfulOfflineEntry(entry)) {
      meaningfulEntries[id] = entry
      hasAny = true
    }
  }

  if (!hasAny) {
    clearOfflinePatrolDraft(storeId, storeName, patrolDate)
    return
  }

  offlineMemoryCache.set(key, meaningfulEntries)
  safeSetJson(key, meaningfulEntries, () => {
    const slim: Record<string, OfflineEntryDraft> = {}
    for (const [id, entry] of Object.entries(meaningfulEntries)) {
      slim[id] = { ...entry, photos: [] }
    }
    return slim
  })
}

export function clearOfflinePatrolDraft(
  storeId: string | undefined,
  storeName: string,
  patrolDate: string
): void {
  const key = offlineDraftKey(storeId, storeName, patrolDate)
  offlineMemoryCache.delete(key)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }
}

export function hasOfflinePatrolDraft(
  storeId: string | undefined,
  storeName: string,
  patrolDate: string
): boolean {
  const draft = loadOfflinePatrolDraft(storeId, storeName, patrolDate)
  if (!draft) return false
  return Object.values(draft).some(isMeaningfulOfflineEntry)
}

export function loadActivePatrolFormSession(): ActivePatrolFormSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActivePatrolFormSession
    if (!parsed || !parsed.category || !parsed.store?.id || !parsed.store?.name) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function saveActivePatrolFormSession(session: ActivePatrolFormSession): void {
  safeSetJson(ACTIVE_SESSION_KEY, session, () => ({
    ...session,
    checkIn: session.checkIn
      ? { ...session.checkIn, checkInPhotoDataUrl: undefined }
      : undefined
  }))
}

export function clearActivePatrolFormSession(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ACTIVE_SESSION_KEY)
    } catch {
      // ignore
    }
  }
}

export function loadSelfCheckDraft(
  storeId: string,
  shift: SelfCheckShift,
  date: string
): SelfCheckDraft | null {
  const key = selfCheckDraftKey(storeId, shift, date)
  const cached = selfCheckMemoryCache.get(key)
  if (cached) return cached
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SelfCheckDraft
    if (!parsed || typeof parsed !== 'object' || !parsed.items) return null
    selfCheckMemoryCache.set(key, parsed)
    return parsed
  } catch {
    return null
  }
}

export function saveSelfCheckDraft(
  storeId: string,
  shift: SelfCheckShift,
  date: string,
  draft: SelfCheckDraft
): void {
  const key = selfCheckDraftKey(storeId, shift, date)
  selfCheckMemoryCache.set(key, draft)
  safeSetJson(key, draft, () => {
    const slimItems: Record<string, SelfCheckItemDraft> = {}
    for (const [id, item] of Object.entries(draft.items)) {
      slimItems[id] = { ...item, photos: [] }
    }
    return { items: slimItems, issues: draft.issues }
  })
}

export function clearSelfCheckDraft(
  storeId: string,
  shift: SelfCheckShift,
  date: string
): void {
  const key = selfCheckDraftKey(storeId, shift, date)
  selfCheckMemoryCache.delete(key)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
  }
}

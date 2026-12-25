import { useMemo, useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { normalizeProvinceName } from '@/data/china-regions'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import { getSession, listQuyuAccounts, resolveQuyuRole } from '@/utils/auth'

export type PatrolCategory = 'opening' | 'offline' | 'online'

export type PatrolCheckInType =
  | 'gps'
  | 'test_quick'
  | 'approved_bypass'
  | 'none_required'

export type OpeningDayKey = 'pre' | 'day1' | 'day2' | 'day3' | 'wrap'

export interface PatrolCategoryMeta {
  key: PatrolCategory
  /** 合规管理部 S8 阶段名 */
  stageName: string
  /** 移动端巡店板块名 */
  moduleLabel: string
  needsCheckIn: boolean
  tone: 'sky' | 'amber' | 'emerald'
}

export const PATROL_CATEGORIES: PatrolCategoryMeta[] = [
  {
    key: 'opening',
    stageName: '开店报告',
    moduleLabel: '开店巡检',
    needsCheckIn: true,
    tone: 'sky'
  },
  {
    key: 'offline',
    stageName: '线下巡检',
    moduleLabel: '线下巡检',
    needsCheckIn: true,
    tone: 'amber'
  },
  {
    key: 'online',
    stageName: '线上巡检',
    moduleLabel: '线上巡检',
    needsCheckIn: false,
    tone: 'emerald'
  }
]

export const PATROL_CATEGORY_BY_KEY: Record<PatrolCategory, PatrolCategoryMeta> = {
  opening: PATROL_CATEGORIES[0],
  offline: PATROL_CATEGORIES[1],
  online: PATROL_CATEGORIES[2]
}

export interface OpeningCheckItemSnapshot {
  id: string
  title: string
  checked: boolean
  text: string
}

export interface OpeningFormSnapshot {
  day: OpeningDayKey
  dayLabel: string
  fillDate: string
  basicItems: OpeningCheckItemSnapshot[]
  materialItems: OpeningCheckItemSnapshot[]
  noticeItems: OpeningCheckItemSnapshot[]
  planText: string
  daySummary?: string
  photos: string[]
}

export interface PatrolChecklistItem {
  id: string
  group: string
  title: string
  passed: boolean
  note?: string
}

export interface PatrolReportRecord {
  id: string
  category: PatrolCategory
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  patrolDate: string
  submittedAt: string
  checkInType: PatrolCheckInType
  checkInAt?: string
  checkInAddress?: string
  checkInPhotoDataUrl?: string
  bypassReason?: string
  bypassApprovedBy?: string
  score?: number
  summary: string
  opportunities?: string
  issues?: string
  checklist?: PatrolChecklistItem[]
  openingData?: OpeningFormSnapshot
  photos: string[]
}

export type PatrolCheckInStatus =
  | 'none'
  | 'checked_in'
  | 'pending_approval'
  | 'approved'
  | 'rejected'

export interface PatrolCheckInRecord {
  key: string
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  status: PatrolCheckInStatus
  checkInMode?: 'gps' | 'test_quick'
  checkedInAt?: string
  checkInAddress?: string
  checkInPhotoDataUrl?: string
  applyReason?: string
  appliedAt?: string
  reviewedBy?: string
  reviewedAt?: string
  reviewNote?: string
}

export const DEFAULT_OFFLINE_CHECKLIST: PatrolChecklistItem[] = [
  { id: 'off-q1', group: 'Q 品质', title: '核心产品配方、克重与出品温度达标', passed: true },
  { id: 'off-q2', group: 'Q 品质', title: '食材效期标签完整，无过期临期原料', passed: true },
  { id: 'off-s1', group: 'S 服务', title: '迎宾话术、仪容仪表与出餐动线规范', passed: true },
  { id: 'off-s2', group: 'S 服务', title: '客诉响应及时，高峰叫号衔接顺畅', passed: true },
  { id: 'off-c1', group: 'C 清洁', title: '操作台、设备内外与地面整洁无积水', passed: true },
  { id: 'off-c2', group: 'C 清洁', title: '后厨垃圾加盖清理，防虫防鼠到位', passed: true }
]

export const DEFAULT_ONLINE_CHECKLIST: PatrolChecklistItem[] = [
  { id: 'on-1', group: '明厨监控', title: '后厨操作规范，员工按要求佩戴帽罩工服', passed: true },
  { id: 'on-2', group: '明厨监控', title: '出餐台与操作区整洁有序，无杂物堆放', passed: true },
  { id: 'on-3', group: '线上评价', title: '近 7 日外卖/团购差评已全部回复并跟进', passed: true },
  { id: 'on-4', group: '平台运营', title: '门店营业状态、活动配置与餐品图正常', passed: true },
  { id: 'on-5', group: '食安预警', title: '证照公示清晰，无健康证临期未更新提醒', passed: true }
]

const REPORTS_KEY = 'bonbon:patrol-reports:v1'
const CHECKINS_KEY = 'bonbon:patrol-checkins:v1'

const reportListeners = new Set<() => void>()
const checkInListeners = new Set<() => void>()

let reportsCache: PatrolReportRecord[] | null = null
let checkInsCache: Record<string, PatrolCheckInRecord> | null = null

export function patrolNowTimestamp(withSeconds = false): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  return withSeconds ? `${base}:${pad(d.getSeconds())}` : base
}

export function patrolCheckInKey(
  category: 'opening' | 'offline',
  storeId: string,
  inspectorKey: string
): string {
  return `${category}:${storeId}:${inspectorKey.trim().toLowerCase()}`
}

function readReports(): PatrolReportRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(REPORTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PatrolReportRecord[]) : []
  } catch {
    return []
  }
}

function writeReports(next: PatrolReportRecord[]): void {
  reportsCache = next
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(REPORTS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage quota errors
    }
  }
  reportListeners.forEach((fn) => fn())
}

function getReportsSnapshot(): PatrolReportRecord[] {
  if (reportsCache === null) {
    reportsCache = readReports()
  }
  return reportsCache
}

function subscribeReports(listener: () => void): () => void {
  reportListeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === REPORTS_KEY) {
      reportsCache = readReports()
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    reportListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function usePatrolReports(): PatrolReportRecord[] {
  return useSyncExternalStore(subscribeReports, getReportsSnapshot, getReportsSnapshot)
}

export function usePatrolReportCounts(): Record<PatrolCategory, number> & { total: number } {
  const reports = usePatrolReports()
  let opening = 0
  let offline = 0
  let online = 0
  for (const r of reports) {
    if (r.category === 'opening') opening += 1
    else if (r.category === 'offline') offline += 1
    else if (r.category === 'online') online += 1
  }
  return { opening, offline, online, total: reports.length }
}

export function submitPatrolReport(
  input: Omit<PatrolReportRecord, 'id' | 'submittedAt'>
): PatrolReportRecord {
  const record: PatrolReportRecord = {
    ...input,
    id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    submittedAt: patrolNowTimestamp(true)
  }
  writeReports([record, ...getReportsSnapshot()])
  return record
}

export function deletePatrolReport(id: string): void {
  writeReports(getReportsSnapshot().filter((r) => r.id !== id))
}

/* ==================== 打卡 & 免打卡上级审批记录 ==================== */

function readCheckIns(): Record<string, PatrolCheckInRecord> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(CHECKINS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, PatrolCheckInRecord>)
      : {}
  } catch {
    return {}
  }
}

function writeCheckIns(next: Record<string, PatrolCheckInRecord>): void {
  checkInsCache = next
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CHECKINS_KEY, JSON.stringify(next))
    } catch {
      // ignore storage quota errors
    }
  }
  checkInListeners.forEach((fn) => fn())
}

function getCheckInsSnapshot(): Record<string, PatrolCheckInRecord> {
  if (checkInsCache === null) {
    checkInsCache = readCheckIns()
  }
  return checkInsCache
}

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    reportsCache = readReports()
    checkInsCache = readCheckIns()
    reportListeners.forEach((fn) => fn())
    checkInListeners.forEach((fn) => fn())
  })
}

function subscribeCheckIns(listener: () => void): () => void {
  checkInListeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHECKINS_KEY) {
      checkInsCache = readCheckIns()
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    checkInListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function usePatrolCheckIns(): Record<string, PatrolCheckInRecord> {
  return useSyncExternalStore(subscribeCheckIns, getCheckInsSnapshot, getCheckInsSnapshot)
}

export function recordQuickTestCheckIn(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey)
  const record: PatrolCheckInRecord = {
    key,
    category: input.category,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    status: 'checked_in',
    checkInMode: 'test_quick',
    checkedInAt: patrolNowTimestamp(true),
    checkInAddress: '测试快速打卡'
  }
  writeCheckIns({ ...getCheckInsSnapshot(), [key]: record })
  return record
}

export function recordGpsCheckIn(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  address: string
  photoDataUrl?: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey)
  const record: PatrolCheckInRecord = {
    key,
    category: input.category,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    status: 'checked_in',
    checkInMode: 'gps',
    checkedInAt: patrolNowTimestamp(true),
    checkInAddress: input.address,
    checkInPhotoDataUrl: input.photoDataUrl
  }
  writeCheckIns({ ...getCheckInsSnapshot(), [key]: record })
  return record
}

export function applyCheckInBypass(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  reason: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey)
  const record: PatrolCheckInRecord = {
    key,
    category: input.category,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    status: 'pending_approval',
    applyReason: input.reason.trim(),
    appliedAt: patrolNowTimestamp(true)
  }
  writeCheckIns({ ...getCheckInsSnapshot(), [key]: record })
  return record
}

export function reviewCheckInBypass(
  key: string,
  decision: 'approved' | 'rejected',
  reviewerName: string,
  note?: string
): PatrolCheckInRecord | null {
  const map = getCheckInsSnapshot()
  const existing = map[key]
  if (!existing) return null
  const updated: PatrolCheckInRecord = {
    ...existing,
    status: decision,
    reviewedBy: reviewerName,
    reviewedAt: patrolNowTimestamp(true),
    reviewNote: note?.trim() || undefined
  }
  writeCheckIns({ ...map, [key]: updated })
  return updated
}

export function isPatrolUnlocked(record: PatrolCheckInRecord | undefined): boolean {
  return record?.status === 'checked_in' || record?.status === 'approved'
}

/* ==================== 巡店汇总四级数据权限 ====================
 * - 原始管理员 / 稽核部（合规管理部） / 部门主管：看全部
 * - 区域主管（region_admin / regional_manager）：看所管区域门店及名下督导
 * - 区域督导（staff / supervisor）：仅看自己提交的数据
 */
export type PatrolScopeLevel = 'all' | 'region' | 'self'

export interface PatrolAccessScope {
  level: PatrolScopeLevel
  label: string
  canApproveBypass: boolean
  matchesReport: (r: PatrolReportRecord) => boolean
  matchesCheckIn: (c: PatrolCheckInRecord) => boolean
  matchesStoreName: (storeName: string, inspectorName?: string) => boolean
}

export function usePatrolAccessScope(): PatrolAccessScope {
  const stores = useStoresStore()
  const session = getSession()

  return useMemo(() => {
    const storeById = new Map<string, StoreRecord>()
    const storeByName = new Map<string, StoreRecord>()
    for (const s of stores) {
      storeById.set(s.id, s)
      storeByName.set(s.name, s)
    }

    if (!session) {
      return {
        level: 'self',
        label: '仅本人',
        canApproveBypass: false,
        matchesReport: () => false,
        matchesCheckIn: () => false,
        matchesStoreName: () => false
      }
    }

    const isComplianceDept =
      session.department === 'compliance' ||
      Boolean(session.departments?.includes('compliance'))
    const quyuRole = resolveQuyuRole(session)

    /* 1. 管理员 / 稽核部（合规管理部） / 部门主管：看全部 */
    if (
      session.role === 'admin' ||
      isComplianceDept ||
      session.role === 'dept_admin' ||
      quyuRole === 'gm'
    ) {
      const label =
        session.role === 'admin'
          ? '全部数据'
          : isComplianceDept
            ? '稽核部 · 全部数据'
            : '部门主管 · 全部数据'
      return {
        level: 'all',
        label,
        canApproveBypass: true,
        matchesReport: () => true,
        matchesCheckIn: () => true,
        matchesStoreName: () => true
      }
    }

    const myUsername = session.username.trim().toLowerCase()
    const myDisplayName = session.displayName.trim()

    /* 2. 区域主管：看本人负责区域及名下区域督导 */
    if (session.role === 'region_admin' || quyuRole === 'regional_manager') {
      const quyuAccounts = listQuyuAccounts()
      const myAccount = quyuAccounts.find(
        (a) => a.username.trim().toLowerCase() === myUsername
      )
      const teamUsernames = new Set<string>([myUsername])
      const teamNames = new Set<string>([myDisplayName])
      for (const acc of quyuAccounts) {
        if (acc.managerUsername?.trim().toLowerCase() === myUsername) {
          teamUsernames.add(acc.username.trim().toLowerCase())
          teamNames.add(acc.displayName.trim())
        }
      }
      const managedProvinces = new Set(
        (myAccount?.managedProvinces ?? []).map((p) => normalizeProvinceName(p)).filter(Boolean)
      )

      const storeInRegion = (storeId?: string, storeName?: string): boolean => {
        const s = (storeId ? storeById.get(storeId) : undefined) ??
          (storeName ? storeByName.get(storeName) : undefined)
        if (!s) return false
        if (s.regionalManager?.trim() === myDisplayName) return true
        if (managedProvinces.size > 0 && s.province) {
          return managedProvinces.has(normalizeProvinceName(s.province))
        }
        return false
      }

      const matchByPersonOrStore = (
        inspectorUsername?: string,
        inspectorName?: string,
        storeId?: string,
        storeName?: string
      ): boolean => {
        if (inspectorUsername && teamUsernames.has(inspectorUsername.trim().toLowerCase())) {
          return true
        }
        if (inspectorName && teamNames.has(inspectorName.trim())) {
          return true
        }
        return storeInRegion(storeId, storeName)
      }

      return {
        level: 'region',
        label: `区域主管 · ${myDisplayName}区域`,
        canApproveBypass: true,
        matchesReport: (r) =>
          matchByPersonOrStore(r.inspectorUsername, r.inspectorName, r.storeId, r.storeName),
        matchesCheckIn: (c) =>
          matchByPersonOrStore(c.inspectorUsername, c.inspectorName, c.storeId, c.storeName),
        matchesStoreName: (storeName, inspectorName) =>
          matchByPersonOrStore(undefined, inspectorName, undefined, storeName)
      }
    }

    /* 3. 区域督导 / 普通成员：仅看自己 */
    const matchSelf = (inspectorUsername?: string, inspectorName?: string): boolean => {
      if (inspectorUsername && inspectorUsername.trim().toLowerCase() === myUsername) {
        return true
      }
      if (inspectorName && inspectorName.trim() === myDisplayName) {
        return true
      }
      return false
    }

    return {
      level: 'self',
      label: `区域督导 · 仅本人`,
      canApproveBypass: false,
      matchesReport: (r) => matchSelf(r.inspectorUsername, r.inspectorName),
      matchesCheckIn: (c) => matchSelf(c.inspectorUsername, c.inspectorName),
      matchesStoreName: (_storeName, inspectorName) => matchSelf(undefined, inspectorName)
    }
  }, [session, stores])
}

export function useScopedPatrolReportCounts(): Record<PatrolCategory, number> & { total: number } {
  const reports = usePatrolReports()
  const scope = usePatrolAccessScope()
  return useMemo(() => {
    let opening = 0
    let offline = 0
    let online = 0
    for (const r of reports) {
      if (!scope.matchesReport(r)) continue
      if (r.category === 'opening') opening += 1
      else if (r.category === 'offline') offline += 1
      else if (r.category === 'online') online += 1
    }
    return { opening, offline, online, total: opening + offline + online }
  }, [reports, scope])
}

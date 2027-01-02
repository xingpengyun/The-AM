import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import {
  CHINA_GEO_AREAS,
  CHINA_REGIONS,
  normalizeProvinceName
} from '@/data/china-regions'
import {
  isSelfCheckReport,
  normalizeStoreNameForMatch,
  type PatrolCheckInRecord,
  type PatrolReportRecord,
  type PatrolVisitLog
} from '@/data/patrol-reports'
import type { StoreRecord } from '@/data/stores'
import type { InspectionRecord } from '@/types/domain'
import { listAccounts, type Session } from '@/utils/auth'

export type InspectionCycleMonths = 1 | 2

export interface QuyuInspectionPolicy {
  defaultCycleMonths: InspectionCycleMonths
  /** 督导开业驻店天数（默认 3 天） */
  openingDays: number
  /** 门店培训学习天数（默认 9 天） */
  learningDays: number
  /** 按标准省份全称存储的巡检周期（1 = 每月1次，2 = 每2月1次） */
  provinceCycles: Record<string, InspectionCycleMonths>
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:quyu-inspection-policy:v1'
const LEGACY_OPENING_DAYS_KEY = 'bonbon:quyu-opening-days:v1'

function readLegacyOpeningDays(): number {
  if (typeof window === 'undefined') return 3
  try {
    const n = Number.parseInt(window.localStorage.getItem(LEGACY_OPENING_DAYS_KEY) ?? '', 10)
    return Number.isFinite(n) && n >= 1 && n <= 30 ? n : 3
  } catch {
    return 3
  }
}

const DEFAULT_LEARNING_DAYS = 9

function createDefaultPolicy(): QuyuInspectionPolicy {
  return {
    defaultCycleMonths: 1,
    openingDays: readLegacyOpeningDays(),
    learningDays: DEFAULT_LEARNING_DAYS,
    provinceCycles: {},
    updatedAt: new Date().toISOString()
  }
}

let cachedRaw: string | null = null
let cachedPolicy: QuyuInspectionPolicy = createDefaultPolicy()
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((l) => l())
}

function readPolicy(): QuyuInspectionPolicy {
  if (typeof window === 'undefined') return cachedPolicy
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedPolicy
    cachedRaw = raw
    if (!raw) {
      cachedPolicy = createDefaultPolicy()
      return cachedPolicy
    }
    const parsed = JSON.parse(raw) as Partial<QuyuInspectionPolicy> | null
    const defaultCycleMonths: InspectionCycleMonths =
      parsed?.defaultCycleMonths === 2 ? 2 : 1
    const rawDays = typeof parsed?.openingDays === 'number' ? Math.round(parsed.openingDays) : NaN
    const openingDays =
      Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 30
        ? rawDays
        : readLegacyOpeningDays()
    const rawLearningDays =
      typeof parsed?.learningDays === 'number' ? Math.round(parsed.learningDays) : NaN
    const learningDays =
      Number.isFinite(rawLearningDays) && rawLearningDays >= 1 && rawLearningDays <= 30
        ? rawLearningDays
        : DEFAULT_LEARNING_DAYS
    const provinceCycles: Record<string, InspectionCycleMonths> = {}
    if (parsed?.provinceCycles && typeof parsed.provinceCycles === 'object') {
      for (const [k, v] of Object.entries(parsed.provinceCycles)) {
        const norm = normalizeProvinceName(k)
        if (norm && (v === 1 || v === 2)) {
          provinceCycles[norm] = v
        }
      }
    }
    cachedPolicy = {
      defaultCycleMonths,
      openingDays,
      learningDays,
      provinceCycles,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
    }
    return cachedPolicy
  } catch {
    return cachedPolicy
  }
}

function writePolicy(next: QuyuInspectionPolicy): void {
  const stamped: QuyuInspectionPolicy = {
    ...next,
    updatedAt: new Date().toISOString()
  }
  cachedPolicy = stamped
  if (typeof window !== 'undefined') {
    try {
      const raw = JSON.stringify(stamped)
      window.localStorage.setItem(STORAGE_KEY, raw)
      cachedRaw = raw
    } catch {
      /* ignore */
    }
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

export function useQuyuInspectionPolicy(): QuyuInspectionPolicy {
  return useSyncExternalStore(subscribe, readPolicy, () => cachedPolicy)
}

export function getQuyuInspectionPolicy(): QuyuInspectionPolicy {
  return readPolicy()
}

export function getProvinceInspectionCycle(
  province: string,
  policy: QuyuInspectionPolicy = readPolicy()
): InspectionCycleMonths {
  const norm = normalizeProvinceName(province)
  if (norm && policy.provinceCycles[norm]) {
    return policy.provinceCycles[norm]
  }
  return policy.defaultCycleMonths
}

export function setQuyuOpeningDays(days: number): void {
  const clamped = Math.max(1, Math.min(30, Math.round(days)))
  const current = readPolicy()
  writePolicy({
    ...current,
    openingDays: clamped
  })
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LEGACY_OPENING_DAYS_KEY, String(clamped))
    } catch {
      /* ignore */
    }
  }
}

export function setStoreLearningDays(days: number): void {
  const clamped = Math.max(1, Math.min(30, Math.round(days)))
  const current = readPolicy()
  writePolicy({
    ...current,
    learningDays: clamped
  })
}

export function setProvinceInspectionCycle(
  province: string,
  cycle: InspectionCycleMonths
): void {
  const norm = normalizeProvinceName(province)
  if (!norm) return
  const current = readPolicy()
  writePolicy({
    ...current,
    provinceCycles: {
      ...current.provinceCycles,
      [norm]: cycle
    }
  })
}

export function setGeoAreaInspectionCycle(
  areaKey: string,
  cycle: InspectionCycleMonths
): void {
  const area = CHINA_GEO_AREAS.find((a) => a.key === areaKey)
  if (!area) return
  const current = readPolicy()
  const nextCycles = { ...current.provinceCycles }
  for (const prov of area.provinces) {
    nextCycles[prov] = cycle
  }
  writePolicy({
    ...current,
    provinceCycles: nextCycles
  })
}

export function countProvincesByCycle(policy: QuyuInspectionPolicy): {
  monthly: number
  bimonthly: number
} {
  let monthly = 0
  let bimonthly = 0
  for (const reg of CHINA_REGIONS) {
    const c = getProvinceInspectionCycle(reg.province, policy)
    if (c === 2) bimonthly += 1
    else monthly += 1
  }
  return { monthly, bimonthly }
}

function parseDateTimeMs(raw?: string): number | null {
  if (!raw) return null
  const normalized = raw.trim().replace(/\//g, '-').replace(' ', 'T')
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? ms : null
}

/**
 * 判断某家已开业门店在当前巡检周期内是否已经完成巡店（以手机端提交的线下巡检报告为准，同时兼容历史巡店记录）。
 * - cycleMonths === 1：近 30 天内有线下巡检报告即视为本周期已巡店
 * - cycleMonths === 2：近 60 天内有线下巡检报告即视为本周期已巡店
 */
export function isStoreInspectedInCurrentCycle(
  store: StoreRecord,
  inspections: InspectionRecord[],
  policy: QuyuInspectionPolicy,
  patrolReports: PatrolReportRecord[] = [],
  nowMs: number = Date.now()
): {
  inspected: boolean
  cycleMonths: InspectionCycleMonths
  lastInspectedAt?: string
} {
  const cycleMonths = getProvinceInspectionCycle(store.province, policy)
  const windowMs = cycleMonths * 30 * 24 * 60 * 60 * 1000
  const storeNameNorm = normalizeStoreNameForMatch(store.name)

  let latestMs: number | null = null
  let latestText: string | undefined

  /* 1. 优先以移动端/系统提交的「线下巡检报告」为准（排除门店自检） */
  for (const rep of patrolReports) {
    if (rep.category !== 'offline' || isSelfCheckReport(rep)) continue
    const matched =
      (rep.storeId && rep.storeId === store.id) ||
      (storeNameNorm && normalizeStoreNameForMatch(rep.storeName) === storeNameNorm)
    if (!matched) continue
    const rawTime = rep.submittedAt || rep.patrolDate
    const ms = parseDateTimeMs(rawTime)
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms
      latestText = rep.patrolDate || rawTime
    }
  }

  /* 2. 兼容历史旧版巡店记录 */
  for (const rec of inspections) {
    const matched =
      (rec.storeId && rec.storeId === store.id) ||
      (rec.storeName && normalizeStoreNameForMatch(rec.storeName) === storeNameNorm)
    if (!matched) continue
    const ms = parseDateTimeMs(rec.inspectedAt)
    if (ms !== null && (latestMs === null || ms > latestMs)) {
      latestMs = ms
      latestText = rec.inspectedAt
    }
  }

  const inspected = latestMs !== null && nowMs - latestMs <= windowMs
  return {
    inspected,
    cycleMonths,
    lastInspectedAt: latestText
  }
}

/**
 * 判断甘特图上的某条例行巡检排期是否仍属于当前未过期排期（过期上一周期或已完成的排期不阻挡下一周期重新进入「待巡检」）。
 */
export function isActiveCycleInspectionSchedule(
  item: { taskKind?: string; storeId?: string; completed?: boolean; startDate?: string; endDate?: string },
  cycleMonths: InspectionCycleMonths,
  nowMs: number = Date.now()
): boolean {
  if (item.taskKind !== 'inspection' || !item.storeId) return false
  if (item.completed) return false
  const refDate = item.endDate || item.startDate
  const ms = parseDateTimeMs(refDate)
  if (ms === null) return true
  const windowMs = cycleMonths * 30 * 24 * 60 * 60 * 1000
  return nowMs - ms <= windowMs
}

/**
 * 判断门店是否属于当前登录人的「本区域」：
 * 1. 当前账号配置了负责省份（managedProvinces）→ 按省份匹配
 * 2. 当前账号是区域经理 → 按门店 regionalManager === displayName 匹配
 * 3. 当前账号是区域督导 → 若有直属区域经理，按其区域经理负责省份或门店 regionalManager 匹配
 * 4. 总管理员 / 部门主管（无个人省份限制）→ 全部门店均在管辖范围
 */
export function isStoreInMyRegion(
  store: StoreRecord,
  session: Session | null
): boolean {
  if (!session) return false
  if (session.role === 'admin' || session.role === 'dept_admin') return true

  const accounts = listAccounts()
  const me = accounts.find(
    (a) => a.username.toLowerCase() === session.username.toLowerCase()
  )
  const storeProv = normalizeProvinceName(store.province)
  const storeMgr = (store.regionalManager ?? '').trim()

  if (me?.managedProvinces && me.managedProvinces.length > 0 && storeProv) {
    if (me.managedProvinces.some((p) => normalizeProvinceName(p) === storeProv)) {
      return true
    }
  }

  if (session.role === 'region_admin') {
    if (storeMgr && storeMgr === session.displayName.trim()) return true
    return false
  }

  /* 区域督导：优先按自己负责省份；若未配置或未命中，再按直属区域经理归属匹配 */
  if (me?.managerUsername) {
    const mgr = accounts.find(
      (a) => a.username.toLowerCase() === me.managerUsername?.toLowerCase()
    )
    if (mgr) {
      if (storeMgr && storeMgr === mgr.displayName.trim()) return true
      if (
        mgr.managedProvinces &&
        mgr.managedProvinces.length > 0 &&
        storeProv &&
        mgr.managedProvinces.some((p) => normalizeProvinceName(p) === storeProv)
      ) {
        return true
      }
    }
  }

  return false
}

/**
 * 根据时间轴排期项匹配对应的打卡记录（用于自动变灰与点击展示签到/签离时间）。
 * 同时兼容：
 * 1. 新版移动端现场巡店打卡记录（patrolCheckIns：checked_in / bypass_approved）
 * 2. 新版巡店提交报告（patrolReports）
 * 3. 旧版巡店记录（inspections）
 */
export interface MatchedScheduleVisit {
  id: string
  inspectorName: string
  checkInAt: string
  checkOutAt?: string
}

function extractIsoDay(raw?: string): string {
  if (!raw) return ''
  const m = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (!m) return ''
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

function isWithinScheduleRange(
  rawTime: string | undefined,
  startDate?: string,
  endDate?: string
): boolean {
  const startDay = extractIsoDay(startDate)
  if (!startDay) return true
  const recDay = extractIsoDay(rawTime)
  if (!recDay) return false
  const endDay = extractIsoDay(endDate) || startDay
  return recDay >= startDay && recDay <= endDay
}

/** 匹配该门店排期的全部到店签到/签离明细（支持开业多天多次、同日多访），仅匹配排期时间范围内的记录，按签到时间倒序 */
export function findMatchedVisitsForSchedule(
  item: { storeId?: string; storeName: string; startDate: string; endDate?: string },
  inspections: InspectionRecord[],
  patrolCheckIns?: Record<string, PatrolCheckInRecord>,
  patrolReports?: PatrolReportRecord[],
  patrolVisits?: PatrolVisitLog[]
): MatchedScheduleVisit[] {
  const normStoreName = item.storeName.trim()
  const isSameStore = (storeId?: string, storeName?: string): boolean =>
    Boolean(
      (item.storeId && storeId && storeId === item.storeId) ||
        (storeName && normStoreName && storeName.trim() === normStoreName)
    )

  const list: MatchedScheduleVisit[] = []

  if (patrolVisits && patrolVisits.length > 0) {
    for (const v of patrolVisits) {
      if (!isSameStore(v.storeId, v.storeName)) continue
      if (!isWithinScheduleRange(v.checkInAt, item.startDate, item.endDate)) continue
      list.push({
        id: v.id,
        inspectorName: v.inspectorName || '区域督导',
        checkInAt: v.checkInAt,
        checkOutAt: v.checkOutAt
      })
    }
  }

  if (list.length > 0) {
    return list.sort((a, b) => (parseDateTimeMs(b.checkInAt) ?? 0) - (parseDateTimeMs(a.checkInAt) ?? 0))
  }

  // 兼容旧数据：若尚无 PatrolVisitLog，回退到单条匹配逻辑
  const legacy = findMatchedCheckInForSchedule(item, inspections, patrolCheckIns, patrolReports)
  if (legacy) {
    return [
      {
        id: `legacy-${item.storeName}-${legacy.checkInAt}`,
        inspectorName: legacy.record.inspectorName,
        checkInAt: legacy.checkInAt,
        checkOutAt: legacy.checkOutAt === '巡检中' ? undefined : legacy.checkOutAt
      }
    ]
  }
  return []
}

export function findMatchedCheckInForSchedule(
  item: { storeId?: string; storeName: string; startDate: string; endDate?: string },
  inspections: InspectionRecord[],
  patrolCheckIns?: Record<string, PatrolCheckInRecord>,
  patrolReports?: PatrolReportRecord[],
  patrolVisits?: PatrolVisitLog[]
): {
  record: { inspectorName: string }
  checkInAt: string
  checkOutAt: string
} | null {
  const normStoreName = item.storeName.trim()
  const isSameStore = (storeId?: string, storeName?: string): boolean =>
    Boolean(
      (item.storeId && storeId && storeId === item.storeId) ||
        (storeName && normStoreName && storeName.trim() === normStoreName)
    )

  /* 0. 优先使用新版多次到店签到/签离记录（限定在排期 startDate ~ endDate 范围内） */
  if (patrolVisits && patrolVisits.length > 0) {
    const matched = patrolVisits.filter(
      (v) =>
        isSameStore(v.storeId, v.storeName) &&
        isWithinScheduleRange(v.checkInAt, item.startDate, item.endDate)
    )
    if (matched.length > 0) {
      matched.sort((a, b) => (parseDateTimeMs(b.checkInAt) ?? 0) - (parseDateTimeMs(a.checkInAt) ?? 0))
      const latest = matched[0]
      return {
        record: { inspectorName: latest.inspectorName || '区域督导' },
        checkInAt: latest.checkInAt,
        checkOutAt: latest.checkOutAt || '在店中'
      }
    }
  }

  /* 1. 优先匹配新版现场巡店打卡记录（含已打卡 & 免定位审批通过，限定排期时间范围） */
  let bestPatrol: {
    inspectorName: string
    checkInAt: string
    checkOutAt: string
    ms: number
  } | null = null

  if (patrolCheckIns) {
    for (const rec of Object.values(patrolCheckIns)) {
      if (rec.status !== 'checked_in' && rec.status !== 'approved') continue
      if (!isSameStore(rec.storeId, rec.storeName)) continue
      const checkInAt = rec.checkedInAt || rec.reviewedAt || rec.appliedAt || ''
      if (!isWithinScheduleRange(checkInAt, item.startDate, item.endDate)) continue
      const ms = parseDateTimeMs(checkInAt) ?? 0
      if (!bestPatrol || ms >= bestPatrol.ms) {
        const matchedRep = patrolReports?.find(
          (r) =>
            isSameStore(r.storeId, r.storeName) &&
            isWithinScheduleRange(
              r.checkInAt || r.submittedAt || r.patrolDate,
              item.startDate,
              item.endDate
            ) &&
            (!rec.inspectorName || r.inspectorName === rec.inspectorName)
        )
        bestPatrol = {
          inspectorName: rec.inspectorName || '区域督导',
          checkInAt: checkInAt || '已打卡',
          checkOutAt: matchedRep?.submittedAt || '巡检中',
          ms
        }
      }
    }
  }

  /* 2. 其次匹配新版已提交巡检报告（限定排期时间范围） */
  if (!bestPatrol && patrolReports) {
    for (const rep of patrolReports) {
      if (!isSameStore(rep.storeId, rep.storeName)) continue
      const rawTime = rep.checkInAt || rep.submittedAt || rep.patrolDate || ''
      if (!isWithinScheduleRange(rawTime, item.startDate, item.endDate)) continue
      const ms = parseDateTimeMs(rawTime) ?? 0
      if (!bestPatrol || ms >= bestPatrol.ms) {
        bestPatrol = {
          inspectorName: rep.inspectorName || '区域督导',
          checkInAt: rep.checkInAt || rep.submittedAt || rep.patrolDate,
          checkOutAt: rep.submittedAt || rep.patrolDate,
          ms
        }
      }
    }
  }

  if (bestPatrol) {
    return {
      record: { inspectorName: bestPatrol.inspectorName },
      checkInAt: bestPatrol.checkInAt,
      checkOutAt: bestPatrol.checkOutAt
    }
  }

  /* 3. 兼容旧版 inspections 记录（限定排期时间范围） */
  let best: { rec: InspectionRecord; ms: number } | null = null

  for (const rec of inspections) {
    if (!isSameStore(rec.storeId, rec.storeName)) continue

    const rawTime = rec.checkOutAt || rec.inspectedAt || rec.checkInAt || ''
    if (!isWithinScheduleRange(rawTime, item.startDate, item.endDate)) continue

    const ms = parseDateTimeMs(rawTime) ?? 0
    if (!best || ms > best.ms) {
      best = { rec, ms }
    }
  }

  if (!best) return null
  const r = best.rec
  return {
    record: r,
    checkInAt: r.checkInAt || r.inspectedAt,
    checkOutAt: r.checkOutAt || r.inspectedAt
  }
}

import { useMemo, useSyncExternalStore } from 'react'
import {
  CLOUD_STATE_HYDRATED_EVENT,
  flushCloudSyncNow,
  PATROL_REPORTS_REMOTE_CHANGED_EVENT
} from '@/api/cloud-sync'
import {
  deletePatrolReportRemote,
  fetchPatrolReportsPage,
  patchPatrolReportRemote,
  upsertPatrolReportRemote
} from '@/api/patrol-api'
import { normalizeProvinceName } from '@/data/china-regions'
import { markPatrolMailsProcessed } from '@/data/notifications'
import { recordOperationLog } from '@/data/operation-logs'
import {
  completeOnlinePatrolTaskForStore,
  deleteOnlinePatrolTasksBySourceReportId,
  scheduleOnlinePatrolAfterOfflineClose
} from '@/data/online-patrol-tasks'
import {
  completeEscalatedSpecialForStore,
  createRectifyTaskForReport,
  deleteRectifyTasksByReportId,
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import { getSession, listQuyuAccounts, resolveQuyuRole } from '@/utils/auth'

/** 门店名归一化：忽略首尾空白、内部多余空格、全半角括号与品牌前缀，避免严格相等漏显 */
export function normalizeStoreNameForMatch(name?: string | null): string {
  return (name ?? '')
    .trim()
    .replace(/^云阿蛮[·.\-\s]*/, '')
    .replace(/[（(]/g, '(')
    .replace(/[）)]/g, ')')
    .replace(/\s+/g, '')
    .toLowerCase()
}

function shortProvinceNameForMatch(prov: string): string {
  return prov.replace(
    /(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市)$/,
    ''
  )
}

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
  scheduleId?: string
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
  /** 是否要求现场拍照 */
  requirePhoto?: boolean
  /** 要求拍照张数 */
  photoCount?: number
  /** 整改时效（小时） */
  rectifyHours?: number
  /** 整改拍照指引（企业红线专用） */
  rectifyPhotoGuide?: string
  /** 可选打分按钮（含负分） */
  scoreOptions?: number[]
  /** 打分展示方式：纯分值按钮 或 对错按钮（可带分值） */
  scoreMode?: 'score' | 'pass_fail'
  /** 门店实际选择的分值 */
  selectedScore?: number
  /** 是否允许门店选择「不适用」 */
  allowNotApplicable?: boolean
  /** 门店是否选择了「不适用」 */
  notApplicable?: boolean
  /** 所属一级分类 key（可选） */
  majorCategory?: string
  /** 所属二级子分类 key（可选） */
  subCategory?: string
  /** 该项目拍摄的带水印现场照片 */
  photos?: string[]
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
  /** 是否为阿蛮学院门店管理层提交的「门店自检」报告 */
  isSelfCheck?: boolean
  /** 门店自检班次：开档 / 收档 */
  selfCheckShift?: 'open' | 'close'
  /** 门店店长/老板手写签字确认（SVG DataURL） */
  storeSignatureDataUrl?: string
  /** 签字人角色：店长 / 老板 */
  storeSignerRole?: '店长' | '老板'
  /** 签字确认时间 */
  storeSignedAt?: string
  /** 督导当日确认时间（督导点确认后才算该班次自检闭环结束） */
  supervisorConfirmedAt?: string
  /** 确认该条自检的督导姓名 */
  supervisorConfirmedBy?: string
  /** 加盟商/老板对督导的五星服务评分（1–5 星） */
  supervisorRating?: number
  /** 老板评价备注（选填） */
  supervisorRatingComment?: string
  /** 老板评分时间 */
  supervisorRatedAt?: string
  /** 评分人姓名 */
  supervisorRatedBy?: string
  photos: string[]
}

export function isSelfCheckReport(rep: PatrolReportRecord): boolean {
  return Boolean(
    rep.isSelfCheck ||
      rep.region === '门店自检' ||
      rep.inspectorName.includes('自检')
  )
}

export function localTodayIso(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function extractIsoDatePart(raw?: string): string {
  if (!raw) return ''
  const trimmed = raw.trim()
  if (trimmed.includes('T') && (trimmed.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(trimmed))) {
    const parsed = new Date(trimmed)
    if (!Number.isNaN(parsed.getTime())) {
      const pad = (n: number) => String(n).padStart(2, '0')
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
    }
  }
  const m = trimmed.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (!m) return ''
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

/** 已确认的门店自检在次日起自动归入「全部数据」，未确认项始终保留在「当前」 */
export function isSelfCheckArchivedNextDay(
  rep: PatrolReportRecord,
  todayIso = localTodayIso()
): boolean {
  if (!rep.supervisorConfirmedAt) return false
  const confirmedDate = extractIsoDatePart(rep.supervisorConfirmedAt)
  return Boolean(confirmedDate && confirmedDate < todayIso)
}

export const OPENING_STAGE_ORDER: readonly OpeningDayKey[] = [
  'pre',
  'day1',
  'day2',
  'day3',
  'wrap'
] as const

export function getOpeningGroupKey(rep: PatrolReportRecord): string {
  const scheduleId = rep.openingData?.scheduleId?.trim()
  const storeKey = rep.storeId?.trim() || rep.storeName.trim()
  return scheduleId ? `${storeKey}::${scheduleId}` : storeKey
}

/** 统计巡检次数：开店巡检同一门店/排班的多阶段合并记为 1 次，线下/线上各记 1 次 */
export function countGroupedPatrolReports(reports: PatrolReportRecord[]): number {
  const openingKeys = new Set<string>()
  let otherCount = 0
  for (const r of reports) {
    if (r.category === 'opening') {
      openingKeys.add(getOpeningGroupKey(r))
    } else {
      otherCount += 1
    }
  }
  return openingKeys.size + otherCount
}

export interface OpeningGroupStatus {
  key: string
  stages: Partial<Record<OpeningDayKey, PatrolReportRecord>>
  submittedCount: number
  allStagesSubmitted: boolean
  hasStoreSignature: boolean
  isClosed: boolean
  closedAt?: string
}

export function buildOpeningGroupStatusMap(
  reports: PatrolReportRecord[]
): Map<string, OpeningGroupStatus> {
  const stagesByKey = new Map<string, Partial<Record<OpeningDayKey, PatrolReportRecord>>>()
  for (const r of reports) {
    if (r.category !== 'opening' || isSelfCheckReport(r)) continue
    const key = getOpeningGroupKey(r)
    const dayKey: OpeningDayKey = r.openingData?.day ?? 'pre'
    let stages = stagesByKey.get(key)
    if (!stages) {
      stages = {}
      stagesByKey.set(key, stages)
    }
    const prev = stages[dayKey]
    if (!prev || r.submittedAt > prev.submittedAt) {
      stages[dayKey] = r
    }
  }
  const result = new Map<string, OpeningGroupStatus>()
  for (const [key, stages] of stagesByKey.entries()) {
    const submittedCount = OPENING_STAGE_ORDER.filter((d) => Boolean(stages[d])).length
    const allStagesSubmitted = submittedCount === OPENING_STAGE_ORDER.length
    const hasStoreSignature = Boolean(stages.wrap?.storeSignatureDataUrl)
    const isClosed = allStagesSubmitted && hasStoreSignature
    const closedAt = isClosed
      ? stages.wrap?.storeSignedAt || stages.wrap?.submittedAt || stages.wrap?.patrolDate
      : undefined
    result.set(key, {
      key,
      stages,
      submittedCount,
      allStagesSubmitted,
      hasStoreSignature,
      isClosed,
      closedAt
    })
  }
  return result
}

/** 已完结的巡检报告（无问题或整改已通过/已核销；开店报告需 5 阶段齐备且门店签字）在次日起自动归入「全部数据」 */
export function isPatrolReportArchivedNextDay(
  rep: PatrolReportRecord,
  rectifyTask?: PatrolRectifyTask,
  todayIso = localTodayIso(),
  openingGroupMap?: Map<string, OpeningGroupStatus>
): boolean {
  if (rep.category === 'opening') {
    if (!openingGroupMap) return false
    const group = openingGroupMap.get(getOpeningGroupKey(rep))
    if (!group || !group.isClosed) return false
    const doneDate = extractIsoDatePart(group.closedAt || rep.submittedAt || rep.patrolDate)
    return Boolean(doneDate && doneDate < todayIso)
  }
  if (rectifyTask) {
    const eff = getEffectiveRectifyStatus(rectifyTask)
    if (eff !== 'approved' && eff !== 'audit_dismissed') return false
    const doneDate = extractIsoDatePart(
      rectifyTask.reviewedAt ||
        rectifyTask.auditAt ||
        rectifyTask.updatedAt ||
        rep.submittedAt ||
        rep.patrolDate
    )
    return Boolean(doneDate && doneDate < todayIso)
  }
  const failedCount = (rep.checklist ?? []).filter(
    (c) => !c.passed && !c.notApplicable
  ).length
  const passingScore = getPatrolPassingScore()
  if (
    failedCount > 0 ||
    Boolean(rep.issues?.trim()) ||
    (typeof rep.score === 'number' && rep.score < passingScore)
  ) {
    return false
  }
  const submitDate = extractIsoDatePart(rep.submittedAt || rep.patrolDate)
  return Boolean(submitDate && submitDate < todayIso)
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

/** 单次到店签到 / 签离记录（每到店一次生成一条，支持一天多店及开业多天多次签到签离） */
export interface PatrolVisitLog {
  id: string
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  mode: 'gps' | 'test_quick' | 'approved_bypass'
  checkInAt: string
  checkInAddress?: string
  checkInPhotoDataUrl?: string
  checkOutAt?: string
  checkOutAddress?: string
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
const VISITS_KEY = 'bonbon:patrol-visits:v1'
const REPORTS_PAGE_SIZE = 1000
const SELF_CHECK_PAGE_SIZE = 300

export interface PatrolReportsMeta {
  total: number
  page: number
  pageSize: number
  totalPages: number
  hydrated: boolean
  loadingMore: boolean
}

const reportListeners = new Set<() => void>()
const checkInListeners = new Set<() => void>()
const visitListeners = new Set<() => void>()

let reportsCache: PatrolReportRecord[] | null = null
let reportsMeta: PatrolReportsMeta = {
  total: 0,
  page: 1,
  pageSize: REPORTS_PAGE_SIZE,
  totalPages: 1,
  hydrated: false,
  loadingMore: false
}
let reportsFetchPromise: Promise<void> | null = null
let reportsBootstrapped = false
let checkInsCache: Record<string, PatrolCheckInRecord> | null = null
let visitsCache: PatrolVisitLog[] | null = null

export function patrolNowTimestamp(withSeconds = false): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  return withSeconds ? `${base}:${pad(d.getSeconds())}` : base
}

export function patrolCheckInKey(
  category: 'opening' | 'offline',
  storeId: string,
  inspectorKey: string,
  stageScope?: string
): string {
  const base = `${category}:${storeId}:${inspectorKey.trim().toLowerCase()}`
  const scope = stageScope?.trim()
  return scope ? `${base}:${scope}` : base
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
  reportListeners.forEach((fn) => fn())
}

function getReportsSnapshot(): PatrolReportRecord[] {
  if (reportsCache === null) {
    reportsCache = readReports()
  }
  return reportsCache
}

function emitReports(): void {
  reportListeners.forEach((fn) => fn())
}

function mergeReportsById(
  primary: PatrolReportRecord[],
  extra: PatrolReportRecord[]
): PatrolReportRecord[] {
  const seen = new Set(primary.map((r) => r.id))
  const out = [...primary]
  for (const r of extra) {
    if (!seen.has(r.id)) {
      seen.add(r.id)
      out.push(r)
    }
  }
  return out
}

export function refreshPatrolReportsFromServer(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (reportsFetchPromise) return reportsFetchPromise
  /* 运营巡检报告与门店每日自检分开拉取，避免海量日常自检挤掉 400+ 店近 60 天巡检数据 */
  const req = Promise.all([
    fetchPatrolReportsPage({ page: 1, pageSize: REPORTS_PAGE_SIZE, isSelfCheck: false }),
    fetchPatrolReportsPage({ page: 1, pageSize: SELF_CHECK_PAGE_SIZE, isSelfCheck: true })
  ])
    .then(([opsRes, selfRes]) => {
      if (!opsRes && !selfRes) return
      const fresh = mergeReportsById(opsRes?.items ?? [], selfRes?.items ?? [])
      const loadedPages = Math.max(1, reportsMeta.page)
      if (loadedPages > 1 && reportsCache && reportsCache.length > fresh.length) {
        reportsCache = mergeReportsById(fresh, reportsCache)
      } else {
        reportsCache = fresh
      }
      reportsMeta = {
        total: (opsRes?.total ?? 0) + (selfRes?.total ?? 0),
        page: 1,
        pageSize: opsRes?.pageSize ?? REPORTS_PAGE_SIZE,
        totalPages: opsRes?.totalPages ?? 1,
        hydrated: true,
        loadingMore: false
      }
      try {
        window.localStorage.removeItem(REPORTS_KEY)
      } catch {
        // ignore storage errors
      }
      emitReports()
    })
    .finally(() => {
      reportsFetchPromise = null
    })
  reportsFetchPromise = req
  return req
}

export async function loadMorePatrolReports(): Promise<void> {
  if (typeof window === 'undefined') return
  if (reportsMeta.loadingMore) return
  if (reportsMeta.page >= reportsMeta.totalPages) return
  const nextPage = reportsMeta.page + 1
  reportsMeta = { ...reportsMeta, loadingMore: true }
  emitReports()
  try {
    const res = await fetchPatrolReportsPage({
      page: nextPage,
      pageSize: REPORTS_PAGE_SIZE,
      isSelfCheck: false
    })
    if (!res) return
    reportsCache = mergeReportsById(getReportsSnapshot(), res.items)
    reportsMeta = {
      total: Math.max(reportsMeta.total, res.total),
      page: res.page,
      pageSize: res.pageSize,
      totalPages: res.totalPages,
      hydrated: true,
      loadingMore: false
    }
    emitReports()
  } finally {
    if (reportsMeta.loadingMore) {
      reportsMeta = { ...reportsMeta, loadingMore: false }
      emitReports()
    }
  }
}

export function usePatrolReportsMeta(): PatrolReportsMeta {
  return useSyncExternalStore(
    subscribeReports,
    () => reportsMeta,
    () => reportsMeta
  )
}

function subscribeReports(listener: () => void): () => void {
  reportListeners.add(listener)
  if (!reportsBootstrapped && typeof window !== 'undefined') {
    reportsBootstrapped = true
    void refreshPatrolReportsFromServer()
  }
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
    if (isSelfCheckReport(r)) continue
    if (r.category === 'opening') opening += 1
    else if (r.category === 'offline') offline += 1
    else if (r.category === 'online') online += 1
  }
  return { opening, offline, online, total: opening + offline + online }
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
  reportsMeta = { ...reportsMeta, total: reportsMeta.total + 1 }
  void upsertPatrolReportRemote(record).then((saved) => {
    if (!saved) return
    writeReports(getReportsSnapshot().map((r) => (r.id === saved.id ? saved : r)))
  })
  /* 督导提交巡检报告后，有问题自动按配置的整改时效下发门店整改任务 */
  const createdRectify = createRectifyTaskForReport(record)
  const selfCheck = isSelfCheckReport(record)
  if (!selfCheck && record.category === 'offline') {
    /* 若该门店存在已转专项的超期整改单，本次线下复检提交后自动闭环并清理甘特图排班 */
    completeEscalatedSpecialForStore({
      storeId: record.storeId,
      storeName: record.storeName,
      newReportId: record.id,
      inspectorName: record.inspectorName
    })
  }
  if (!selfCheck && record.category === 'offline' && !createdRectify) {
    /* 无异常的线下巡检当场闭环，自动在 7 天后生成线上巡检 */
    scheduleOnlinePatrolAfterOfflineClose({
      sourceReportId: record.id,
      storeId: record.storeId,
      storeName: record.storeName,
      region: record.region,
      inspectorName: record.inspectorName,
      inspectorUsername: record.inspectorUsername,
      closedAt: new Date().toISOString()
    })
  } else if (!selfCheck && record.category === 'online') {
    completeOnlinePatrolTaskForStore({
      storeId: record.storeId,
      storeName: record.storeName,
      completedReportId: record.id,
      completedBy: record.inspectorName
    })
  }
  const isWeekly =
    selfCheck &&
    (record.selfCheckShift === 'close' ||
      record.summary.includes('周清') ||
      record.region.includes('周清'))
  const failCount = (record.checklist ?? []).filter(
    (item) => !item.passed && !item.notApplicable
  ).length
  recordOperationLog({
    module: selfCheck ? 'selfcheck' : 'patrol',
    action: isWeekly ? '提交门店周清' : selfCheck ? '提交门店自检' : '提交巡检报告',
    target: record.storeName,
    detail: selfCheck
      ? `${record.patrolDate}${failCount > 0 ? ` · ${failCount}项异常` : ' · 合格'}`
      : `${record.patrolDate}${typeof record.score === 'number' ? ` · ${record.score}分` : ''}${failCount > 0 ? ` · ${failCount}项不合规` : ''}`,
    level: 'info'
  })
  void flushCloudSyncNow()
  return record
}

export function deletePatrolReport(id: string): void {
  const list = getReportsSnapshot()
  const target = list.find((r) => r.id === id)
  writeReports(list.filter((r) => r.id !== id))
  if (target && reportsMeta.total > 0) {
    reportsMeta = { ...reportsMeta, total: Math.max(0, reportsMeta.total - 1) }
  }
  void deletePatrolReportRemote(id)
  deleteRectifyTasksByReportId(id, { skipRemote: true })
  deleteOnlinePatrolTasksBySourceReportId(id)
  if (target) {
    const selfCheck = isSelfCheckReport(target)
    recordOperationLog({
      module: selfCheck ? 'selfcheck' : 'patrol',
      action: selfCheck ? '删除自检记录' : '删除巡检报告',
      target: target.storeName,
      detail: `${target.patrolDate} · 原提交人 ${target.inspectorName}`,
      level: 'danger'
    })
  }
  void flushCloudSyncNow()
}

export function confirmSelfCheckReport(
  id: string,
  supervisorName: string
): PatrolReportRecord | null {
  const list = getReportsSnapshot()
  let updatedRecord: PatrolReportRecord | null = null
  const next = list.map((r) => {
    if (r.id !== id) return r
    updatedRecord = {
      ...r,
      supervisorConfirmedAt: patrolNowTimestamp(true),
      supervisorConfirmedBy: supervisorName.trim() || '区域督导'
    }
    return updatedRecord
  })
  if (updatedRecord) {
    const confirmed: PatrolReportRecord = updatedRecord
    writeReports(next)
    void patchPatrolReportRemote(confirmed.id, {
      supervisorConfirmedAt: confirmed.supervisorConfirmedAt,
      supervisorConfirmedBy: confirmed.supervisorConfirmedBy
    }).then((saved) => {
      if (!saved) return
      writeReports(getReportsSnapshot().map((r) => (r.id === saved.id ? saved : r)))
    })
    markPatrolMailsProcessed([`selfcheck-alert-${confirmed.id}`])
    const isWeeklyConfirmed =
      confirmed.summary.includes('周清') || confirmed.region.includes('周清')
    recordOperationLog({
      module: 'selfcheck',
      action: '确认自检记录',
      target: confirmed.storeName,
      detail: `${isWeeklyConfirmed ? '周清' : '自检表'} · ${confirmed.patrolDate}`,
      level: 'info'
    })
    void flushCloudSyncNow()
  }
  return updatedRecord
}

export interface PendingBossRatingItem {
  reportId: string
  kind: 'opening' | 'offline'
  storeId: string
  storeName: string
  inspectorName: string
  patrolDate: string
  signedAt: string
  signerRole?: '店长' | '老板'
}

/**
 * 筛选需要老板/加盟商评分的督导巡检记录：
 * 1) 开业巡检：5 份开业报告全部提交且结案报告已签字、尚未评分
 * 2) 线下巡检：报告已签字、尚未评分
 */
export function getPendingBossRatings(
  reports: PatrolReportRecord[],
  storeName?: string | null
): PendingBossRatingItem[] {
  const targetNorm = storeName ? normalizeStoreNameForMatch(storeName) : ''
  const matchesStore = (name: string) =>
    !targetNorm || normalizeStoreNameForMatch(name) === targetNorm

  const items: PendingBossRatingItem[] = []

  /* 1. 开业 5 份报告全部提交 + 签字 */
  const openingMap = buildOpeningGroupStatusMap(reports)
  for (const group of openingMap.values()) {
    const wrap = group.stages.wrap
    if (!group.isClosed || !wrap) continue
    if (!matchesStore(wrap.storeName)) continue
    if (typeof wrap.supervisorRating === 'number' && wrap.supervisorRating > 0) continue
    items.push({
      reportId: wrap.id,
      kind: 'opening',
      storeId: wrap.storeId,
      storeName: wrap.storeName,
      inspectorName: wrap.inspectorName,
      patrolDate: wrap.patrolDate,
      signedAt: wrap.storeSignedAt || wrap.submittedAt,
      signerRole: wrap.storeSignerRole
    })
  }

  /* 2. 线下巡检已签字 */
  for (const rep of reports) {
    if (rep.category !== 'offline' || isSelfCheckReport(rep)) continue
    if (!rep.storeSignatureDataUrl) continue
    if (!matchesStore(rep.storeName)) continue
    if (typeof rep.supervisorRating === 'number' && rep.supervisorRating > 0) continue
    items.push({
      reportId: rep.id,
      kind: 'offline',
      storeId: rep.storeId,
      storeName: rep.storeName,
      inspectorName: rep.inspectorName,
      patrolDate: rep.patrolDate,
      signedAt: rep.storeSignedAt || rep.submittedAt,
      signerRole: rep.storeSignerRole
    })
  }

  items.sort((a, b) => b.signedAt.localeCompare(a.signedAt))
  return items
}

export function submitSupervisorRating(input: {
  reportId: string
  rating: number
  comment?: string
  ratedBy?: string
}): PatrolReportRecord | null {
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)))
  const safeComment = input.comment?.trim() || undefined
  const safeRatedBy = input.ratedBy?.trim() || '门店老板'
  const ratedAt = patrolNowTimestamp(true)

  const list = getReportsSnapshot()
  let updatedRecord: PatrolReportRecord | null = null
  const next = list.map((r) => {
    if (r.id !== input.reportId) return r
    updatedRecord = {
      ...r,
      supervisorRating: safeRating,
      supervisorRatingComment: safeComment,
      supervisorRatedAt: ratedAt,
      supervisorRatedBy: safeRatedBy
    }
    return updatedRecord
  })

  if (updatedRecord) {
    const savedLocal: PatrolReportRecord = updatedRecord
    writeReports(next)
    void patchPatrolReportRemote(savedLocal.id, {
      supervisorRating: savedLocal.supervisorRating,
      supervisorRatingComment: savedLocal.supervisorRatingComment,
      supervisorRatedAt: savedLocal.supervisorRatedAt,
      supervisorRatedBy: savedLocal.supervisorRatedBy
    }).then((saved) => {
      if (!saved) return
      writeReports(getReportsSnapshot().map((r) => (r.id === saved.id ? saved : r)))
    })
    recordOperationLog({
      module: 'patrol',
      action: '老板评定督导星级',
      target: savedLocal.storeName,
      detail: `${savedLocal.category === 'opening' ? '开业指导(5份)' : '线下巡检'} · 督导 ${savedLocal.inspectorName} · ${safeRating} 星${safeComment ? `（${safeComment}）` : ''}`,
      level: 'info'
    })
    void flushCloudSyncNow()
  }

  return updatedRecord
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
    checkInsCache = readCheckIns()
    checkInListeners.forEach((fn) => fn())
    void refreshPatrolReportsFromServer()
  })
  window.addEventListener(PATROL_REPORTS_REMOTE_CHANGED_EVENT, () => {
    void refreshPatrolReportsFromServer()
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

function readVisits(): PatrolVisitLog[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(VISITS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PatrolVisitLog[]) : []
  } catch {
    return []
  }
}

function writeVisits(next: PatrolVisitLog[]): void {
  visitsCache = next
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VISITS_KEY, JSON.stringify(next))
    } catch {
      // ignore quota
    }
  }
  visitListeners.forEach((fn) => fn())
}

function getVisitsSnapshot(): PatrolVisitLog[] {
  if (visitsCache === null) {
    visitsCache = readVisits()
  }
  return visitsCache
}

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    visitsCache = readVisits()
    visitListeners.forEach((fn) => fn())
  })
}

function subscribeVisits(listener: () => void): () => void {
  visitListeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === VISITS_KEY) {
      visitsCache = readVisits()
      listener()
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    visitListeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function getPatrolVisits(): PatrolVisitLog[] {
  return getVisitsSnapshot()
}

export function usePatrolVisits(): PatrolVisitLog[] {
  return useSyncExternalStore(subscribeVisits, getVisitsSnapshot, getVisitsSnapshot)
}

function appendVisitCheckIn(visit: Omit<PatrolVisitLog, 'id'>): PatrolVisitLog {
  const entry: PatrolVisitLog = {
    ...visit,
    id: `visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  }
  writeVisits([entry, ...getVisitsSnapshot()])
  return entry
}

export function recordQuickTestCheckIn(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  stageScope?: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey, input.stageScope)
  const now = patrolNowTimestamp(true)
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
    checkedInAt: now,
    checkInAddress: '测试快速打卡'
  }
  writeCheckIns({ ...getCheckInsSnapshot(), [key]: record })
  appendVisitCheckIn({
    category: input.category,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    mode: 'test_quick',
    checkInAt: now,
    checkInAddress: '测试快速打卡'
  })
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
  stageScope?: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey, input.stageScope)
  const now = patrolNowTimestamp(true)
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
    checkedInAt: now,
    checkInAddress: input.address,
    checkInPhotoDataUrl: input.photoDataUrl
  }
  writeCheckIns({ ...getCheckInsSnapshot(), [key]: record })
  appendVisitCheckIn({
    category: input.category,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.inspectorName,
    inspectorUsername: input.inspectorUsername,
    mode: 'gps',
    checkInAt: now,
    checkInAddress: input.address,
    checkInPhotoDataUrl: input.photoDataUrl
  })
  return record
}

/** 离店签离：关闭本次到店签到记录并重置当前在店态，便于次日/下次到店重新签到 */
export function recordPatrolCheckOut(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  address?: string
  stageScope?: string
}): PatrolVisitLog {
  const inspectorKey = (input.inspectorUsername || input.inspectorName).trim().toLowerCase()
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey, input.stageScope)
  const now = patrolNowTimestamp(true)

  const currentVisits = getVisitsSnapshot()
  const openIdx = currentVisits.findIndex(
    (v) =>
      !v.checkOutAt &&
      v.category === input.category &&
      v.storeId === input.storeId &&
      (v.inspectorUsername || v.inspectorName).trim().toLowerCase() === inspectorKey
  )

  let closedVisit: PatrolVisitLog
  if (openIdx >= 0) {
    closedVisit = {
      ...currentVisits[openIdx],
      checkOutAt: now,
      checkOutAddress: input.address || currentVisits[openIdx].checkInAddress
    }
    const nextVisits = [...currentVisits]
    nextVisits[openIdx] = closedVisit
    writeVisits(nextVisits)
  } else {
    const existingCheckIn = getCheckInsSnapshot()[key]
    closedVisit = {
      id: `visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: input.category,
      storeId: input.storeId,
      storeName: input.storeName,
      region: input.region,
      inspectorName: input.inspectorName,
      inspectorUsername: input.inspectorUsername,
      mode:
        existingCheckIn?.status === 'approved'
          ? 'approved_bypass'
          : existingCheckIn?.checkInMode === 'gps'
            ? 'gps'
            : 'test_quick',
      checkInAt: existingCheckIn?.checkedInAt || existingCheckIn?.reviewedAt || now,
      checkInAddress: existingCheckIn?.checkInAddress,
      checkOutAt: now,
      checkOutAddress: input.address || existingCheckIn?.checkInAddress
    }
    writeVisits([closedVisit, ...currentVisits])
  }

  // 清除当前在店态，下次再到店需要重新签到一次
  const map = { ...getCheckInsSnapshot() }
  delete map[key]
  writeCheckIns(map)

  return closedVisit
}

export function applyCheckInBypass(input: {
  category: 'opening' | 'offline'
  storeId: string
  storeName: string
  region: string
  inspectorName: string
  inspectorUsername?: string
  reason: string
  stageScope?: string
}): PatrolCheckInRecord {
  const inspectorKey = input.inspectorUsername || input.inspectorName
  const key = patrolCheckInKey(input.category, input.storeId, inspectorKey, input.stageScope)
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
  recordOperationLog({
    module: 'patrol',
    action: decision === 'approved' ? '通过打卡豁免' : '驳回打卡豁免',
    target: existing.storeName,
    detail: `申请人 ${existing.inspectorName}${note?.trim() ? ` · ${note.trim()}` : ''}`,
    level: decision === 'approved' ? 'info' : 'warning'
  })
  if (decision === 'approved') {
    appendVisitCheckIn({
      category: existing.category,
      storeId: existing.storeId,
      storeName: existing.storeName,
      region: existing.region,
      inspectorName: existing.inspectorName,
      inspectorUsername: existing.inspectorUsername,
      mode: 'approved_bypass',
      checkInAt: updated.reviewedAt || patrolNowTimestamp(true),
      checkInAddress: existing.applyReason ? `免定位特批（${existing.applyReason}）` : '免定位特批'
    })
  }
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
export type PatrolScopeLevel = 'all' | 'region' | 'self' | 'none'

export interface PatrolAccessScope {
  level: PatrolScopeLevel
  label: string
  canApproveBypass: boolean
  /** 仅超管与真正隶属合规管理部的成员具备合规稽核处置权（销单/转专项/改模板） */
  canAuditCompliance: boolean
  /** 门店自检与周清归区域部与超管管理，合规管理部（非超管/非区域）不看也不收推送 */
  canSeeSelfCheck: boolean
  /** 仅超管、合规主管、区域 GM 允许删除巡检记录 */
  canDeleteReport: boolean
  matchesReport: (r: PatrolReportRecord) => boolean
  matchesSelfCheck: (r: PatrolReportRecord) => boolean
  matchesCheckIn: (c: PatrolCheckInRecord) => boolean
  matchesStoreName: (
    storeName: string,
    inspectorName?: string,
    storeId?: string,
    regionText?: string,
    inspectorUsername?: string
  ) => boolean
}

export function usePatrolAccessScope(): PatrolAccessScope {
  const stores = useStoresStore()
  const session = getSession()
  const sessionKey = session
    ? `${session.username}|${session.displayName}|${session.role}|${session.department ?? ''}|${(session.departments ?? []).join(',')}|${resolveQuyuRole(session) ?? ''}|${session.storeName ?? ''}|${session.isExternal ? '1' : '0'}`
    : ''

  return useMemo(() => {
    const storeById = new Map<string, StoreRecord>()
    const storeByName = new Map<string, StoreRecord>()
    for (const s of stores) {
      storeById.set(s.id, s)
      storeByName.set(s.name, s)
      const norm = normalizeStoreNameForMatch(s.name)
      if (norm && !storeByName.has(norm)) storeByName.set(norm, s)
    }

    const resolveStore = (storeId?: string, storeName?: string): StoreRecord | undefined => {
      if (storeId) {
        const hit = storeById.get(storeId)
        if (hit) return hit
      }
      if (storeName) {
        return storeByName.get(storeName) ?? storeByName.get(normalizeStoreNameForMatch(storeName))
      }
      return undefined
    }

    if (!session) {
      return {
        level: 'none',
        label: '无权限',
        canApproveBypass: false,
        canAuditCompliance: false,
        canSeeSelfCheck: false,
        canDeleteReport: false,
        matchesReport: () => false,
        matchesSelfCheck: () => false,
        matchesCheckIn: () => false,
        matchesStoreName: () => false
      }
    }

    const isSuper = session.role === 'admin'
    const rawDepts = session.departments?.length
      ? session.departments
      : session.department
        ? [session.department]
        : []
    const isComplianceDept = rawDepts.includes('compliance')
    const isQuyuDept = rawDepts.includes('quyu')
    const quyuRole = resolveQuyuRole(session)

    /* 非超管且既不属于合规部也不属于区域部的其他部门账号（含其 dept_admin）：禁止越权访问巡检与自检 */
    if (!isSuper && !isComplianceDept && !isQuyuDept) {
      return {
        level: 'none',
        label: '非巡检部门',
        canApproveBypass: false,
        canAuditCompliance: false,
        canSeeSelfCheck: false,
        canDeleteReport: false,
        matchesReport: () => false,
        matchesSelfCheck: () => false,
        matchesCheckIn: () => false,
        matchesStoreName: () => false
      }
    }

    /* 1. 超级管理员 / 合规管理部 / 区域运营部总经理（dept_admin/gm）：看全部巡检报告 */
    if (
      isSuper ||
      isComplianceDept ||
      quyuRole === 'gm' ||
      (session.role === 'dept_admin' && isQuyuDept)
    ) {
      const canSeeSelfCheck = isSuper || isQuyuDept
      const canAuditCompliance = isSuper || isComplianceDept
      const canDeleteReport =
        isSuper ||
        (isComplianceDept && session.role === 'dept_admin') ||
        quyuRole === 'gm' ||
        (isQuyuDept && session.role === 'dept_admin')
      const label = isSuper
        ? '全区权限'
        : isComplianceDept
          ? '稽核部 · 全部数据'
          : '区域部 · 全部数据'
      return {
        level: 'all',
        label,
        canApproveBypass: true,
        canAuditCompliance,
        canSeeSelfCheck,
        canDeleteReport,
        matchesReport: () => true,
        matchesSelfCheck: () => canSeeSelfCheck,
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

      const storeInRegion = (storeId?: string, storeName?: string, regionText?: string): boolean => {
        const s = resolveStore(storeId, storeName)
        if (s) {
          if (s.regionalManager?.trim() === myDisplayName) return true
          if (managedProvinces.size > 0 && s.province) {
            return managedProvinces.has(normalizeProvinceName(s.province))
          }
          return false
        }
        if (regionText && managedProvinces.size > 0) {
          for (const prov of managedProvinces) {
            const short = shortProvinceNameForMatch(prov)
            if (short && regionText.includes(short)) return true
          }
        }
        return false
      }

      const matchByPersonOrStore = (
        inspectorUsername?: string,
        inspectorName?: string,
        storeId?: string,
        storeName?: string,
        regionText?: string
      ): boolean => {
        if (inspectorUsername && teamUsernames.has(inspectorUsername.trim().toLowerCase())) {
          return true
        }
        if (inspectorName && teamNames.has(inspectorName.trim())) {
          return true
        }
        return storeInRegion(storeId, storeName, regionText)
      }

      return {
        level: 'region',
        label: `区域主管 · ${myDisplayName}区域`,
        canApproveBypass: true,
        canAuditCompliance: false,
        canSeeSelfCheck: true,
        canDeleteReport: false,
        matchesReport: (r) =>
          matchByPersonOrStore(r.inspectorUsername, r.inspectorName, r.storeId, r.storeName, r.region),
        matchesSelfCheck: (r) => storeInRegion(r.storeId, r.storeName, r.region),
        matchesCheckIn: (c) =>
          matchByPersonOrStore(c.inspectorUsername, c.inspectorName, c.storeId, c.storeName, c.region),
        matchesStoreName: (storeName, inspectorName, storeId, regionText, inspectorUsername) =>
          matchByPersonOrStore(inspectorUsername, inspectorName, storeId, storeName, regionText)
      }
    }

    /* 3. 区域督导：巡店报告看本人，门店自检看自己所属区域 */
    const quyuAccounts = listQuyuAccounts()
    const myAccount = quyuAccounts.find(
      (a) => a.username.trim().toLowerCase() === myUsername
    )
    const myManager = myAccount?.managerUsername
      ? quyuAccounts.find(
          (a) => a.username.trim().toLowerCase() === myAccount.managerUsername!.trim().toLowerCase()
        )
      : undefined
    const supManagedProvinces = new Set(
      [...(myAccount?.managedProvinces ?? []), ...(myManager?.managedProvinces ?? [])]
        .map((p) => normalizeProvinceName(p))
        .filter(Boolean)
    )
    const managerDisplayName = myManager?.displayName?.trim() || ''

    const storeInSupervisorRegion = (
      storeId?: string,
      storeName?: string,
      regionText?: string
    ): boolean => {
      const s = resolveStore(storeId, storeName)
      if (s) {
        if (managerDisplayName && s.regionalManager?.trim() === managerDisplayName) return true
        if (s.regionalManager?.trim() === myDisplayName) return true
        if (supManagedProvinces.size > 0 && s.province) {
          return supManagedProvinces.has(normalizeProvinceName(s.province))
        }
        return false
      }
      if (regionText && supManagedProvinces.size > 0) {
        for (const prov of supManagedProvinces) {
          const short = shortProvinceNameForMatch(prov)
          if (short && regionText.includes(short)) return true
        }
      }
      return false
    }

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
      label: `区域督导 · 本区域`,
      canApproveBypass: false,
      canAuditCompliance: false,
      canSeeSelfCheck: true,
      canDeleteReport: false,
      matchesReport: (r) => matchSelf(r.inspectorUsername, r.inspectorName),
      matchesSelfCheck: (r) =>
        matchSelf(r.inspectorUsername, r.inspectorName) ||
        storeInSupervisorRegion(r.storeId, r.storeName, r.region),
      matchesCheckIn: (c) => matchSelf(c.inspectorUsername, c.inspectorName),
      matchesStoreName: (storeName, inspectorName, storeId, regionText, inspectorUsername) =>
        matchSelf(inspectorUsername, inspectorName) ||
        (!inspectorName && !inspectorUsername && storeInSupervisorRegion(storeId, storeName, regionText))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, stores])
}

export function useScopedPatrolReportCounts(
  includeArchived = false
): Record<PatrolCategory, number> & { total: number } {
  const reports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()
  const scope = usePatrolAccessScope()
  return useMemo(() => {
    const rectifyByReportId = new Map(rectifyTasks.map((t) => [t.reportId, t]))
    const todayIso = localTodayIso()
    const scoped = reports.filter(
      (r) => !isSelfCheckReport(r) && scope.matchesReport(r)
    )
    const openingGroupMap = buildOpeningGroupStatusMap(scoped)
    const openingKeys = new Set<string>()
    let offline = 0
    let online = 0
    for (const r of scoped) {
      if (
        !includeArchived &&
        isPatrolReportArchivedNextDay(
          r,
          rectifyByReportId.get(r.id),
          todayIso,
          openingGroupMap
        )
      ) {
        continue
      }
      if (r.category === 'opening') openingKeys.add(getOpeningGroupKey(r))
      else if (r.category === 'offline') offline += 1
      else if (r.category === 'online') online += 1
    }
    const opening = openingKeys.size
    return { opening, offline, online, total: opening + offline + online }
  }, [reports, rectifyTasks, scope, includeArchived])
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT, flushCloudSyncNow } from '@/api/cloud-sync'
import { pushLeadAssignNotification } from '@/data/notifications'
import { recordOperationLog } from '@/data/operation-logs'
import { normalizeStoreNameForMatch } from '@/data/patrol-reports'
import type { Session } from '@/utils/auth'

export type HealthCertStatus = 'pending_review' | 'approved' | 'rejected'

export interface HealthCertRecord {
  id: string
  /** staff: 本系统已注册员工的健康证；other: 店长/加盟商代传的其他未注册店内人员健康证 */
  ownerType: 'staff' | 'other'
  staffId?: string
  phone: string
  holderName: string
  storeId: string
  storeName: string
  region: string
  frontImageUrl?: string
  backImageUrl?: string
  certNo?: string
  expiresAt?: string
  status: HealthCertStatus
  /** 是否曾经至少通过过一次公司确认（首次登录门禁依据：false 则必须等审核通过才能正常使用账号） */
  hasEverApproved: boolean
  /** 是否属于月度换新上传（若已曾通过审核，新版审核中不阻断原账号正常使用） */
  isRenewal?: boolean
  submittedAt: string
  submittedBy: string
  submittedByPhone?: string
  reviewedAt?: string
  reviewedBy?: string
  rejectReason?: string
  /** 最近一次月初核验已确认的月份（YYYY-MM） */
  lastMonthlyConfirmedMonth?: string
}

export interface StaffResignReport {
  id: string
  month: string
  staffId: string
  staffName: string
  staffPhone: string
  storeId: string
  storeName: string
  reportedBy: string
  reportedByPhone?: string
  reportedAt: string
  note?: string
  status: 'pending' | 'disabled' | 'deleted' | 'dismissed'
  handledBy?: string
  handledAt?: string
}

export interface StoreMonthlyInventoryLog {
  id: string
  storeKey: string
  storeName: string
  month: string
  confirmedBy: string
  confirmedAt: string
  totalCount: number
  resignedCount: number
}

export interface StaffHealthComplianceState {
  certs: HealthCertRecord[]
  resignReports: StaffResignReport[]
  inventoryLogs: StoreMonthlyInventoryLog[]
}

export const STAFF_HEALTH_CERT_STORAGE_KEY = 'bonbon:staff-health-cert:v1'

const EMPTY_STATE: StaffHealthComplianceState = {
  certs: [],
  resignReports: [],
  inventoryLogs: []
}

let cachedRaw: string | null = null
let cachedState: StaffHealthComplianceState = EMPTY_STATE
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

function nowTimestamp(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function getCurrentYearMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** 每月初（1日–7日）向所有门店账号推送一次健康证复核 */
export function isStartOfMonthWindow(now = new Date()): boolean {
  return now.getDate() <= 7
}

/** 每月底（当月最后 5 天，含月底当天）向店长/加盟商推送一次门店人员盘点 */
export function isEndOfMonthWindow(now = new Date()): boolean {
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  return lastDay - now.getDate() <= 4
}

export function cleanPhone(raw?: string | null): string {
  return (raw ?? '').replace(/\D+/g, '').slice(-11)
}

function readState(): StaffHealthComplianceState {
  if (typeof window === 'undefined') return EMPTY_STATE
  try {
    const raw = window.localStorage.getItem(STAFF_HEALTH_CERT_STORAGE_KEY)
    if (raw === cachedRaw) return cachedState
    cachedRaw = raw
    if (!raw) {
      cachedState = EMPTY_STATE
      return cachedState
    }
    const parsed = JSON.parse(raw) as Partial<StaffHealthComplianceState> | null
    cachedState = {
      certs: Array.isArray(parsed?.certs) ? parsed.certs : [],
      resignReports: Array.isArray(parsed?.resignReports) ? parsed.resignReports : [],
      inventoryLogs: Array.isArray(parsed?.inventoryLogs) ? parsed.inventoryLogs : []
    }
    return cachedState
  } catch {
    return EMPTY_STATE
  }
}

function writeState(next: StaffHealthComplianceState): void {
  if (typeof window === 'undefined') return
  try {
    const raw = JSON.stringify(next)
    window.localStorage.setItem(STAFF_HEALTH_CERT_STORAGE_KEY, raw)
    cachedRaw = raw
    cachedState = next
  } catch {
    cachedState = next
  }
  emitChange()
  void flushCloudSyncNow()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (!ev.key || ev.key === STAFF_HEALTH_CERT_STORAGE_KEY) {
      cachedRaw = null
      emitChange()
    }
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedRaw = null
    emitChange()
  })
}

export function useStaffHealthCompliance(): StaffHealthComplianceState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    readState,
    () => EMPTY_STATE
  )
}

/** 督导（区域运营部）、客服部、培训部及管理员可审核健康证与处理离职提报 */
export function canReviewHealthCert(session: Session | null): boolean {
  if (!session || session.isExternal) return false
  if (session.role === 'admin') return true
  const depts = session.departments?.length
    ? session.departments
    : session.department
      ? [session.department]
      : []
  return depts.some((d) => d === 'quyu' || d === 'kefu' || d === 'peixun')
}

export function findMyHealthCert(
  certs: HealthCertRecord[],
  identity: { staffId?: string; phone?: string }
): HealthCertRecord | undefined {
  const p = cleanPhone(identity.phone)
  return certs.find(
    (c) =>
      c.ownerType === 'staff' &&
      ((identity.staffId && c.staffId === identity.staffId) || (p && cleanPhone(c.phone) === p))
  )
}

/** 首次登录是否需要强制健康证门禁：尚未通过公司首次确认则必须上传并等待确认 */
export function needsInitialHealthCertGate(cert: HealthCertRecord | undefined): boolean {
  return !cert || !cert.hasEverApproved
}

/** 每月初是否需要弹出健康证核验提醒 */
export function shouldPromptMonthlyHealthCert(
  cert: HealthCertRecord | undefined,
  now = new Date()
): boolean {
  if (!cert || !cert.hasEverApproved) return false
  if (cert.status === 'pending_review') return false
  if (!isStartOfMonthWindow(now)) return false
  const ym = getCurrentYearMonth(now)
  return cert.lastMonthlyConfirmedMonth !== ym
}

/** 每月底是否需要向店长/加盟商弹出门店人员盘点 */
export function shouldPromptMonthlyInventory(
  logs: StoreMonthlyInventoryLog[],
  storeName?: string | null,
  now = new Date()
): boolean {
  const norm = normalizeStoreNameForMatch(storeName)
  if (!norm) return false
  if (!isEndOfMonthWindow(now)) return false
  const ym = getCurrentYearMonth(now)
  return !logs.some(
    (log) => log.month === ym && normalizeStoreNameForMatch(log.storeName) === norm
  )
}

export function upsertHealthCertSubmission(input: {
  ownerType: 'staff' | 'other'
  staffId?: string
  phone: string
  holderName: string
  storeId: string
  storeName: string
  region: string
  frontImageUrl?: string
  backImageUrl?: string
  certNo?: string
  expiresAt?: string
  submittedBy: string
  submittedByPhone?: string
  isRenewal?: boolean
}): HealthCertRecord {
  const cur = readState()
  const p = cleanPhone(input.phone)
  const ym = getCurrentYearMonth()
  const existingIdx = cur.certs.findIndex((c) => {
    if (input.ownerType === 'staff') {
      return (
        c.ownerType === 'staff' &&
        ((input.staffId && c.staffId === input.staffId) || (p && cleanPhone(c.phone) === p))
      )
    }
    return (
      c.ownerType === 'other' &&
      normalizeStoreNameForMatch(c.storeName) === normalizeStoreNameForMatch(input.storeName) &&
      c.holderName.trim() === input.holderName.trim() &&
      (!p || cleanPhone(c.phone) === p)
    )
  })
  const prev = existingIdx >= 0 ? cur.certs[existingIdx] : undefined
  const record: HealthCertRecord = {
    id: prev?.id ?? `hc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerType: input.ownerType,
    staffId: input.staffId ?? prev?.staffId,
    phone: p || input.phone.trim(),
    holderName: input.holderName.trim(),
    storeId: input.storeId,
    storeName: input.storeName.trim(),
    region: input.region.trim(),
    frontImageUrl: input.frontImageUrl?.trim() || undefined,
    backImageUrl: input.backImageUrl?.trim() || undefined,
    certNo: input.certNo?.trim() || undefined,
    expiresAt: input.expiresAt?.trim() || undefined,
    status: 'pending_review',
    hasEverApproved: Boolean(prev?.hasEverApproved),
    isRenewal: Boolean(input.isRenewal || prev?.hasEverApproved),
    submittedAt: nowTimestamp(),
    submittedBy: input.submittedBy.trim() || input.holderName.trim(),
    submittedByPhone: cleanPhone(input.submittedByPhone) || undefined,
    rejectReason: undefined,
    lastMonthlyConfirmedMonth: ym
  }

  const nextCerts =
    existingIdx >= 0
      ? cur.certs.map((c, idx) => (idx === existingIdx ? record : c))
      : [record, ...cur.certs]

  writeState({ ...cur, certs: nextCerts })

  pushLeadAssignNotification({
    recipientName: '督导 / 客服 / 培训部',
    targetRole: 'staff_compliance_reviewers',
    kind: 'health_cert_review',
    caseId: record.id,
    customerTitle: `${record.storeName} · ${record.holderName}`,
    note: `${record.isRenewal ? '新版健康证' : '首次健康证'}待确认（${record.certNo ? `编号 ${record.certNo}` : '已上传正反面照片'}，由 ${record.submittedBy} 提交）`,
    assignedBy: record.submittedBy,
    dept: 'peixun',
    targetPath: '/training'
  })

  recordOperationLog({
    module: 'account',
    action: record.isRenewal ? '提交新版健康证' : '提交健康证审核',
    target: `${record.storeName} · ${record.holderName}`,
    detail: record.certNo ? `编号 ${record.certNo}` : '已上传健康证图片',
    level: 'info'
  })

  return record
}

export function confirmMonthlyHealthCertNoChange(certId: string): HealthCertRecord | null {
  const cur = readState()
  const ym = getCurrentYearMonth()
  let updated: HealthCertRecord | null = null
  const nextCerts = cur.certs.map((c) => {
    if (c.id !== certId) return c
    updated = { ...c, lastMonthlyConfirmedMonth: ym }
    return updated
  })
  if (updated) {
    writeState({ ...cur, certs: nextCerts })
  }
  return updated
}

export function reviewHealthCert(input: {
  certId: string
  approved: boolean
  reviewerName: string
  rejectReason?: string
}): HealthCertRecord | null {
  const cur = readState()
  const now = nowTimestamp()
  let updated: HealthCertRecord | null = null
  const nextCerts = cur.certs.map((c) => {
    if (c.id !== input.certId) return c
    updated = {
      ...c,
      status: input.approved ? 'approved' : 'rejected',
      hasEverApproved: input.approved ? true : c.hasEverApproved,
      isRenewal: input.approved ? false : c.isRenewal,
      reviewedAt: now,
      reviewedBy: input.reviewerName.trim() || '总部审核',
      rejectReason: input.approved ? undefined : input.rejectReason?.trim() || '健康证照片不清晰或信息有误，请重新上传'
    }
    return updated
  })
  if (updated) {
    const rec: HealthCertRecord = updated
    writeState({ ...cur, certs: nextCerts })
    recordOperationLog({
      module: 'account',
      action: input.approved ? '确认通过健康证' : '退回健康证重传',
      target: `${rec.storeName} · ${rec.holderName}`,
      detail: input.approved ? '账号健康证核验通过' : rec.rejectReason || '已退回重传',
      level: input.approved ? 'info' : 'warning'
    })
  }
  return updated
}

export function submitMonthlyStaffInventory(input: {
  storeId: string
  storeName: string
  confirmedBy: string
  confirmedByPhone?: string
  totalCount: number
  resignedStaff: Array<{
    staffId: string
    staffName: string
    staffPhone: string
    note?: string
  }>
}): { log: StoreMonthlyInventoryLog; resignReports: StaffResignReport[] } {
  const cur = readState()
  const month = getCurrentYearMonth()
  const now = nowTimestamp()
  const storeKey = normalizeStoreNameForMatch(input.storeName) || input.storeId

  const log: StoreMonthlyInventoryLog = {
    id: `inv-${storeKey}-${month}`,
    storeKey,
    storeName: input.storeName,
    month,
    confirmedBy: input.confirmedBy,
    confirmedAt: now,
    totalCount: input.totalCount,
    resignedCount: input.resignedStaff.length
  }

  const nextLogs = [
    log,
    ...cur.inventoryLogs.filter((l) => !(l.storeKey === storeKey && l.month === month))
  ]

  const createdReports: StaffResignReport[] = []
  let nextResignReports = [...cur.resignReports]

  for (const person of input.resignedStaff) {
    const alreadyPending = nextResignReports.find(
      (r) => r.staffId === person.staffId && r.status === 'pending'
    )
    if (alreadyPending) continue
    const rep: StaffResignReport = {
      id: `resign-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      month,
      staffId: person.staffId,
      staffName: person.staffName,
      staffPhone: person.staffPhone,
      storeId: input.storeId,
      storeName: input.storeName,
      reportedBy: input.confirmedBy,
      reportedByPhone: cleanPhone(input.confirmedByPhone) || undefined,
      reportedAt: now,
      note: person.note?.trim() || undefined,
      status: 'pending'
    }
    createdReports.push(rep)
    nextResignReports = [rep, ...nextResignReports]
  }

  writeState({
    ...cur,
    inventoryLogs: nextLogs,
    resignReports: nextResignReports
  })

  if (createdReports.length > 0) {
    const names = createdReports.map((r) => r.staffName).join('、')
    pushLeadAssignNotification({
      recipientName: '督导 / 客服 / 培训部',
      targetRole: 'staff_compliance_reviewers',
      kind: 'staff_inventory_resign',
      caseId: `inv-resign-${storeKey}-${month}`,
      customerTitle: `${input.storeName} · 人员盘点离职提报`,
      note: `${input.confirmedBy} 提报 ${createdReports.length} 人已离职（${names}），请前往加盟商管理关闭权限或删除账号`,
      assignedBy: input.confirmedBy,
      dept: 'peixun',
      targetPath: '/training'
    })
  }

  recordOperationLog({
    module: 'account',
    action: '提交月底门店人员盘点',
    target: input.storeName,
    detail: `在册 ${input.totalCount} 人，提报离职 ${input.resignedStaff.length} 人`,
    level: input.resignedStaff.length > 0 ? 'warning' : 'info'
  })

  return { log, resignReports: createdReports }
}

export function resolveStaffResignReport(input: {
  reportId: string
  resolution: 'disabled' | 'deleted' | 'dismissed'
  handledBy: string
}): void {
  const cur = readState()
  const now = nowTimestamp()
  const next = cur.resignReports.map((r) =>
    r.id === input.reportId
      ? {
          ...r,
          status: input.resolution,
          handledBy: input.handledBy,
          handledAt: now
        }
      : r
  )
  writeState({ ...cur, resignReports: next })
}

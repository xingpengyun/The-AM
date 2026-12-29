import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { pushLeadAssignNotification } from '@/data/notifications'
import type { PatrolReportRecord } from '@/data/patrol-reports'

export type RectifyWorkflowStatus =
  | 'pending'
  | 'submitted'
  | 'approved'
  | 'escalated_special'
  | 'audit_dismissed'

export type EffectiveRectifyStatus = RectifyWorkflowStatus | 'overdue_pending_audit'

export interface PatrolRectifyTask {
  id: string
  reportId: string
  storeId?: string
  storeName: string
  region?: string
  inspectorName: string
  inspectorUsername?: string
  categoryLabel: string
  issues: string[]
  /** 整改拍照指引（来自企业红线不合格项配置） */
  photoGuides?: Array<{ title: string; guide: string }>
  /** 本次整改任务的最严整改时效（小时） */
  rectifyHours: number
  /** 精确截止时间 ISO */
  deadlineAt: string
  /** 基础流转状态（超期由 deadlineAt 动态派生为 overdue_pending_audit） */
  status: RectifyWorkflowStatus
  /** 门店回传整改凭证 */
  storePhotos?: string[]
  storeNote?: string
  storeSubmittedBy?: string
  storeSubmittedAt?: string
  /** 督导确认整改完成 / 退回记录 */
  reviewedBy?: string
  reviewedAt?: string
  reviewNote?: string
  /** 合规稽核确认是否转入专项应用 */
  auditBy?: string
  auditAt?: string
  auditNote?: string
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:patrol-rectify-tasks:v1'

let cachedRaw: string | null = null
let cachedList: PatrolRectifyTask[] = []
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((fn) => fn())
}

function readAll(): PatrolRectifyTask[] {
  if (typeof window === 'undefined') return cachedList
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedList
    cachedRaw = raw
    if (!raw) {
      cachedList = []
      return cachedList
    }
    const parsed: unknown = JSON.parse(raw)
    cachedList = Array.isArray(parsed) ? (parsed as PatrolRectifyTask[]) : []
    return cachedList
  } catch {
    return []
  }
}

function writeAll(next: PatrolRectifyTask[]): void {
  try {
    const raw = JSON.stringify(next)
    window.localStorage.setItem(STORAGE_KEY, raw)
    cachedRaw = raw
    cachedList = next
  } catch {
    cachedList = next
  }
  emit()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORAGE_KEY) {
      cachedRaw = null
      emit()
    }
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedRaw = null
    emit()
  })
}

export function usePatrolRectifyTasks(): PatrolRectifyTask[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    readAll,
    () => []
  )
}

export function getEffectiveRectifyStatus(
  task: Pick<PatrolRectifyTask, 'status' | 'deadlineAt'>,
  nowMs = Date.now()
): EffectiveRectifyStatus {
  if (task.status === 'pending') {
    const deadlineMs = Date.parse(task.deadlineAt)
    if (Number.isFinite(deadlineMs) && nowMs > deadlineMs) {
      return 'overdue_pending_audit'
    }
  }
  return task.status
}

export function formatDeadlineCountdown(deadlineAt: string, nowMs = Date.now()): {
  overdue: boolean
  label: string
} {
  const deadlineMs = Date.parse(deadlineAt)
  if (!Number.isFinite(deadlineMs)) return { overdue: false, label: '48小时内' }
  const diffMs = deadlineMs - nowMs
  if (diffMs <= 0) {
    const overMin = Math.max(1, Math.floor(Math.abs(diffMs) / 60000))
    const overHours = Math.floor(overMin / 60)
    const remMin = overMin % 60
    if (overHours >= 24) {
      const days = Math.floor(overHours / 24)
      return { overdue: true, label: `已超期 ${days} 天 ${overHours % 24} 小时` }
    }
    return {
      overdue: true,
      label: overHours > 0 ? `已超期 ${overHours} 小时 ${remMin} 分` : `已超期 ${overMin} 分钟`
    }
  }
  const remMin = Math.max(1, Math.ceil(diffMs / 60000))
  const remHours = Math.floor(remMin / 60)
  const mins = remMin % 60
  if (remHours >= 24) {
    const days = Math.floor(remHours / 24)
    return { overdue: false, label: `剩余 ${days} 天 ${remHours % 24} 小时` }
  }
  return {
    overdue: false,
    label: remHours > 0 ? `剩余 ${remHours} 小时 ${mins} 分` : `剩余 ${mins} 分钟`
  }
}

export function getRectifyTaskByReportId(reportId: string): PatrolRectifyTask | undefined {
  return readAll().find((t) => t.reportId === reportId)
}

/**
 * 督导提交巡检报告后，自动检测不合格项并按最严整改时效下发门店整改任务。
 */
export function createRectifyTaskForReport(report: PatrolReportRecord): PatrolRectifyTask | null {
  if (report.isSelfCheck) return null
  const failedItems = (report.checklist ?? []).filter(
    (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
  )
  const issueLines = [
    ...failedItems.map((c) => (c.note ? `${c.title}（${c.note}）` : c.title)),
    ...(report.issues
      ? report.issues
          .split(/[\n；;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [])
  ]
  const uniqueIssues = Array.from(new Set(issueLines))
  if (uniqueIssues.length === 0 && (report.score === undefined || report.score >= 85)) {
    return null
  }

  const existing = readAll().find((t) => t.reportId === report.id)
  if (existing) return existing

  const hoursList = failedItems
    .map((c) => c.rectifyHours)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 0)
  const rectifyHours = hoursList.length > 0 ? Math.min(...hoursList) : 48
  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const effectiveHours = rectifyHours === 0 ? 2 : rectifyHours
  const deadlineAt = new Date(nowMs + effectiveHours * 3600 * 1000).toISOString()

  const photoGuides = failedItems
    .filter((c) => typeof c.rectifyPhotoGuide === 'string' && c.rectifyPhotoGuide.trim())
    .map((c) => ({ title: c.title, guide: c.rectifyPhotoGuide!.trim() }))

  const task: PatrolRectifyTask = {
    id: `rectify-${report.id}`,
    reportId: report.id,
    storeId: report.storeId,
    storeName: report.storeName,
    region: report.region,
    inspectorName: report.inspectorName,
    inspectorUsername: report.inspectorUsername,
    categoryLabel:
      report.category === 'opening'
        ? '开店巡检'
        : report.category === 'online'
          ? '线上巡检'
          : '线下巡检',
    issues: uniqueIssues.length > 0 ? uniqueIssues : ['巡检得分未达标，请按报告要求落实整改'],
    ...(photoGuides.length > 0 ? { photoGuides } : {}),
    rectifyHours,
    deadlineAt,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso
  }

  writeAll([task, ...readAll()])
  return task
}

/** 门店在整改时效内回传整改照片与说明，状态变为「待督导确认」并推送通知给督导 */
export function submitStoreRectifyPhotos(
  reportId: string,
  payload: { photos: string[]; note: string; submittedBy: string },
  fallbackReport?: PatrolReportRecord
): PatrolRectifyTask | null {
  let task = getRectifyTaskByReportId(reportId)
  if (!task && fallbackReport) {
    task = createRectifyTaskForReport(fallbackReport) ?? undefined
  }
  if (!task) return null

  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'submitted',
    storePhotos: [...payload.photos],
    storeNote: payload.note.trim(),
    storeSubmittedBy: payload.submittedBy,
    storeSubmittedAt: nowIso,
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))

  if (updated.inspectorName) {
    pushLeadAssignNotification({
      recipientName: updated.inspectorName,
      kind: 'lead_assign',
      targetPath: `/m-admin/list?q=${encodeURIComponent(updated.storeName)}`,
      caseId: updated.id,
      customerTitle: `${updated.storeName} · 已回传整改照片`,
      note: `门店已提交 ${payload.photos.length} 张整改照片，请及时确认是否整改完成`,
      assignedBy: payload.submittedBy || updated.storeName,
      dept: 'quyu'
    })
  }
  return updated
}

/** 督导确认门店整改照片无问题 → 整改完成 */
export function approveRectifyTask(
  reportId: string,
  reviewerName: string,
  reviewNote?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'approved',
    reviewedBy: reviewerName,
    reviewedAt: nowIso,
    reviewNote: reviewNote?.trim() || '整改照片核验通过，整改完成',
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  return updated
}

/** 督导退回重改 → 回到待整改状态 */
export function rejectRectifyTask(
  reportId: string,
  reviewerName: string,
  reason: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'pending',
    reviewedBy: reviewerName,
    reviewedAt: nowIso,
    reviewNote: reason.trim() || '整改照片不符合标准，请重新整改后上传',
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  return updated
}

/** 合规稽核确认：超期未整改正式转入「专项应用」 */
export function auditConfirmEscalateToSpecial(
  reportId: string,
  auditorName: string,
  note?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'escalated_special',
    auditBy: auditorName,
    auditAt: nowIso,
    auditNote: note?.trim() || '超期未整改，稽核确认转入专项应用重点督办',
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))

  if (updated.inspectorName) {
    pushLeadAssignNotification({
      recipientName: updated.inspectorName,
      kind: 'lead_assign',
      targetPath: `/patrol`,
      caseId: updated.id,
      customerTitle: `${updated.storeName} · 已转入专项督办`,
      note: `稽核（${auditorName}）已确认该门店超期未整改，正式转入专项应用`,
      assignedBy: auditorName,
      dept: 'compliance'
    })
  }
  return updated
}

/** 合规稽核确认：暂不转入专项应用（免转/解除超期） */
export function auditDismissOverdueTask(
  reportId: string,
  auditorName: string,
  note?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'audit_dismissed',
    auditBy: auditorName,
    auditAt: nowIso,
    auditNote: note?.trim() || '稽核评估后暂不转入专项应用',
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  return updated
}

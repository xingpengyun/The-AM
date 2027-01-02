import { useSyncExternalStore } from 'react'
import {
  CLOUD_STATE_HYDRATED_EVENT,
  flushCloudSyncNow,
  PATROL_RECTIFY_REMOTE_CHANGED_EVENT
} from '@/api/cloud-sync'
import {
  deleteRectifyTasksByReportRemote,
  fetchRectifyTasksPage,
  upsertRectifyTaskRemote
} from '@/api/patrol-api'
import {
  markCaseNotificationsRead,
  markPatrolMailsProcessed,
  pushLeadAssignNotification,
  removeNotificationsByCaseIds
} from '@/data/notifications'
import { recordOperationLog } from '@/data/operation-logs'
import { scheduleOnlinePatrolAfterOfflineClose } from '@/data/online-patrol-tasks'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { quyuSupervisorStore } from '@/data/peixun-gantt'
import type { PatrolReportRecord } from '@/data/patrol-reports'

const REJECT_GRACE_MS = 24 * 3600 * 1000
const LOCKED_RECTIFY_STATUSES = new Set<RectifyWorkflowStatus>([
  'approved',
  'escalated_special',
  'audit_dismissed'
])

function isReportSelfCheckLike(report: PatrolReportRecord): boolean {
  return Boolean(
    report.isSelfCheck ||
      report.inspectorName?.includes('自检') ||
      report.region === '门店自检'
  )
}

function getPassingScoreThreshold(): number {
  return getPatrolPassingScore()
}

function cleanupSpecialGanttItem(task: PatrolRectifyTask): void {
  if (task.specialGanttItemId) {
    quyuSupervisorStore.deleteItem(task.specialGanttItemId)
  }
}

export type RectifyWorkflowStatus =
  | 'pending'
  | 'submitted'
  | 'approved'
  | 'escalated_special'
  | 'audit_dismissed'

export type EffectiveRectifyStatus = RectifyWorkflowStatus | 'overdue_pending_audit'

export type PatrolRectifyItemStatus = 'pending' | 'submitted' | 'approved' | 'rejected'

export interface PatrolRectifyItemEntry {
  itemId: string
  group?: string
  title: string
  issueNote?: string
  rectifyHours: number
  deadlineAt: string
  photoGuide?: string
  storeNote?: string
  storePhotos?: string[]
  storeSubmittedBy?: string
  storeSubmittedAt?: string
  status: PatrolRectifyItemStatus
  reviewNote?: string
  reviewedBy?: string
  reviewedAt?: string
}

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
  /** 逐项整改跟踪列表（每条不合规项独立时限、照片、说明与审核状态） */
  itemRectifications?: PatrolRectifyItemEntry[]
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
  /** 是否由合规稽核部门直接手动下发的专项巡检（非超期整改自动流转） */
  isManualSpecial?: boolean
  /** 专项巡检排班关联（未排班时留在「专项任务」卡等待分配） */
  specialAssignedLaneId?: string
  specialAssignedSupervisorName?: string
  specialAssignedDate?: string
  specialGanttItemId?: string
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'bonbon:patrol-rectify-tasks:v1'
const RECTIFY_PAGE_SIZE = 500

let cachedList: PatrolRectifyTask[] | null = null
let rectifyFetchPromise: Promise<void> | null = null
let rectifyBootstrapped = false
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((fn) => fn())
}

function readLegacyLocal(): PatrolRectifyTask[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PatrolRectifyTask[]) : []
  } catch {
    return []
  }
}

function readAll(): PatrolRectifyTask[] {
  if (cachedList === null) {
    cachedList = readLegacyLocal()
  }
  return cachedList
}

function writeAll(next: PatrolRectifyTask[]): void {
  cachedList = next
  emit()
}

function persistTaskRemote(task: PatrolRectifyTask): void {
  void upsertRectifyTaskRemote(task).then((saved) => {
    if (!saved) return
    cachedList = readAll().map((t) => (t.id === saved.id || t.reportId === saved.reportId ? saved : t))
    emit()
  })
}

export function refreshRectifyTasksFromServer(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (rectifyFetchPromise) return rectifyFetchPromise
  const req = fetchRectifyTasksPage({ page: 1, pageSize: RECTIFY_PAGE_SIZE })
    .then((res) => {
      if (!res) return
      cachedList = res.items
      try {
        window.localStorage.removeItem(STORAGE_KEY)
      } catch {
        // ignore storage errors
      }
      emit()
    })
    .finally(() => {
      rectifyFetchPromise = null
    })
  rectifyFetchPromise = req
  return req
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORAGE_KEY) {
      cachedList = readLegacyLocal()
      emit()
    }
  })
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    void refreshRectifyTasksFromServer()
  })
  window.addEventListener(PATROL_RECTIFY_REMOTE_CHANGED_EVENT, () => {
    void refreshRectifyTasksFromServer()
  })
}

export function usePatrolRectifyTasks(): PatrolRectifyTask[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      if (!rectifyBootstrapped && typeof window !== 'undefined') {
        rectifyBootstrapped = true
        void refreshRectifyTasksFromServer()
      }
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

export function buildItemRectificationsFromReport(
  report: PatrolReportRecord,
  baseMs?: number
): PatrolRectifyItemEntry[] {
  const parsed = Date.parse((report.submittedAt || report.patrolDate).replace(' ', 'T'))
  const anchorMs =
    typeof baseMs === 'number' && Number.isFinite(baseMs)
      ? baseMs
      : Number.isFinite(parsed)
        ? parsed
        : Date.now()
  return (report.checklist ?? [])
    .filter(
      (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
    )
    .map((c) => {
      const hours =
        typeof c.rectifyHours === 'number' && Number.isFinite(c.rectifyHours) && c.rectifyHours >= 0
          ? c.rectifyHours
          : 48
      const effectiveHours = hours === 0 ? 2 : hours
      return {
        itemId: c.id,
        group: c.group,
        title: c.title,
        issueNote: c.note?.trim() || undefined,
        rectifyHours: hours,
        deadlineAt: new Date(anchorMs + effectiveHours * 3600 * 1000).toISOString(),
        ...(c.rectifyPhotoGuide?.trim() ? { photoGuide: c.rectifyPhotoGuide.trim() } : {}),
        status: 'pending' as const
      }
    })
}

export function formatRectifyHoursSummary(hoursList: number[]): string {
  const unique = Array.from(
    new Set(hoursList.filter((h) => typeof h === 'number' && Number.isFinite(h) && h >= 0))
  ).sort((a, b) => a - b)
  if (unique.length === 0) return '48 小时内'
  if (unique.length === 1) {
    const h = unique[0]!
    return h <= 0 ? '立即整改' : `${h} 小时内`
  }
  return `分项限时（${unique.map((h) => (h <= 0 ? '立即' : `${h}h`)).join(' / ')}）`
}

export function resolveTaskItemRectifications(
  task: PatrolRectifyTask,
  fallbackReport?: PatrolReportRecord
): PatrolRectifyItemEntry[] {
  if (task.itemRectifications && task.itemRectifications.length > 0) {
    return task.itemRectifications
  }
  if (!fallbackReport) return []
  const createdMs = Date.parse(task.createdAt)
  return buildItemRectificationsFromReport(
    fallbackReport,
    Number.isFinite(createdMs) ? createdMs : undefined
  )
}

function summarizeItemRectifications(
  task: PatrolRectifyTask,
  items: PatrolRectifyItemEntry[],
  nowIso: string
): PatrolRectifyTask {
  const allApproved = items.length > 0 && items.every((it) => it.status === 'approved')
  const anyRejected = items.some((it) => it.status === 'rejected')
  const allSubmittedOrApproved =
    items.length > 0 && items.every((it) => it.status === 'submitted' || it.status === 'approved')
  const nextStatus: RectifyWorkflowStatus = allApproved
    ? 'approved'
    : anyRejected
      ? 'pending'
      : allSubmittedOrApproved
        ? 'submitted'
        : 'pending'

  const pendingItems = items.filter((it) => it.status === 'pending' || it.status === 'rejected')
  const pool = pendingItems.length > 0 ? pendingItems : items
  const sortedDeadlines = [...pool].sort(
    (a, b) => (Date.parse(a.deadlineAt) || 0) - (Date.parse(b.deadlineAt) || 0)
  )
  const nextDeadlineAt =
    pendingItems.length > 0
      ? (sortedDeadlines[0]?.deadlineAt ?? task.deadlineAt)
      : (sortedDeadlines[sortedDeadlines.length - 1]?.deadlineAt ?? task.deadlineAt)
  const nextRectifyHours =
    pendingItems.length > 0
      ? Math.min(...pendingItems.map((it) => it.rectifyHours))
      : task.rectifyHours

  const aggPhotos = items.flatMap((it) => it.storePhotos ?? [])
  const aggNote = items
    .filter((it) => it.storeNote?.trim())
    .map((it) => `[${it.title}] ${it.storeNote!.trim()}`)
    .join('\n')

  return {
    ...task,
    itemRectifications: items,
    status: nextStatus,
    deadlineAt: nextDeadlineAt,
    rectifyHours: nextRectifyHours,
    storePhotos: aggPhotos.length > 0 ? aggPhotos : task.storePhotos,
    storeNote: aggNote || task.storeNote,
    updatedAt: nowIso
  }
}

/**
 * 督导提交巡检报告后，自动检测不合格项并按最严整改时效下发门店整改任务。
 */
export function createRectifyTaskForReport(report: PatrolReportRecord): PatrolRectifyTask | null {
  if (isReportSelfCheckLike(report)) return null
  const failedItems = (report.checklist ?? []).filter(
    (c) => !c.notApplicable && (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
  )
  const failedLines = failedItems.map((c) => (c.note ? `${c.title}（${c.note}）` : c.title))
  const issueLines =
    failedLines.length > 0
      ? failedLines
      : report.issues
        ? report.issues
            .split(/[\n；;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : []
  const uniqueIssues = Array.from(new Set(issueLines))
  const passingScore = getPassingScoreThreshold()
  if (uniqueIssues.length === 0 && (report.score === undefined || report.score >= passingScore)) {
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
  const itemRectifications = buildItemRectificationsFromReport(report, nowMs)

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
    ...(itemRectifications.length > 0 ? { itemRectifications } : {}),
    ...(photoGuides.length > 0 ? { photoGuides } : {}),
    rectifyHours,
    deadlineAt,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso
  }

  writeAll([task, ...readAll()])
  persistTaskRemote(task)
  return task
}

/** 门店逐项提交单条不合规项的整改凭证与说明 */
export function submitStoreItemRectify(
  reportId: string,
  itemId: string,
  payload: { photos: string[]; note: string; submittedBy: string },
  fallbackReport?: PatrolReportRecord
): PatrolRectifyTask | null {
  let task = getRectifyTaskByReportId(reportId)
  if (!task && fallbackReport) {
    task = createRectifyTaskForReport(fallbackReport) ?? undefined
  }
  if (!task) return null
  /* 终态或已转专项的整改单不再允许门店上传覆写状态 */
  if (LOCKED_RECTIFY_STATUSES.has(task.status)) return task

  const nowIso = new Date().toISOString()
  const baseItems =
    task.itemRectifications && task.itemRectifications.length > 0
      ? task.itemRectifications
      : fallbackReport
        ? buildItemRectificationsFromReport(fallbackReport, Date.parse(task.createdAt))
        : []

  if (baseItems.length === 0) return null

  let targetTitle = ''
  const nextItems = baseItems.map((entry) => {
    if (entry.itemId !== itemId) return entry
    targetTitle = entry.title
    return {
      ...entry,
      status: 'submitted' as const,
      storePhotos: [...payload.photos],
      storeNote: payload.note.trim(),
      storeSubmittedBy: payload.submittedBy,
      storeSubmittedAt: nowIso,
      reviewNote: undefined
    }
  })

  if (!targetTitle) return null

  const updated = summarizeItemRectifications(
    {
      ...task,
      storeSubmittedBy: payload.submittedBy,
      storeSubmittedAt: nowIso
    },
    nextItems,
    nowIso
  )
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  recordOperationLog({
    module: 'rectify',
    action: '提交整改凭证',
    target: updated.storeName,
    detail: `「${targetTitle}」· ${payload.photos.length}张照片`,
    level: 'info'
  })

  if (updated.inspectorName || updated.inspectorUsername) {
    pushLeadAssignNotification({
      recipientName: updated.inspectorName || updated.inspectorUsername || '',
      recipientUsername: updated.inspectorUsername,
      kind: 'lead_assign',
      targetPath: `/dept/quyu?stage=patrol_reports&store=${encodeURIComponent(updated.storeName)}&reportId=${encodeURIComponent(updated.reportId)}`,
      caseId: updated.id,
      customerTitle: `${updated.storeName} · 已回传单项整改`,
      note: `「${targetTitle}」已上传 ${payload.photos.length} 张整改照片，请及时核验`,
      assignedBy: payload.submittedBy || updated.storeName,
      dept: 'quyu'
    })
  }
  void flushCloudSyncNow()
  return updated
}

/** 督导逐项审核门店整改（通过 / 退回重改） */
export function reviewItemRectify(
  reportId: string,
  itemId: string,
  decision: 'approved' | 'rejected',
  reviewerName: string,
  reason?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task || !task.itemRectifications || task.itemRectifications.length === 0) return null

  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const minRejectDeadlineIso = new Date(nowMs + REJECT_GRACE_MS).toISOString()
  const nextItems = task.itemRectifications.map((entry) => {
    if (entry.itemId !== itemId) return entry
    const currentDeadlineMs = Date.parse(entry.deadlineAt)
    const extendedDeadlineAt =
      decision === 'rejected' &&
      (!Number.isFinite(currentDeadlineMs) || currentDeadlineMs < nowMs + REJECT_GRACE_MS)
        ? minRejectDeadlineIso
        : entry.deadlineAt
    return {
      ...entry,
      status: decision,
      deadlineAt: extendedDeadlineAt,
      reviewedBy: reviewerName,
      reviewedAt: nowIso,
      reviewNote:
        decision === 'approved'
          ? reason?.trim() || '整改核验通过'
          : reason?.trim() || '整改照片不符合标准，请重新整改后上传'
    }
  })

  const updated = summarizeItemRectifications(
    {
      ...task,
      reviewedBy: reviewerName,
      reviewedAt: nowIso,
      reviewNote:
        decision === 'rejected'
          ? reason?.trim() || '部分项未达标，请重新整改后上传'
          : task.reviewNote
    },
    nextItems,
    nowIso
  )
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  if (updated.status === 'approved') {
    markCaseNotificationsRead(updated.id)
    markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
    maybeScheduleOnlineFollowup(updated)
  }
  const reviewedItem = task.itemRectifications.find((e) => e.itemId === itemId)
  recordOperationLog({
    module: 'rectify',
    action: decision === 'approved' ? '单条整改通过' : '单条整改退回',
    target: updated.storeName,
    detail: reviewedItem?.title
      ? `「${reviewedItem.title}」${reason?.trim() ? ` · ${reason.trim()}` : ''}`
      : reason?.trim(),
    level: decision === 'approved' ? 'info' : 'warning'
  })
  return updated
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
  if (LOCKED_RECTIFY_STATUSES.has(task.status)) return task

  const nowIso = new Date().toISOString()
  const syncedItems = task.itemRectifications?.map((entry) =>
    entry.status === 'approved'
      ? entry
      : {
          ...entry,
          status: 'submitted' as const,
          storePhotos: payload.photos.length > 0 ? [...payload.photos] : entry.storePhotos,
          storeNote: payload.note.trim() || entry.storeNote,
          storeSubmittedBy: payload.submittedBy,
          storeSubmittedAt: nowIso
        }
  )
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'submitted',
    storePhotos: [...payload.photos],
    storeNote: payload.note.trim(),
    storeSubmittedBy: payload.submittedBy,
    storeSubmittedAt: nowIso,
    ...(syncedItems ? { itemRectifications: syncedItems } : {}),
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  recordOperationLog({
    module: 'rectify',
    action: '提交整改凭证',
    target: updated.storeName,
    detail: `${payload.photos.length}张整改照片`,
    level: 'info'
  })

  if (updated.inspectorName || updated.inspectorUsername) {
    pushLeadAssignNotification({
      recipientName: updated.inspectorName || updated.inspectorUsername || '',
      recipientUsername: updated.inspectorUsername,
      kind: 'lead_assign',
      targetPath: `/dept/quyu?stage=patrol_reports&store=${encodeURIComponent(updated.storeName)}&reportId=${encodeURIComponent(updated.reportId)}`,
      caseId: updated.id,
      customerTitle: `${updated.storeName} · 已回传整改照片`,
      note: `门店已提交 ${payload.photos.length} 张整改照片，请及时确认是否整改完成`,
      assignedBy: payload.submittedBy || updated.storeName,
      dept: 'quyu'
    })
  }
  void flushCloudSyncNow()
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
  const noteText = reviewNote?.trim() || '整改照片核验通过，整改完成'
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'approved',
    reviewedBy: reviewerName,
    reviewedAt: nowIso,
    reviewNote: noteText,
    ...(task.itemRectifications
      ? {
          itemRectifications: task.itemRectifications.map((entry) => ({
            ...entry,
            status: 'approved' as const,
            reviewedBy: reviewerName,
            reviewedAt: nowIso,
            reviewNote: noteText
          }))
        }
      : {}),
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  markCaseNotificationsRead(updated.id)
  markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
  maybeScheduleOnlineFollowup(updated)
  recordOperationLog({
    module: 'rectify',
    action: '整改审核通过',
    target: updated.storeName,
    detail: reviewNote?.trim() || '整改核验通过',
    level: 'info'
  })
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
  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const minRejectDeadlineIso = new Date(nowMs + REJECT_GRACE_MS).toISOString()
  const currentDeadlineMs = Date.parse(task.deadlineAt)
  const extendedDeadlineAt =
    !Number.isFinite(currentDeadlineMs) || currentDeadlineMs < nowMs + REJECT_GRACE_MS
      ? minRejectDeadlineIso
      : task.deadlineAt
  const noteText = reason.trim() || '整改照片不符合标准，请重新整改后上传'
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'pending',
    deadlineAt: extendedDeadlineAt,
    reviewedBy: reviewerName,
    reviewedAt: nowIso,
    reviewNote: noteText,
    ...(task.itemRectifications
      ? {
          itemRectifications: task.itemRectifications.map((entry) => {
            if (entry.status === 'approved') return entry
            const entryMs = Date.parse(entry.deadlineAt)
            return {
              ...entry,
              status: 'rejected' as const,
              deadlineAt:
                !Number.isFinite(entryMs) || entryMs < nowMs + REJECT_GRACE_MS
                  ? minRejectDeadlineIso
                  : entry.deadlineAt,
              reviewedBy: reviewerName,
              reviewedAt: nowIso,
              reviewNote: noteText
            }
          })
        }
      : {}),
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  recordOperationLog({
    module: 'rectify',
    action: '整改审核退回',
    target: updated.storeName,
    detail: noteText,
    level: 'warning'
  })
  return updated
}

/** 合规稽核手动下发专项巡检（针对任意营业中门店，无需超期前置） */
export function createManualSpecialPatrolTask(input: {
  storeId: string
  storeName: string
  region: string
  issues: string[]
  auditorName: string
  supervisorName?: string
  supervisorUsername?: string
  note?: string
}): PatrolRectifyTask {
  const nowIso = new Date().toISOString()
  const rand = Math.random().toString(36).slice(2, 6)
  const cleanIssues = input.issues.map((s) => s.trim()).filter(Boolean)
  const created: PatrolRectifyTask = {
    id: `special-${Date.now()}-${rand}`,
    reportId: `manual-special-${Date.now()}-${rand}`,
    storeId: input.storeId,
    storeName: input.storeName,
    region: input.region,
    inspectorName: input.supervisorName?.trim() || '待分配督导',
    inspectorUsername: input.supervisorUsername?.trim() || undefined,
    categoryLabel: '专项巡检',
    issues: cleanIssues.length > 0 ? cleanIssues : ['稽核专项巡检'],
    rectifyHours: 24,
    deadlineAt: nowIso,
    status: 'escalated_special',
    isManualSpecial: true,
    auditBy: input.auditorName,
    auditAt: nowIso,
    auditNote: input.note?.trim() || '合规稽核手动下发专项巡检',
    specialAssignedSupervisorName: input.supervisorName?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso
  }
  writeAll([created, ...readAll()])
  persistTaskRemote(created)
  recordOperationLog({
    module: 'rectify',
    action: '稽核手动下发专项巡检',
    target: created.storeName,
    detail: `${created.issues.slice(0, 2).join('、')}${created.specialAssignedSupervisorName ? ` · 指派 ${created.specialAssignedSupervisorName}` : ''}`,
    level: 'warning'
  })
  void flushCloudSyncNow()

  if (created.specialAssignedSupervisorName) {
    pushLeadAssignNotification({
      recipientName: created.specialAssignedSupervisorName,
      kind: 'lead_assign',
      targetPath: '/dept/quyu',
      caseId: created.id,
      customerTitle: `${created.storeName} · 稽核专项巡检`,
      note: `${input.auditorName}下发专项巡检：${created.issues.slice(0, 2).join('、')}`,
      assignedBy: input.auditorName,
      dept: 'quyu'
    })
  }
  return created
}

/** 合规稽核撤销/删除专项巡检：手动下发专项直接删除；超期转专项则退回待稽核并清理甘特图排班 */
export function cancelSpecialPatrolTask(
  taskId: string,
  operatorName: string
): 'deleted' | 'reverted' | null {
  const current = readAll()
  const target = current.find((t) => t.id === taskId)
  if (!target || target.status !== 'escalated_special') return null

  cleanupSpecialGanttItem(target)
  removeNotificationsByCaseIds([target.id])

  if (target.isManualSpecial) {
    writeAll(current.filter((t) => t.id !== target.id))
    void deleteRectifyTasksByReportRemote(target.reportId)
    recordOperationLog({
      module: 'rectify',
      action: '删除手动专项巡检',
      target: target.storeName,
      detail: `${operatorName}已撤销该门店专项巡检`,
      level: 'info'
    })
    void flushCloudSyncNow()
    return 'deleted'
  }

  const nowIso = new Date().toISOString()
  const reverted: PatrolRectifyTask = {
    ...target,
    status: 'pending',
    specialAssignedLaneId: undefined,
    specialAssignedSupervisorName: undefined,
    specialAssignedDate: undefined,
    specialGanttItemId: undefined,
    auditBy: operatorName,
    auditAt: nowIso,
    auditNote: `${operatorName}已取消专项巡检指派`,
    updatedAt: nowIso
  }
  writeAll(current.map((t) => (t.id === reverted.id ? reverted : t)))
  persistTaskRemote(reverted)
  recordOperationLog({
    module: 'rectify',
    action: '取消超期专项指派',
    target: reverted.storeName,
    detail: `${operatorName}已取消该门店专项巡检并清理排班`,
    level: 'info'
  })
  void flushCloudSyncNow()
  return 'reverted'
}

/** 合规稽核确认：超期未整改正式转入「专项应用」（可选同时写入排班甘特图） */
export function auditConfirmEscalateToSpecial(
  reportId: string,
  auditorName: string,
  note?: string,
  schedule?: {
    laneId?: string
    supervisorName?: string
    date?: string
    ganttItemId?: string
  }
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
    specialAssignedLaneId: schedule?.laneId ?? undefined,
    specialAssignedSupervisorName: schedule?.supervisorName ?? undefined,
    specialAssignedDate: schedule?.date ?? undefined,
    specialGanttItemId: schedule?.ganttItemId ?? undefined,
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  markCaseNotificationsRead(updated.id)
  markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
  recordOperationLog({
    module: 'rectify',
    action: schedule?.date ? '超期转专项并排班' : '超期转入专项任务',
    target: updated.storeName,
    detail: schedule?.date
      ? `${schedule.supervisorName ?? ''} · ${schedule.date}`
      : note?.trim() || '放入专项任务卡待排班',
    level: 'warning'
  })
  void flushCloudSyncNow()

  const targetRecipient = schedule?.supervisorName?.trim() || updated.inspectorName
  if (targetRecipient) {
    pushLeadAssignNotification({
      recipientName: targetRecipient,
      kind: 'lead_assign',
      targetPath: schedule?.ganttItemId ? `/dept/quyu` : `/patrol`,
      caseId: updated.id,
      customerTitle: schedule?.date
        ? `${updated.storeName} · 已分配专项巡检（${schedule.date}）`
        : `${updated.storeName} · 已转入专项督办`,
      note: schedule?.date
        ? `${auditorName}已为你安排 ${schedule.date} 的超期整改专项巡检`
        : `稽核（${auditorName}）已确认该门店超期未整改，已放入专项任务卡待排班`,
      assignedBy: auditorName,
      dept: schedule?.ganttItemId ? 'quyu' : 'compliance'
    })
  }
  return updated
}

/** 回写专项巡检排班关联（用于图二「专项任务」卡分配或稽核改派） */
export function assignSpecialTaskSchedule(
  taskId: string,
  schedule: {
    laneId: string
    supervisorName: string
    date: string
    ganttItemId: string
  }
): PatrolRectifyTask | null {
  const list = readAll()
  const task = list.find((t) => t.id === taskId)
  if (!task) return null
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'escalated_special',
    specialAssignedLaneId: schedule.laneId,
    specialAssignedSupervisorName: schedule.supervisorName,
    specialAssignedDate: schedule.date,
    specialGanttItemId: schedule.ganttItemId,
    updatedAt: nowIso
  }
  writeAll(list.map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  recordOperationLog({
    module: 'schedule',
    action: '分配专项巡检排班',
    target: updated.storeName,
    detail: `${schedule.supervisorName} · ${schedule.date}`,
    level: 'info'
  })
  void flushCloudSyncNow()
  return updated
}

/** 当甘特图上的专项巡检排班条被删除或放回时，清空关联使其重新回到「专项任务」卡 */
export function unassignSpecialTaskScheduleByGanttItemId(ganttItemId: string): void {
  if (!ganttItemId) return
  const list = readAll()
  const changedTasks: PatrolRectifyTask[] = []
  const nowIso = new Date().toISOString()
  const next = list.map((t) => {
    if (t.specialGanttItemId !== ganttItemId) return t
    const updated: PatrolRectifyTask = {
      ...t,
      specialAssignedLaneId: undefined,
      specialAssignedSupervisorName: undefined,
      specialAssignedDate: undefined,
      specialGanttItemId: undefined,
      updatedAt: nowIso
    }
    changedTasks.push(updated)
    return updated
  })
  if (changedTasks.length > 0) {
    writeAll(next)
    for (const task of changedTasks) {
      persistTaskRemote(task)
    }
  }
}

/** 稽核确认：暂不转入专项应用（免转/解除超期） */
export function auditDismissOverdueTask(
  reportId: string,
  auditorName: string,
  note?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  cleanupSpecialGanttItem(task)
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'audit_dismissed',
    specialGanttItemId: undefined,
    auditBy: auditorName,
    auditAt: nowIso,
    auditNote: note?.trim() || '稽核评估后暂不转入专项应用',
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  markCaseNotificationsRead(updated.id)
  markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
  maybeScheduleOnlineFollowup(updated)
  recordOperationLog({
    module: 'rectify',
    action: '暂不转专项',
    target: updated.storeName,
    detail: note?.trim() || '稽核评估后暂不转入专项',
    level: 'warning'
  })
  return updated
}

function maybeScheduleOnlineFollowup(task: PatrolRectifyTask): void {
  if (!task.categoryLabel || task.categoryLabel.includes('线下')) {
    scheduleOnlinePatrolAfterOfflineClose({
      sourceReportId: task.reportId,
      storeId: task.storeId,
      storeName: task.storeName,
      region: task.region,
      inspectorName: task.inspectorName,
      inspectorUsername: task.inspectorUsername,
      closedAt: task.reviewedAt || task.auditAt || task.updatedAt
    })
  }
}

/** 生成超期未整改 / 罚款沟通话术 */
export function buildOverdueFineNoticeScript(params: {
  storeName: string
  patrolDate?: string
  overdueLabel: string
  issues: string[]
}): string {
  const issueLines =
    params.issues.length > 0
      ? params.issues.map((item, idx) => `${idx + 1}. ${item}`).join('\n')
      : '1. 请查看巡检报告中的不合规项'
  const dateText = params.patrolDate ? `（巡检日期：${params.patrolDate}）` : ''
  return [
    `【云阿蛮 · 巡检超期提醒】`,
    `${params.storeName}${dateText}线下巡检存在以下未按期整改项，当前${params.overdueLabel}：`,
    issueLines,
    ``,
    `请立即落实整改并回传照片；如仍未整改，将按公司规定执行相应罚款处理。完成整改或处理完毕后请及时回复确认，谢谢配合。`
  ].join('\n')
}

/** 超期未整改门店结案（已补整改 / 已缴罚款）并自动安排 7 天后线上巡检 */
export function completeOverdueRectifyTask(
  reportId: string,
  operatorName: string,
  resolutionType: 'rectified' | 'fined',
  note?: string
): PatrolRectifyTask | null {
  const task = getRectifyTaskByReportId(reportId)
  if (!task) return null
  cleanupSpecialGanttItem(task)
  const nowIso = new Date().toISOString()
  const prefix = resolutionType === 'fined' ? '已缴罚款' : '已补整改'
  const reviewNote = note?.trim() ? `${prefix}：${note.trim()}` : prefix
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'approved',
    specialGanttItemId: undefined,
    reviewedBy: operatorName,
    reviewedAt: nowIso,
    reviewNote,
    ...(task.itemRectifications
      ? {
          itemRectifications: task.itemRectifications.map((entry) => ({
            ...entry,
            status: 'approved' as const,
            reviewedBy: operatorName,
            reviewedAt: nowIso,
            reviewNote
          }))
        }
      : {}),
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  markCaseNotificationsRead(updated.id)
  markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
  recordOperationLog({
    module: 'rectify',
    action: resolutionType === 'fined' ? '超期罚款结案' : '超期补改闭环',
    target: updated.storeName,
    detail: reviewNote,
    level: 'warning'
  })
  maybeScheduleOnlineFollowup(updated)
  void flushCloudSyncNow()
  return updated
}

/** 测试辅助：一键将某份巡检报告的整改任务置为超期未整改，便于立即验证超期转专项流程 */
export function forceOverdueRectifyTaskForTest(
  reportId: string,
  overdueHours = 2,
  fallbackReport?: PatrolReportRecord
): PatrolRectifyTask | null {
  let task = getRectifyTaskByReportId(reportId)
  if (!task && fallbackReport) {
    task = createRectifyTaskForReport(fallbackReport) ?? undefined
  }
  if (!task) return null
  const pastIso = new Date(Date.now() - overdueHours * 60 * 60 * 1000).toISOString()
  const nowIso = new Date().toISOString()
  const updated: PatrolRectifyTask = {
    ...task,
    status: 'pending',
    deadlineAt: pastIso,
    reviewedBy: undefined,
    reviewedAt: undefined,
    reviewNote: undefined,
    auditBy: undefined,
    auditAt: undefined,
    auditNote: undefined,
    specialAssignedLaneId: undefined,
    specialAssignedSupervisorName: undefined,
    specialAssignedDate: undefined,
    specialGanttItemId: undefined,
    ...(task.itemRectifications
      ? {
          itemRectifications: task.itemRectifications.map((entry) => ({
            ...entry,
            status: 'pending' as const,
            deadlineAt: pastIso,
            reviewedBy: undefined,
            reviewedAt: undefined,
            reviewNote: undefined
          }))
        }
      : {}),
    updatedAt: nowIso
  }
  writeAll(readAll().map((t) => (t.id === updated.id ? updated : t)))
  persistTaskRemote(updated)
  return updated
}

/** 督导完成门店线下专项巡检提交新报告后，自动闭环原已转专项的超期整改单并清理甘特图排班 */
export function completeEscalatedSpecialForStore(params: {
  storeId?: string
  storeName: string
  newReportId: string
  inspectorName: string
}): number {
  const nameKey = params.storeName.trim()
  const current = readAll()
  const nowIso = new Date().toISOString()
  let closedCount = 0
  const next = current.map((task) => {
    if (task.status !== 'escalated_special') return task
    if (task.reportId === params.newReportId) return task
    const matchId = Boolean(params.storeId && task.storeId && task.storeId === params.storeId)
    const matchName = Boolean(nameKey && task.storeName.trim() === nameKey)
    if (!matchId && !matchName) return task
    cleanupSpecialGanttItem(task)
    closedCount += 1
    const reviewNote = `已完成专项复检（报告 ${params.newReportId}）`
    const updated: PatrolRectifyTask = {
      ...task,
      status: 'approved',
      specialGanttItemId: undefined,
      reviewedBy: params.inspectorName,
      reviewedAt: nowIso,
      reviewNote,
      ...(task.itemRectifications
        ? {
            itemRectifications: task.itemRectifications.map((entry) => ({
              ...entry,
              status: 'approved' as const,
              reviewedBy: params.inspectorName,
              reviewedAt: nowIso,
              reviewNote
            }))
          }
        : {}),
      updatedAt: nowIso
    }
    persistTaskRemote(updated)
    markCaseNotificationsRead(updated.id)
    markPatrolMailsProcessed([`patrol-alert-${updated.reportId}`])
    return updated
  })
  if (closedCount > 0) {
    writeAll(next)
  }
  return closedCount
}

/** 级联删除某份巡检报告对应的整改任务与关联通知 */
export function deleteRectifyTasksByReportId(
  reportId: string,
  options?: { skipRemote?: boolean }
): void {
  const current = readAll()
  const removedIds: string[] = []
  const next = current.filter((t) => {
    if (t.reportId === reportId) {
      cleanupSpecialGanttItem(t)
      removedIds.push(t.id)
      return false
    }
    return true
  })
  if (next.length !== current.length) {
    writeAll(next)
  }
  if (!options?.skipRemote) {
    void deleteRectifyTasksByReportRemote(reportId)
  }
  removeNotificationsByCaseIds([reportId, ...removedIds])
}

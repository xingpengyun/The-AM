import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  formatDeadlineCountdown,
  formatRectifyHoursSummary,
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import {
  PATROL_CATEGORY_BY_KEY,
  isSelfCheckReport,
  normalizeStoreNameForMatch,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { useTrainingExamStore, type ExamAssignment, type ExamSubmission } from '@/data/training-exam'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

const INBOX_READ_KEY = 'aman:mobile-inbox-read:v1'
const INBOX_ARCHIVED_KEY = 'aman:mobile-inbox-archived:v1'
const HANDLED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000
const MAX_HANDLED_DISPLAY = 20
const MAX_ARCHIVED_IDS = 200

export interface InboxMessageItem {
  id: string
  kind: 'exam' | 'rectify' | 'report'
  categoryLabel: string
  title: string
  storeName: string
  sender: string
  timeLabel: string
  score?: number
  summary: string
  issues: string[]
  opportunities?: string
  deadline?: string
  rectifyStatusLabel?: string
  rectifyStatusTone?: 'amber' | 'blue' | 'rose' | 'emerald'
  reportId?: string
  examAssignmentId?: string
}

function formatShortTimeLabel(raw: string): string {
  const m = raw.match(/(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}:\d{2})/)
  if (m) return `${m[2]}-${m[3]} ${m[4]}`
  const d = raw.match(/(\d{4})[-/](\d{2})[-/](\d{2})/)
  if (d) return `${d[2]}-${d[3]}`
  return raw
}

function readIdSet(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeIdSet(key: string, ids: string[], maxLen = 200): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids.slice(-maxLen)))
  } catch {
    /* ignore */
  }
}

export function isInboxMessageHandled(
  item: InboxMessageItem,
  workflowByReportId: Map<string, PatrolRectifyTask>,
  examSubmissions: ExamSubmission[],
  readIds: string[],
  nowMs = Date.now()
): boolean {
  if (item.kind === 'rectify') {
    const wf = item.reportId ? workflowByReportId.get(item.reportId) : undefined
    if (!wf) return false
    const eff = getEffectiveRectifyStatus(wf)
    return eff === 'approved' || eff === 'audit_dismissed'
  }
  if (item.kind === 'exam') {
    return Boolean(
      item.examAssignmentId &&
        examSubmissions.find((s) => s.assignmentId === item.examAssignmentId)?.passed
    )
  }
  if (readIds.includes(item.id)) return true
  const ts = Date.parse(item.timeLabel.replace(' ', 'T'))
  if (Number.isFinite(ts) && nowMs - ts >= HANDLED_RETENTION_MS) return true
  return false
}

function buildMessages(
  reports: PatrolReportRecord[],
  assignments: ExamAssignment[],
  workflowByReportId: Map<string, PatrolRectifyTask>,
  storeFilter?: string
): InboxMessageItem[] {
  const examMessages: InboxMessageItem[] = assignments
    .filter((a) => {
      if (a.targetStores.length === 0) return true
      if (!storeFilter) return true
      return a.targetStores.includes(storeFilter)
    })
    .map((a) => ({
      id: `exam-push-${a.id}`,
      kind: 'exam',
      categoryLabel: '结业考试',
      title: `结业考核通知：${a.title}`,
      storeName: storeFilter || (a.targetStores.length > 0 ? a.targetStores.join('、') : '全部门店'),
      sender: a.createdBy || '总部培训部',
      timeLabel: a.createdAt,
      summary: `共 ${a.questionIds.length} 道题，限时 ${a.durationMinutes} 分钟，${a.passScore} 分及格。开考后禁止返回或切屏，请前往「待考核」区域完成考试。`,
      issues: [],
      deadline: a.deadline,
      examAssignmentId: a.id
    }))

  /* 门店收件箱仅展示与门店直接相关的线下/线上巡检（排除自检与内部开店筹备） */
  const storeFacing = reports.filter(
    (rep) => !isSelfCheckReport(rep) && (rep.category === 'offline' || rep.category === 'online')
  )
  const session = getSession()
  const normStoreFilter = normalizeStoreNameForMatch(storeFilter)
  const scoped = normStoreFilter
    ? storeFacing.filter((rep) => normalizeStoreNameForMatch(rep.storeName) === normStoreFilter)
    : session?.role === 'admin'
      ? storeFacing
      : []

  const passingScore = getPatrolPassingScore()
  const patrolMessages: InboxMessageItem[] =
    scoped.length === 0
      ? []
      : scoped.slice(0, 30).map((rep) => {
          const failedList = (rep.checklist ?? []).filter(
            (item) => !item.passed && !item.notApplicable
          )
          const failedItems = failedList.map((item) => {
            const hourTag =
              typeof item.rectifyHours === 'number'
                ? item.rectifyHours <= 0
                  ? ' · 立即整改'
                  : ` · 限${item.rectifyHours}h`
                : ''
            const base = item.note ? `${item.title}（${item.note}）` : item.title
            return `${base}${hourTag}`
          })
          const issueLines =
            failedItems.length > 0
              ? failedItems
              : rep.issues
                ? rep.issues
                    .split(/[\n；;]+/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                : []
          const wf = workflowByReportId.get(rep.id)
          const needsRectify =
            issueLines.length > 0 ||
            (typeof rep.score === 'number' && rep.score < passingScore) ||
            Boolean(wf)
          const catMeta = PATROL_CATEGORY_BY_KEY[rep.category]
          const itemHours = failedList
            .map((c) => c.rectifyHours)
            .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 0)
          const hoursForSummary =
            wf?.itemRectifications && wf.itemRectifications.length > 0
              ? wf.itemRectifications.map((e) => e.rectifyHours)
              : itemHours
          const summaryHoursText = formatRectifyHoursSummary(hoursForSummary)
          const hasMixed = new Set(hoursForSummary.filter((h) => typeof h === 'number' && Number.isFinite(h) && h >= 0)).size > 1
          const effStatus = wf ? getEffectiveRectifyStatus(wf) : 'pending'
          const countdown = wf ? formatDeadlineCountdown(wf.deadlineAt) : null
          const deadlineText = needsRectify
            ? countdown
              ? `${summaryHoursText} · ${hasMixed ? '最近' : ''}${countdown.label}`
              : summaryHoursText
            : undefined
          let rectifyStatusLabel: string | undefined
          let rectifyStatusTone: InboxMessageItem['rectifyStatusTone']
          if (needsRectify && wf) {
            if (effStatus === 'approved') {
              rectifyStatusLabel = '已整改完成'
              rectifyStatusTone = 'emerald'
            } else if (effStatus === 'submitted') {
              rectifyStatusLabel = '待督导确认'
              rectifyStatusTone = 'blue'
            } else if (effStatus === 'overdue_pending_audit' || effStatus === 'escalated_special') {
              rectifyStatusLabel = countdown?.label ?? '已超期'
              rectifyStatusTone = 'rose'
            } else {
              rectifyStatusLabel = countdown?.label
              rectifyStatusTone = 'amber'
            }
          }

          return {
            id: `patrol-${rep.id}`,
            reportId: rep.id,
            kind: needsRectify ? 'rectify' : 'report',
            categoryLabel: needsRectify
              ? effStatus === 'approved'
                ? '已整改'
                : '待整改'
              : catMeta?.moduleLabel ?? '线下巡检',
            title: needsRectify
              ? `${catMeta?.moduleLabel ?? '线下巡检'}整改通知（${Math.max(issueLines.length, 1)} 项）`
              : `${catMeta?.moduleLabel ?? '线下巡检'}报告 · ${rep.patrolDate}`,
            storeName: rep.storeName,
            sender: `督导 · ${rep.inspectorName}`,
            timeLabel: rep.submittedAt || rep.patrolDate,
            score: rep.score,
            summary: rep.summary || '督导已完成本次巡检，请查看详情并前往整改区落实。',
            issues: issueLines,
            opportunities: rep.opportunities || undefined,
            deadline: deadlineText,
            rectifyStatusLabel,
            rectifyStatusTone
          }
        })

  return [...examMessages, ...patrolMessages]
}

export function useMobileInboxUnreadCount(storeName?: string): number {
  const reports = usePatrolReports()
  const examState = useTrainingExamStore()
  const workflowTasks = usePatrolRectifyTasks()
  const workflowByReportId = useMemo(
    () => new Map<string, PatrolRectifyTask>(workflowTasks.map((t) => [t.reportId, t])),
    [workflowTasks]
  )
  const messages = useMemo(
    () => buildMessages(reports, examState.assignments, workflowByReportId, storeName),
    [reports, examState.assignments, workflowByReportId, storeName]
  )
  const readIds = readIdSet(INBOX_READ_KEY)
  const archivedIds = readIdSet(INBOX_ARCHIVED_KEY)
  return messages.filter(
    (m) =>
      !archivedIds.includes(m.id) &&
      !isInboxMessageHandled(m, workflowByReportId, examState.submissions, readIds)
  ).length
}

interface MobileInboxViewProps {
  storeName?: string
  onBack: () => void
  onJumpToExam: () => void
  onJumpToRectify: (taskId: string) => void
  onReadChange?: () => void
}

export default function MobileInboxView({
  storeName,
  onBack,
  onJumpToExam,
  onJumpToRectify,
  onReadChange
}: MobileInboxViewProps) {
  const reports = usePatrolReports()
  const examState = useTrainingExamStore()
  const workflowTasks = usePatrolRectifyTasks()
  const workflowByReportId = useMemo(
    () => new Map<string, PatrolRectifyTask>(workflowTasks.map((t) => [t.reportId, t])),
    [workflowTasks]
  )

  const messages = useMemo(
    () => buildMessages(reports, examState.assignments, workflowByReportId, storeName),
    [reports, examState.assignments, workflowByReportId, storeName]
  )
  const [filter, setFilter] = useState<'pending' | 'handled'>('pending')
  const [readIds, setReadIds] = useState<string[]>(() => readIdSet(INBOX_READ_KEY))
  const [archivedIds, setArchivedIds] = useState<string[]>(() => readIdSet(INBOX_ARCHIVED_KEY))
  const [selectedId, setSelectedId] = useState<string | null>(null)

  function getExamSubmission(assignmentId?: string) {
    if (!assignmentId) return null
    return examState.submissions.find((s) => s.assignmentId === assignmentId) ?? null
  }

  const visibleMessages = useMemo(
    () => messages.filter((m) => !archivedIds.includes(m.id)),
    [messages, archivedIds]
  )

  const pendingItems = useMemo(
    () =>
      visibleMessages.filter(
        (m) => !isInboxMessageHandled(m, workflowByReportId, examState.submissions, readIds)
      ),
    [visibleMessages, workflowByReportId, examState.submissions, readIds]
  )

  const handledItems = useMemo(() => {
    const cutoffMs = Date.now() - HANDLED_RETENTION_MS
    return visibleMessages
      .filter((m) => {
        if (!isInboxMessageHandled(m, workflowByReportId, examState.submissions, readIds)) {
          return false
        }
        const ts = Date.parse(m.timeLabel.replace(' ', 'T'))
        return Number.isNaN(ts) || ts >= cutoffMs
      })
      .slice(0, MAX_HANDLED_DISPLAY)
  }, [visibleMessages, workflowByReportId, examState.submissions, readIds])

  const pendingCount = pendingItems.length
  const handledCount = handledItems.length

  const filtered = filter === 'handled' ? handledItems : pendingItems

  const selected = useMemo(
    () => messages.find((m) => m.id === selectedId) ?? null,
    [messages, selectedId]
  )

  const unreadPendingCount = pendingItems.filter((m) => !readIds.includes(m.id)).length

  function markRead(id: string): void {
    if (readIds.includes(id)) return
    const next = [...readIds, id].slice(-MAX_ARCHIVED_IDS)
    setReadIds(next)
    writeIdSet(INBOX_READ_KEY, next, MAX_ARCHIVED_IDS)
    onReadChange?.()
  }

  function markAllRead(): void {
    const next = Array.from(new Set([...readIds, ...pendingItems.map((m) => m.id)])).slice(
      -MAX_ARCHIVED_IDS
    )
    setReadIds(next)
    writeIdSet(INBOX_READ_KEY, next, MAX_ARCHIVED_IDS)
    onReadChange?.()
    toast('已全部标为已读', 'success')
  }

  function clearHandled(): void {
    if (handledItems.length === 0) return
    const nextArchived = Array.from(
      new Set([...archivedIds, ...handledItems.map((m) => m.id)])
    ).slice(-MAX_ARCHIVED_IDS)
    setArchivedIds(nextArchived)
    writeIdSet(INBOX_ARCHIVED_KEY, nextArchived, MAX_ARCHIVED_IDS)
    onReadChange?.()
    toast('已清空已处理记录', 'success')
  }

  if (selected) {
    const examSub = selected.kind === 'exam' ? getExamSubmission(selected.examAssignmentId) : null
    const selectedWf = selected.reportId ? workflowByReportId.get(selected.reportId) : undefined
    const selectedEffStatus = selectedWf ? getEffectiveRectifyStatus(selectedWf) : 'pending'

    return (
      <div className="space-y-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
            aria-label="返回收件箱"
          >
            <Ico name="chevron-left" size={16} />
          </button>
          <h2 className="truncate text-[16.5px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
            通知详情
          </h2>
          <span className="h-10 w-10 shrink-0" />
        </div>

        <div className="space-y-3.5 rounded-[22px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                selected.kind === 'rectify'
                  ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                  : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]'
              }`}
            >
              {selected.categoryLabel}
            </span>
            <span className="text-[11px] tabular-nums text-[#6E6A7C] dark:text-white/50">
              {selected.timeLabel}
            </span>
          </div>

          <div>
            <h3 className="text-[16px] font-bold leading-snug text-[#24252C] dark:text-white">
              {selected.title}
            </h3>
            <p className="mt-1 text-[12px] text-[#6E6A7C] dark:text-white/55">
              {selected.storeName} · {selected.sender}
            </p>
          </div>

          {typeof selected.score === 'number' ? (
            <div className="flex items-center justify-between rounded-2xl bg-[#F5F3FF] px-3.5 py-2.5 dark:bg-white/[0.05]">
              <span className="text-[12px] font-medium text-[#6E6A7C] dark:text-white/65">
                本次巡检评分
              </span>
              <span className="text-[18px] font-bold tabular-nums text-[#5F33E1] dark:text-[#C4B5FD]">
                {selected.score} 分
              </span>
            </div>
          ) : null}

          <div className="space-y-1">
            <p className="text-[11.5px] font-semibold text-[#6E6A7C] dark:text-white/55">
              通知内容
            </p>
            <p className="text-[13px] leading-relaxed text-[#24252C] dark:text-white/90">
              {selected.summary}
            </p>
          </div>

          {selected.issues.length > 0 ? (
            <div className="space-y-2 rounded-2xl bg-[#FFF1F2] p-3.5 dark:bg-[#E11D48]/12">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[#BE123C] dark:text-[#FDA4AF]">
                  要求整改项
                </span>
                {selected.deadline ? (
                  <span className="text-[11px] font-semibold text-[#E11D48] dark:text-[#FDA4AF]">
                    限期 {selected.deadline}
                  </span>
                ) : null}
              </div>
              <ol className="list-decimal space-y-1.5 pl-4 text-[12.5px] leading-relaxed text-[#24252C] dark:text-white/90">
                {selected.issues.map((issue, idx) => (
                  <li key={`${selected.id}-issue-${idx}`}>{issue}</li>
                ))}
              </ol>
            </div>
          ) : null}

          {selected.opportunities ? (
            <div className="space-y-1 rounded-2xl bg-[#F4F4F5] p-3 dark:bg-white/[0.05]">
              <p className="text-[11.5px] font-semibold text-[#6E6A7C] dark:text-white/55">
                优化建议
              </p>
              <p className="text-[12.5px] leading-relaxed text-[#24252C] dark:text-white/85">
                {selected.opportunities}
              </p>
            </div>
          ) : null}

          {/* 邮箱内禁止直接操作，仅提供跳转至对应业务操作区的入口 */}
          {selected.kind === 'exam' ? (
            <button
              type="button"
              onClick={onJumpToExam}
              className="w-full rounded-[14px] bg-[#5F33E1] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(95,51,225,0.45)] transition active:scale-[0.985]"
            >
              {examSub ? '前往待考核查看结果' : '前往待考核参加考试'}
            </button>
          ) : selected.reportId ? (
            <button
              type="button"
              onClick={() => onJumpToRectify(selected.reportId!)}
              className="w-full rounded-[14px] bg-[#5F33E1] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(95,51,225,0.45)] transition active:scale-[0.985]"
            >
              {selected.kind === 'rectify'
                ? selectedEffStatus === 'approved'
                  ? '查看巡检报告与整改记录'
                  : '前往巡检报告处理整改'
                : '查看完整巡检报告'}
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 pt-1 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
          aria-label="返回首页"
        >
          <Ico name="chevron-left" size={16} />
        </button>
        <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
          收件箱
        </h2>
        {filter === 'pending' ? (
          <button
            type="button"
            disabled={unreadPendingCount === 0}
            onClick={markAllRead}
            className="shrink-0 text-[12px] font-semibold text-[#5F33E1] disabled:opacity-35 dark:text-[#C4B5FD]"
          >
            全部已读
          </button>
        ) : (
          <button
            type="button"
            disabled={handledCount === 0}
            onClick={clearHandled}
            className="shrink-0 text-[12px] font-semibold text-[#6E6A7C] disabled:opacity-35 dark:text-white/60"
          >
            清空已处理
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="消息处理状态"
        className="grid grid-cols-2 gap-1 rounded-[14px] bg-[#EDE8FF]/70 p-1 dark:bg-[#1A1A1D]"
      >
        {(
          [
            { key: 'pending', label: `未处理 (${pendingCount})` },
            { key: 'handled', label: `已处理 (${handledCount})` }
          ] as const
        ).map((tab) => {
          const active = filter === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.key)}
              className={`min-h-[38px] rounded-[11px] text-[13px] font-semibold transition-all active:scale-[0.985] ${
                active
                  ? 'bg-[#5F33E1] text-white shadow-[0_4px_12px_-4px_rgba(95,51,225,0.45)]'
                  : 'text-[#6E6A7C] dark:text-white/60'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
          {filter === 'pending' ? '暂无未处理消息' : '暂无已处理消息'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isHandled = filter === 'handled'
            const isUnread = !isHandled && !readIds.includes(item.id)
            const examSub = item.kind === 'exam' ? getExamSubmission(item.examAssignmentId) : null
            const isApprovedRectify = item.kind === 'rectify' && item.rectifyStatusTone === 'emerald'
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  markRead(item.id)
                  setSelectedId(item.id)
                }}
                className="w-full space-y-2 rounded-[18px] bg-white p-4 text-left shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] transition-transform duration-150 active:scale-[0.985] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                        isApprovedRectify
                          ? 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                          : item.kind === 'rectify'
                            ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                            : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]'
                      }`}
                    >
                      {item.categoryLabel}
                    </span>
                    {isUnread ? (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-[#F43F5E] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        未读
                      </span>
                    ) : null}
                    {examSub ? (
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          examSub.passed
                            ? 'bg-[#E5F7F0] text-[#059669]'
                            : 'bg-[#FFE4E6] text-[#E11D48]'
                        }`}
                      >
                        {examSub.status === 'cheated'
                          ? '切屏失败'
                          : examSub.passed
                            ? '已通过'
                            : '未及格'}
                      </span>
                    ) : null}
                    {item.rectifyStatusLabel && !isApprovedRectify ? (
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          item.rectifyStatusTone === 'blue'
                            ? 'bg-[#EEF2FF] text-[#4F46E5] dark:bg-[#637BFF]/20 dark:text-[#9BB0FF]'
                            : item.rectifyStatusTone === 'rose'
                              ? 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                              : 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#F59E0B]/20 dark:text-[#FCD34D]'
                        }`}
                      >
                        {item.rectifyStatusLabel}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[10.5px] tabular-nums text-[#6E6A7C] dark:text-white/45">
                    {formatShortTimeLabel(item.timeLabel)}
                  </span>
                </div>

                <p className="text-[14px] font-semibold leading-snug text-[#24252C] dark:text-white">
                  {item.title}
                </p>

                <p className="line-clamp-2 text-[12px] leading-relaxed text-[#6E6A7C] dark:text-white/55">
                  {item.summary}
                </p>

                <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#6E6A7C] dark:text-white/45">
                  <span className="truncate">
                    {item.storeName} · {item.sender}
                  </span>
                  {typeof item.score === 'number' ? (
                    <span className="shrink-0 font-bold tabular-nums text-[#5F33E1] dark:text-[#C4B5FD]">
                      {item.score} 分
                    </span>
                  ) : null}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

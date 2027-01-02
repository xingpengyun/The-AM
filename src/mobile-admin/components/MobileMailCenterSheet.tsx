import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isSelfCheckHasIssue } from '@/components/patrol/ComplianceSelfCheckBoard'
import {
  canViewAllLocationReviews,
  useLocationReviews,
  type LocationReviewItem
} from '@/data/location-reviews'
import {
  clearProcessedNotificationsForSession,
  deleteNotification,
  deletePatrolMails,
  markAllNotificationsReadForSession,
  markCaseNotificationsRead,
  markNotificationRead,
  markPatrolMailsProcessed,
  notificationTargetUrl,
  useNotificationsFor,
  usePatrolMailState,
  type AppNotification
} from '@/data/notifications'
import {
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks
} from '@/data/patrol-rectify'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { isSelfCheckReport, usePatrolAccessScope, usePatrolReports } from '@/data/patrol-reports'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { type Session } from '@/utils/auth'

/** 供移动端首页铃铛复用的未处理巡检/自检预警数量，确保与邮件中心完全一致 */
export function useMobilePatrolAlertCount(): number {
  const patrolReports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()
  const patrolScope = usePatrolAccessScope()
  const patrolMailState = usePatrolMailState()

  return useMemo(() => {
    if (patrolScope.level === 'none') return 0
    const rectifyByReportId = new Map(rectifyTasks.map((t) => [t.reportId, t]))
    const deletedPatrolSet = new Set(patrolMailState.deletedIds)
    const passingScore = getPatrolPassingScore()
    let patrolCount = 0
    let selfCheckCount = 0
    let pending = 0
    for (const rep of patrolReports) {
      const isSelf = isSelfCheckReport(rep)
      if (isSelf && !patrolScope.canSeeSelfCheck) continue
      if (isSelf && selfCheckCount >= 40) continue
      if (!isSelf && patrolCount >= 80) continue
      const matched = isSelf ? patrolScope.matchesSelfCheck(rep) : patrolScope.matchesReport(rep)
      if (!matched) continue
      const failedCount = (rep.checklist ?? []).filter(
        (item) =>
          !item.notApplicable &&
          (!item.passed || (item.selectedScore !== undefined && item.selectedScore < 0))
      ).length
      const hasAlert = isSelf
        ? isSelfCheckHasIssue(rep)
        : failedCount > 0 ||
          Boolean(rep.issues?.trim()) ||
          (typeof rep.score === 'number' && rep.score < passingScore)
      if (!hasAlert) continue
      const pid = `${isSelf ? 'selfcheck' : 'patrol'}-alert-${rep.id}`
      if (deletedPatrolSet.has(pid)) continue
      if (isSelf) selfCheckCount += 1
      else patrolCount += 1
      const wf = rectifyByReportId.get(rep.id)
      const eff = wf ? getEffectiveRectifyStatus(wf) : null
      const autoClosed = isSelf
        ? Boolean(rep.supervisorConfirmedAt)
        : eff === 'approved' || eff === 'audit_dismissed'
      /* 线下/线上巡检只要门店尚未整改闭环，必须持续保留在未处理中 */
      const isProcessed = isSelf
        ? autoClosed || Boolean(patrolMailState.processedAt[pid])
        : autoClosed
      if (!isProcessed) {
        pending += 1
      }
    }
    return pending
  }, [patrolReports, rectifyTasks, patrolScope, patrolMailState])
}
import MobileBottomSheet from './MobileBottomSheet'

function formatShortTime(raw: string): string {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw.slice(5, 16)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function extractLocationId(n: AppNotification): string {
  if (n.targetPath) {
    const m = n.targetPath.match(/[?&]locationId=([^&]+)/)
    if (m?.[1]) {
      try {
        return decodeURIComponent(m[1])
      } catch {
        return m[1]
      }
    }
  }
  return n.caseId || ''
}

export function isLocationReviewNotification(n: AppNotification): boolean {
  if (n.targetPath?.includes('locationId=')) return true
  if (n.caseId?.startsWith('loc-')) return true
  const note = n.note ?? ''
  return note.includes('推荐') && note.includes('点位')
}

export function resolveLocationReviewForNotification(
  n: AppNotification,
  reviews: LocationReviewItem[]
): LocationReviewItem | undefined {
  const locId = extractLocationId(n)
  if (reviews.length > 0) {
    const byId = reviews.find((r) => r.id === locId || r.id === n.caseId)
    if (byId) return byId
    const title = n.customerTitle?.trim()
    if (title && isLocationReviewNotification(n)) {
      const byName = reviews.find((r) => r.mallName.trim() === title)
      if (byName) return byName
    }
  }

  /* 即使跨端尚未同步到 location-reviews 详情记录，也兜底构造点位对象，保证直接弹出填写留言不跳转 */
  if (!isLocationReviewNotification(n)) return undefined
  return {
    id: locId || n.caseId || `loc-${n.id}`,
    mallName: n.customerTitle?.trim() || '推荐选址点位',
    address: n.note?.trim() || n.customerTitle?.trim() || '',
    province: '',
    city: '',
    lng: 121.473701,
    lat: 31.230416,
    submitter: n.assignedBy || '招商中心',
    supervisor: n.recipientName || '',
    remark: n.note,
    status: 'pending',
    comments: [],
    createdAt: n.createdAt,
    updatedAt: n.createdAt
  }
}

interface MobileMailRow {
  id: string
  source: 'notification' | 'location' | 'patrol'
  title: string
  summary: string
  sender: string
  timeIso: string
  timeLabel: string
  processed: boolean
  tag: string
  targetUrl: string
  locationReview?: LocationReviewItem
}

interface MobileMailCenterSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Session | null
  onOpenLocationReview: (review: LocationReviewItem, notificationId?: string) => void
}

export default function MobileMailCenterSheet({
  open,
  onOpenChange,
  session,
  onOpenLocationReview
}: MobileMailCenterSheetProps) {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const [statusTab, setStatusTab] = useState<'pending' | 'processed'>('pending')

  const { all: myNotices } = useNotificationsFor(session)
  const patrolMailState = usePatrolMailState()
  const locationReviews = useLocationReviews()
  const patrolReports = usePatrolReports()
  const patrolRectifyTasks = usePatrolRectifyTasks()
  const patrolScope = usePatrolAccessScope()
  const rectifyByReportId = useMemo(
    () => new Map(patrolRectifyTasks.map((t) => [t.reportId, t])),
    [patrolRectifyTasks]
  )

  const { pendingItems, processedItems } = useMemo(() => {
    const list: MobileMailRow[] = []
    const seenReviewIds = new Set<string>()
    const deletedPatrolSet = new Set(patrolMailState.deletedIds)

    for (const n of myNotices) {
      const linkedReview = resolveLocationReviewForNotification(n, locationReviews)
      if (linkedReview) seenReviewIds.add(linkedReview.id)

      list.push({
        id: n.id,
        source: 'notification',
        title: linkedReview?.mallName || n.customerTitle || '新消息通知',
        summary:
          n.note ||
          (linkedReview
            ? [linkedReview.province, linkedReview.city, linkedReview.address]
                .filter(Boolean)
                .join(' · ')
            : `来自 ${n.assignedBy}`),
        sender: n.assignedBy,
        timeIso: n.createdAt,
        timeLabel: formatShortTime(n.createdAt),
        processed: n.read,
        tag: linkedReview
          ? linkedReview.status === 'pending'
            ? '选址审核'
            : '选址留言'
          : n.kind === 'handover_review'
            ? '待审核'
            : n.kind === 'handover_rejected'
              ? '已驳回'
              : n.kind === 'kefu_handoff'
                ? '交接'
                : n.kind === 'store_assigned'
                  ? '门店'
                  : n.kind === 'schedule_assigned'
                    ? '排班'
                    : '通知',
        targetUrl: notificationTargetUrl(n),
        locationReview: linkedReview
      })
    }

    if (session) {
      const myName = session.displayName.trim()
      const canSeeAll = canViewAllLocationReviews(session)
      for (const rev of locationReviews) {
        if (seenReviewIds.has(rev.id)) continue
        const isMine = canSeeAll || (myName && rev.supervisor.trim() === myName)
        if (!isMine || rev.status !== 'pending') continue
        seenReviewIds.add(rev.id)
        list.push({
          id: `loc-review-${rev.id}`,
          source: 'location',
          title: rev.mallName,
          summary: [rev.province, rev.city, rev.address].filter(Boolean).join(' · '),
          sender: rev.submitter,
          timeIso: rev.createdAt,
          timeLabel: formatShortTime(rev.createdAt),
          processed: false,
          tag: '选址审核',
          targetUrl: `/dept/quyu?locationId=${encodeURIComponent(rev.id)}`,
          locationReview: rev
        })
      }
    }

    const canSeePatrolAlerts = patrolScope.level !== 'none'
    const passingScore = getPatrolPassingScore()

    if (canSeePatrolAlerts) {
      let patrolAlertAdded = 0
      let selfCheckAlertAdded = 0
      for (const rep of patrolReports) {
        const isSelf = isSelfCheckReport(rep)
        /* 合规管理部不需要接收门店自检/周清异常推送 */
        if (isSelf && !patrolScope.canSeeSelfCheck) continue
        if (isSelf && selfCheckAlertAdded >= 40) continue
        if (!isSelf && patrolAlertAdded >= 80) continue
        const matched = isSelf ? patrolScope.matchesSelfCheck(rep) : patrolScope.matchesReport(rep)
        if (!matched) continue
        const failedCount = (rep.checklist ?? []).filter(
          (item) =>
            !item.notApplicable &&
            (!item.passed || (item.selectedScore !== undefined && item.selectedScore < 0))
        ).length
        const hasAlert = isSelf
          ? isSelfCheckHasIssue(rep)
          : failedCount > 0 ||
            Boolean(rep.issues?.trim()) ||
            (typeof rep.score === 'number' && rep.score < passingScore)
        if (!hasAlert) continue
        const pid = `${isSelf ? 'selfcheck' : 'patrol'}-alert-${rep.id}`
        if (deletedPatrolSet.has(pid)) continue
        const timeIso = rep.submittedAt || rep.patrolDate
        const shiftLabel = rep.selfCheckShift === 'close' ? '周清' : '自检表'
        const wf = rectifyByReportId.get(rep.id)
        const eff = wf ? getEffectiveRectifyStatus(wf) : null
        const autoClosed = isSelf
          ? Boolean(rep.supervisorConfirmedAt)
          : eff === 'approved' || eff === 'audit_dismissed'
        if (isSelf) selfCheckAlertAdded += 1
        else patrolAlertAdded += 1
        const tabParam = isSelf ? 'selfcheck' : 'patrol'
        const targetUrl = `/m-admin/list?tab=${tabParam}&q=${encodeURIComponent(rep.storeName)}&reportId=${encodeURIComponent(rep.id)}`
        list.push({
          id: pid,
          source: 'patrol',
          title: isSelf
            ? `${rep.storeName} · ${shiftLabel}异常`
            : `${rep.storeName} · 巡检待整改`,
          summary:
            rep.issues?.trim() ||
            `发现 ${Math.max(failedCount, 1)} 项${isSelf ? '自检异常' : '不合规扣分'}${!isSelf && typeof rep.score === 'number' ? `（${rep.score} 分）` : ''}`,
          sender: isSelf ? `门店自检 · ${rep.inspectorName || rep.storeName}` : `督导 · ${rep.inspectorName}`,
          timeIso,
          timeLabel: formatShortTime(timeIso),
          /* 线下/线上巡检只要门店未整改通过/核销，绝不因点开查看而提前归入「已处理」 */
          processed: isSelf ? Boolean(patrolMailState.processedAt[pid]) || autoClosed : autoClosed,
          tag: isSelf ? '自检异常' : '待整改',
          targetUrl
        })
      }
    }

    const sorted = list.sort((a, b) => b.timeIso.localeCompare(a.timeIso))
    const cutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000
    const processedRecent = sorted
      .filter((i) => {
        if (!i.processed) return false
        const ts = Date.parse(i.timeIso.replace(' ', 'T'))
        return Number.isNaN(ts) || ts >= cutoffMs
      })
      .slice(0, 30)
    return {
      pendingItems: sorted.filter((i) => !i.processed),
      processedItems: processedRecent
    }
  }, [myNotices, locationReviews, patrolReports, patrolMailState, patrolScope, rectifyByReportId, session])

  const activeList = statusTab === 'pending' ? pendingItems : processedItems

  function handleOpenItem(item: MobileMailRow): void {
    if (!item.processed) {
      if (item.source === 'notification') {
        markNotificationRead(item.id)
      } else if (item.source === 'location' && item.locationReview) {
        markCaseNotificationsRead(item.locationReview.id)
      } else if (item.source === 'patrol' && item.id.startsWith('selfcheck-alert-')) {
        markPatrolMailsProcessed([item.id])
      }
      /* 巡检待整改预警（patrol-alert-*）在门店未整改闭环前不标记为已处理 */
    }

    onOpenChange(false)

    if (item.locationReview) {
      onOpenLocationReview(
        item.locationReview,
        item.source === 'notification' ? item.id : undefined
      )
      return
    }

    /* 移动端邮件统一留在移动原生「待办」页，并携带 reportId 自动弹出整改详情抽屉 */
    let destUrl = item.targetUrl
    if (destUrl.startsWith('/dept/quyu?stage=patrol_reports') || destUrl.startsWith('/dept/compliance')) {
      const storeMatch = destUrl.match(/[?&]store=([^&]+)/)
      const reportMatch = destUrl.match(/[?&]reportId=([^&]+)/)
      const qs = new URLSearchParams({ tab: 'patrol' })
      if (storeMatch?.[1]) qs.set('q', decodeURIComponent(storeMatch[1]))
      if (reportMatch?.[1]) qs.set('reportId', decodeURIComponent(reportMatch[1]))
      destUrl = `/m-admin/list?${qs.toString()}`
    }
    const sep = destUrl.includes('?') ? '&' : '?'
    navigate(`${destUrl}${sep}_focus=${Date.now()}`)
  }

  function handleDeleteProcessedItem(item: MobileMailRow): void {
    if (item.source === 'notification') {
      deleteNotification(item.id)
    } else if (item.source === 'patrol') {
      deletePatrolMails([item.id])
    }
  }

  function handleHeaderAction(): void {
    if (statusTab === 'pending') {
      markAllNotificationsReadForSession(session)
      markPatrolMailsProcessed(
        pendingItems.filter((i) => i.source === 'patrol').map((i) => i.id)
      )
      toast('已全部标为已处理', 'success')
    } else {
      clearProcessedNotificationsForSession(session)
      deletePatrolMails(
        processedItems.filter((i) => i.source === 'patrol').map((i) => i.id)
      )
      toast('已清空已处理邮件', 'success')
    }
  }

  return (
    <MobileBottomSheet open={open} onOpenChange={onOpenChange} title="邮件通知">
      <div className="space-y-3 pb-2">
        {/* 双栏切换：未处理 / 已处理 */}
        <div className="flex items-center justify-between gap-3">
          <div
            className={cn(
              'relative grid flex-1 grid-cols-2 rounded-xl p-1',
              isDark ? 'bg-[#242428]' : 'bg-[#EBECEF]'
            )}
          >
            <span
              aria-hidden="true"
              style={{
                width: 'calc((100% - 8px) / 2)',
                transform: `translate3d(${statusTab === 'processed' ? '100%' : '0%'}, 0, 0)`
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-[var(--primary)] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
            {(
              [
                { key: 'pending', label: '未处理', count: pendingItems.length },
                { key: 'processed', label: '已处理', count: processedItems.length }
              ] as const
            ).map((tab) => {
              const active = statusTab === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusTab(tab.key)}
                  className={cn(
                    'relative z-10 rounded-lg py-2 text-center text-[13px] font-semibold transition-colors',
                    active
                      ? 'text-[var(--primary-foreground)]'
                      : isDark
                        ? 'text-white/65'
                        : 'text-[#52525B]'
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {tab.label}
                    {tab.count > 0 ? (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums',
                          active
                            ? 'bg-white/22 text-white'
                            : tab.key === 'pending'
                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                              : isDark
                                ? 'bg-white/10 text-white/65'
                                : 'bg-black/[0.06] text-[#52525B]'
                        )}
                      >
                        {tab.count > 99 ? '99+' : tab.count}
                      </span>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </div>

          {activeList.length > 0 ? (
            <button
              type="button"
              onClick={handleHeaderAction}
              className="shrink-0 text-[12px] font-semibold text-[var(--primary)] active:opacity-75"
            >
              {statusTab === 'pending' ? '全部已处理' : '清空已处理'}
            </button>
          ) : null}
        </div>

        {activeList.length === 0 ? (
          <div
            className={cn(
              'rounded-[18px] py-12 text-center text-[13px]',
              isDark ? 'bg-[#1A1A1D] text-white/45' : 'bg-[#FFFFFF] text-[#71717A]'
            )}
          >
            {statusTab === 'pending' ? '暂无未处理邮件' : '暂无已处理邮件'}
          </div>
        ) : (
          <div
            className={cn(
              'divide-y overflow-hidden rounded-[18px]',
              isDark
                ? 'divide-white/[0.07] bg-[#1A1A1D]'
                : 'divide-black/[0.06] bg-[#FFFFFF] shadow-[0_6px_20px_-12px_rgba(24,24,27,0.08)]'
            )}
          >
            {activeList.slice(0, 30).map((item) => (
              <div
                key={item.id}
                className="flex items-stretch justify-between gap-2 px-4 py-3"
              >
                <button
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className={cn(
                    'flex min-w-0 flex-1 flex-col gap-1.5 text-left transition-colors active:scale-[0.99]',
                    item.processed ? 'opacity-75' : ''
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[11px] font-semibold',
                        item.tag === '巡检异常' || item.tag === '自检异常' || item.tag === '已驳回'
                          ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                          : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      )}
                    >
                      {item.tag}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] tabular-nums',
                        isDark ? 'text-white/45' : 'text-[#71717A]'
                      )}
                    >
                      {item.sender} · {item.timeLabel}
                    </span>
                  </div>
                  <div className="text-[14.5px] font-semibold leading-snug">{item.title}</div>
                  {item.summary ? (
                    <div
                      className={cn(
                        'line-clamp-2 text-[12.5px] leading-relaxed',
                        isDark ? 'text-white/60' : 'text-[#52525B]'
                      )}
                    >
                      {item.summary}
                    </div>
                  ) : null}
                </button>

                {statusTab === 'processed' ? (
                  <button
                    type="button"
                    aria-label={`删除${item.title}`}
                    onClick={() => handleDeleteProcessedItem(item)}
                    className={cn(
                      'self-center shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition active:scale-95',
                      isDark
                        ? 'bg-white/[0.06] text-white/60 active:bg-rose-500/20 active:text-rose-300'
                        : 'bg-[#F4F4F5] text-[#71717A] active:bg-rose-50 active:text-rose-600'
                    )}
                  >
                    删除
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </MobileBottomSheet>
  )
}

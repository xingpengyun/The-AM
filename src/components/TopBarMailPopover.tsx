import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import LocationReviewModal from '@/components/LocationReviewModal'
import { isSelfCheckHasIssue } from '@/components/patrol/ComplianceSelfCheckBoard'
import { useLocationReviews, type LocationReviewItem } from '@/data/location-reviews'
import {
  clearProcessedNotificationsForSession,
  deleteNotification,
  deletePatrolMails,
  markAllNotificationsReadForSession,
  markNotificationRead,
  markPatrolMailsProcessed,
  notificationTargetUrl,
  useNotificationsFor,
  usePatrolMailState
} from '@/data/notifications'
import { getEffectiveRectifyStatus, usePatrolRectifyTasks } from '@/data/patrol-rectify'
import { getPatrolPassingScore } from '@/data/patrol-config'
import { isSelfCheckReport, usePatrolAccessScope, usePatrolReports } from '@/data/patrol-reports'
import { SPRING_PANEL, SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { resolveLocationReviewForNotification } from '@/mobile-admin/components/MobileMailCenterSheet'
import { allowedDepartmentsOf, type Session } from '@/utils/auth'

function formatShortTime(raw: string): string {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw.slice(5, 16)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

interface MailRow {
  id: string
  source: 'notification' | 'patrol'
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

interface TopBarMailPopoverProps {
  session: Session | null
}

export default function TopBarMailPopover({ session }: TopBarMailPopoverProps) {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [statusTab, setStatusTab] = useState<'pending' | 'processed'>('pending')
  const [activeLocationReviewFallback, setActiveLocationReviewFallback] =
    useState<LocationReviewItem | null>(null)

  const { all: myNotices } = useNotificationsFor(session)
  const patrolMailState = usePatrolMailState()
  const locationReviews = useLocationReviews()
  const patrolReports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()
  const patrolScope = usePatrolAccessScope()

  const rectifyByReportId = useMemo(
    () => new Map(rectifyTasks.map((t) => [t.reportId, t])),
    [rectifyTasks]
  )

  const activeLocationReview = useMemo(
    () =>
      activeLocationReviewFallback
        ? locationReviews.find((item) => item.id === activeLocationReviewFallback.id) ??
          activeLocationReviewFallback
        : null,
    [locationReviews, activeLocationReviewFallback]
  )

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const { pendingItems, processedItems } = useMemo(() => {
    const list: MailRow[] = []
    const deletedPatrolSet = new Set(patrolMailState.deletedIds)

    for (const n of myNotices) {
      const linkedReview = resolveLocationReviewForNotification(n, locationReviews)
      list.push({
        id: n.id,
        source: 'notification',
        title: linkedReview?.mallName || n.customerTitle || '新消息通知',
        summary: n.note || `来自 ${n.assignedBy}`,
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
                    : n.kind === 'health_cert_review'
                      ? '健康证'
                      : n.kind === 'staff_inventory_resign'
                        ? '人员盘点'
                        : '通知',
        targetUrl: notificationTargetUrl(n),
        locationReview: linkedReview
      })
    }

    /* 仅限总管理员、合规稽核部、区域运营部接收巡检异常，并按管辖区域严格裁剪 */
    const allowedDepts = allowedDepartmentsOf(session)
    const canOpenComplianceBoard = Boolean(
      session &&
        (session.role === 'admin' ||
          allowedDepts === null ||
          allowedDepts.includes('compliance'))
    )
    const canSeePatrolAlerts = patrolScope.level !== 'none'
    const passingScore = getPatrolPassingScore()

    if (canSeePatrolAlerts) {
      let patrolAlertAdded = 0
      let selfCheckAlertAdded = 0
      for (const rep of patrolReports) {
        const isSelf = isSelfCheckReport(rep)
        /* 合规管理部不需要接收门店自检/周清异常推送，仅区域部与超管接收 */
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
        const wf = rectifyByReportId.get(rep.id)
        const eff = wf ? getEffectiveRectifyStatus(wf) : null
        const autoClosed = isSelf
          ? Boolean(rep.supervisorConfirmedAt)
          : Boolean(wf && (eff === 'approved' || eff === 'audit_dismissed'))
        const timeIso = rep.submittedAt || rep.patrolDate
        const shiftLabel = rep.selfCheckShift === 'close' ? '周清' : '自检表'
        const encodedStore = encodeURIComponent(rep.storeName)
        const encodedReportId = encodeURIComponent(rep.id)
        const canOpenQuyuBoard = Boolean(
          session &&
            (session.role === 'admin' || allowedDepts === null || allowedDepts.includes('quyu'))
        )
        const targetUrl = isSelf
          ? `/dept/quyu?stage=self_check&store=${encodedStore}&reportId=${encodedReportId}`
          : canOpenQuyuBoard
            ? `/dept/quyu?stage=patrol_reports&store=${encodedStore}&reportId=${encodedReportId}`
            : canOpenComplianceBoard
              ? `/dept/compliance?stage=s8&store=${encodedStore}&reportId=${encodedReportId}`
              : `/dept/quyu?stage=patrol_reports&store=${encodedStore}&reportId=${encodedReportId}`
        if (isSelf) selfCheckAlertAdded += 1
        else patrolAlertAdded += 1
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
          /* 线下/线上巡检只要门店尚未整改闭环，必须持续停留在未处理，不因查看而归入已处理 */
          processed: isSelf ? autoClosed || Boolean(patrolMailState.processedAt[pid]) : autoClosed,
          tag: isSelf ? '自检异常' : '待整改',
          targetUrl
        })
      }
    }

    const sorted = list.sort((a, b) => b.timeIso.localeCompare(a.timeIso))
    const cutoffMs = Date.now() - 7 * 86400_000
    return {
      pendingItems: sorted.filter((i) => !i.processed),
      processedItems: sorted
        .filter((i) => {
          if (!i.processed) return false
          const ts = Date.parse(i.timeIso)
          return Number.isNaN(ts) || ts >= cutoffMs
        })
        .slice(0, 30)
    }
  }, [
    myNotices,
    locationReviews,
    patrolReports,
    rectifyByReportId,
    patrolMailState,
    patrolScope,
    session
  ])

  const totalPending = pendingItems.length
  const activeList = statusTab === 'pending' ? pendingItems : processedItems

  function handleOpenItem(item: MailRow): void {
    if (!item.processed) {
      if (item.source === 'notification') {
        markNotificationRead(item.id)
      } else if (item.id.startsWith('selfcheck-alert-')) {
        markPatrolMailsProcessed([item.id])
      }
      /* 巡检待整改预警在门店整改闭环前不标记为已处理 */
    }
    setOpen(false)
    if (item.locationReview) {
      setActiveLocationReviewFallback(item.locationReview)
      return
    }
    /* 兼容旧通知里硬编码的移动端路径，PC 端不跳进 /m-admin 壳 */
    let destUrl = item.targetUrl
    if (destUrl.startsWith('/m-admin/list')) {
      const qMatch = destUrl.match(/[?&]q=([^&]+)/)
      const storeQuery = qMatch ? decodeURIComponent(qMatch[1]) : ''
      destUrl = storeQuery
        ? `/dept/quyu?stage=patrol_reports&store=${encodeURIComponent(storeQuery)}`
        : '/dept/quyu?stage=patrol_reports'
    }
    const sep = destUrl.includes('?') ? '&' : '?'
    navigate(`${destUrl}${sep}_focus=${Date.now()}`)
  }

  function handleDeleteProcessedItem(item: MailRow): void {
    if (item.source === 'notification') {
      deleteNotification(item.id)
    } else {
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
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`top-icon${open ? ' is-active' : ''}`}
        aria-label={totalPending > 0 ? `邮件通知（${totalPending} 条未处理）` : '邮件通知'}
        title="邮件通知"
      >
        <Ico name="inbox" size={16} />
        {totalPending > 0 ? <span className="dot"></span> : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={SPRING_PANEL}
            className="absolute right-0 top-[calc(100%+10px)] z-50 w-[372px] max-w-[calc(100vw-24px)] overflow-hidden rounded-[20px] bg-[var(--surface)] shadow-[0_20px_50px_-16px_rgba(15,23,42,0.22)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            {/* 头部 */}
            <div className="flex items-center justify-between px-4 pb-2.5 pt-3.5">
              <span className="text-[14px] font-bold text-[var(--min-ink)]">邮件通知</span>
              {activeList.length > 0 ? (
                <button
                  type="button"
                  onClick={handleHeaderAction}
                  className="text-[11.5px] font-semibold text-[var(--primary)] transition hover:opacity-80"
                >
                  {statusTab === 'pending' ? '全部已处理' : '清空已处理'}
                </button>
              ) : null}
            </div>

            {/* 双栏切换：未处理 / 已处理 */}
            <div className="px-4 pb-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--neutral-3)]/70 p-1">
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
                      className={`relative rounded-lg py-1.5 text-center text-[12px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="topbar-mail-status-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-lg bg-[var(--primary)] shadow-xs"
                        />
                      ) : null}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {tab.label}
                        {tab.count > 0 ? (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                              active
                                ? 'bg-white/22 text-white'
                                : tab.key === 'pending'
                                  ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                  : 'bg-black/[0.06] text-[var(--min-ink-2)] dark:bg-white/10'
                            }`}
                          >
                            {tab.count > 99 ? '99+' : tab.count}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 邮件列表 */}
            <div className="max-h-[360px] space-y-1.5 overflow-y-auto px-3 pb-3">
              {activeList.length === 0 ? (
                <div className="rounded-2xl bg-[var(--neutral-3)]/40 py-10 text-center text-[12px] text-[var(--min-ink-3)]">
                  {statusTab === 'pending' ? '暂无未处理邮件' : '暂无已处理邮件'}
                </div>
              ) : (
                activeList.slice(0, 25).map((item) => (
                  <div
                    key={item.id}
                    className={`group flex items-start gap-2 rounded-2xl px-3.5 py-2.5 transition ${
                      item.processed
                        ? 'bg-transparent opacity-80 hover:bg-[var(--neutral-3)]/45 hover:opacity-100'
                        : 'bg-[var(--neutral-3)]/55 hover:bg-[var(--neutral-3)]/85'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className="min-w-0 flex-1 space-y-1 text-left active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.tag === '巡检异常' || item.tag === '自检异常' || item.tag === '已驳回'
                                ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                : 'bg-[var(--primary)]/12 text-[var(--primary)]'
                            }`}
                          >
                            {item.tag}
                          </span>
                          <span className="truncate text-[12.5px] font-semibold text-[var(--min-ink)]">
                            {item.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10.5px] tabular-nums text-[var(--min-ink-3)]">
                          {item.timeLabel}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-[11.5px] leading-relaxed text-[var(--min-ink-2)]">
                        {item.summary}
                      </p>
                      <p className="text-[10.5px] text-[var(--min-ink-3)]">{item.sender}</p>
                    </button>

                    {statusTab === 'processed' ? (
                      <button
                        type="button"
                        aria-label={`删除${item.title}`}
                        onClick={() => handleDeleteProcessedItem(item)}
                        className="mt-0.5 shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)]"
                      >
                        删除
                      </button>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <LocationReviewModal
        item={activeLocationReview}
        onClose={() => setActiveLocationReviewFallback(null)}
      />
    </div>
  )
}

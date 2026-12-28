import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  markAllNotificationsReadForSession,
  markNotificationRead,
  notificationTargetUrl,
  useNotificationsFor,
  type AppNotification
} from '@/data/notifications'
import { isSelfCheckReport, usePatrolAccessScope, usePatrolReports } from '@/data/patrol-reports'
import { SPRING_PANEL, SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { allowedDepartmentsOf, type Session } from '@/utils/auth'

const PATROL_NOTICE_READ_KEY = 'bonbon:topbar-patrol-notice-read:v1'

function readPatrolReadIds(): string[] {
  try {
    const raw = window.localStorage.getItem(PATROL_NOTICE_READ_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writePatrolReadIds(ids: string[]): void {
  try {
    window.localStorage.setItem(PATROL_NOTICE_READ_KEY, JSON.stringify(ids))
  } catch {
    /* ignore */
  }
}

function isNoticeChannel(n: AppNotification): boolean {
  if (n.kind === 'store_assigned') return true
  const note = n.note ?? ''
  if (note.includes('回复') || note.includes('留言') || note.includes('已通过')) return true
  return false
}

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
  timeLabel: string
  read: boolean
  tag: string
  targetUrl: string
}

interface TopBarMailPopoverProps {
  session: Session | null
}

export default function TopBarMailPopover({ session }: TopBarMailPopoverProps) {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const [channel, setChannel] = useState<'task' | 'notice'>('task')
  const [patrolReadIds, setPatrolReadIds] = useState<string[]>(readPatrolReadIds)

  const { all: myNotices } = useNotificationsFor(session)
  const patrolReports = usePatrolReports()
  const patrolScope = usePatrolAccessScope()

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

  const { taskItems, noticeItems } = useMemo(() => {
    const tasks: MailRow[] = []
    const notices: MailRow[] = []

    for (const n of myNotices) {
      const row: MailRow = {
        id: n.id,
        source: 'notification',
        title: n.customerTitle || '新待办事项',
        summary: n.note || `来自 ${n.assignedBy}`,
        sender: n.assignedBy,
        timeLabel: formatShortTime(n.createdAt),
        read: n.read,
        tag:
          n.kind === 'handover_review'
            ? '待审核'
            : n.kind === 'handover_rejected'
              ? '已驳回'
              : n.kind === 'kefu_handoff'
                ? '交接'
                : n.kind === 'store_assigned'
                  ? '门店'
                  : '待处理',
        targetUrl: notificationTargetUrl(n)
      }
      if (isNoticeChannel(n)) {
        notices.push(row)
      } else {
        tasks.push(row)
      }
    }

    /* 仅限总管理员、合规稽核部、区域运营部接收巡检异常，并按管辖区域严格裁剪；跳转至巡检报告看板而非巡检设置 */
    const allowedDepts = allowedDepartmentsOf(session)
    const canOpenComplianceBoard = Boolean(
      session &&
        (session.role === 'admin' ||
          allowedDepts === null ||
          allowedDepts.includes('compliance'))
    )
    const canSeePatrolAlerts = Boolean(
      session &&
        (canOpenComplianceBoard ||
          session.department === 'quyu' ||
          session.departments?.includes('quyu'))
    )

    if (canSeePatrolAlerts) {
      for (const rep of patrolReports.slice(0, 30)) {
        if (isSelfCheckReport(rep)) continue
        if (!patrolScope.matchesReport(rep)) continue
        const failedCount = (rep.checklist ?? []).filter(
          (item) => !item.passed && !item.notApplicable
        ).length
        const hasAlert =
          failedCount > 0 ||
          Boolean(rep.issues?.trim()) ||
          (typeof rep.score === 'number' && rep.score < 85)
        if (!hasAlert) continue
        const pid = `patrol-alert-${rep.id}`
        notices.push({
          id: pid,
          source: 'patrol',
          title: `${rep.storeName} · 巡检不合规预警`,
          summary:
            rep.issues?.trim() ||
            `发现 ${Math.max(failedCount, 1)} 项不合规扣分${typeof rep.score === 'number' ? `（${rep.score} 分）` : ''}`,
          sender: `督导 · ${rep.inspectorName}`,
          timeLabel: formatShortTime(rep.submittedAt || rep.patrolDate),
          read: patrolReadIds.includes(pid),
          tag: '巡检异常',
          targetUrl: canOpenComplianceBoard ? '/dept/compliance?stage=s8' : '/dept/quyu'
        })
      }
    }

    return { taskItems: tasks, noticeItems: notices }
  }, [myNotices, patrolReports, patrolReadIds, patrolScope, session])

  const unreadTaskCount = taskItems.filter((i) => !i.read).length
  const unreadNoticeCount = noticeItems.filter((i) => !i.read).length
  const totalUnread = unreadTaskCount + unreadNoticeCount

  const activeList = channel === 'task' ? taskItems : noticeItems

  function handleOpenItem(item: MailRow): void {
    if (item.source === 'notification') {
      markNotificationRead(item.id)
    } else if (!patrolReadIds.includes(item.id)) {
      const next = [...patrolReadIds, item.id]
      setPatrolReadIds(next)
      writePatrolReadIds(next)
    }
    setOpen(false)
    navigate(item.targetUrl)
  }

  function handleMarkAllRead(): void {
    if (channel === 'task') {
      for (const t of taskItems) {
        if (!t.read && t.source === 'notification') markNotificationRead(t.id)
      }
      toast('任务邮件已全部标为已读', 'success')
    } else {
      markAllNotificationsReadForSession(session)
      const nextPatrol = Array.from(
        new Set([...patrolReadIds, ...noticeItems.filter((i) => i.source === 'patrol').map((i) => i.id)])
      )
      setPatrolReadIds(nextPatrol)
      writePatrolReadIds(nextPatrol)
      toast('通知邮件已全部标为已读', 'success')
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`top-icon${open ? ' is-active' : ''}`}
        aria-label={totalUnread > 0 ? `邮件（${totalUnread} 条未读）` : '邮件'}
        title="邮件中心（任务 / 通知）"
      >
        <Ico name="inbox" size={16} />
        {totalUnread > 0 ? <span className="dot"></span> : null}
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
              <span className="text-[14px] font-bold text-[var(--min-ink)]">邮件中心</span>
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11.5px] font-semibold text-[var(--primary)] transition hover:opacity-80"
              >
                本栏全部已读
              </button>
            </div>

            {/* 双端口平分切换：任务 / 通知 */}
            <div className="px-4 pb-3">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--neutral-3)]/70 p-1">
                {(
                  [
                    { key: 'task', label: '任务', unread: unreadTaskCount },
                    { key: 'notice', label: '通知', unread: unreadNoticeCount }
                  ] as const
                ).map((tab) => {
                  const active = channel === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setChannel(tab.key)}
                      className={`relative rounded-lg py-1.5 text-center text-[12px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="topbar-mail-channel-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-lg bg-[var(--primary)] shadow-xs"
                        />
                      ) : null}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {tab.label}
                        {tab.unread > 0 ? (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                              active
                                ? 'bg-white/22 text-white'
                                : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                            }`}
                          >
                            {tab.unread > 99 ? '99+' : tab.unread}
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
                  {channel === 'task' ? '暂无待处理任务' : '暂无通知消息'}
                </div>
              ) : (
                activeList.slice(0, 20).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className={`w-full space-y-1 rounded-2xl px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                      item.read
                        ? 'bg-transparent opacity-70 hover:bg-[var(--neutral-3)]/45 hover:opacity-100'
                        : 'bg-[var(--neutral-3)]/55 hover:bg-[var(--neutral-3)]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.tag === '巡检异常' || item.tag === '已驳回'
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
                ))
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

import { Suspense, lazy, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import LocationReviewModal from '@/components/LocationReviewModal'
import type { IconName } from '@/data/icons'
import {
  canViewAllLocationReviews,
  canViewLocationReview,
  useLocationReviews,
  type LocationReviewItem
} from '@/data/location-reviews'
import {
  markAllNotificationsReadForSession,
  markCaseNotificationsRead,
  markNotificationRead,
  notificationTargetUrl,
  useNotificationsFor,
  type AppNotification
} from '@/data/notifications'
import { isSelfCheckHasIssue } from '@/components/patrol/ComplianceSelfCheckBoard'
import { departmentByKey, departments } from '@/data/org'
import {
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks
} from '@/data/patrol-rectify'
import {
  PATROL_CATEGORY_BY_KEY,
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports
} from '@/data/patrol-reports'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { useStores } from '@/services/taskRecordStore'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  isAnyAdmin
} from '@/utils/auth'
import MobileGlobalSearchSheet, {
  type MobileSearchQuickEntry,
  type MobileSearchTodoStore
} from '../components/MobileGlobalSearchSheet'
import MobileMailCenterSheet, {
  resolveLocationReviewForNotification
} from '../components/MobileMailCenterSheet'

const MobileStoreGeoCard = lazy(() => import('../components/MobileStoreGeoCard'))

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

function parseStoreYm(raw?: string): string | null {
  if (!raw) return null
  const m = raw.trim().match(/^(\d{4})[-/](\d{1,2})/)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  if (!Number.isFinite(y) || !Number.isFinite(mo) || mo < 1 || mo > 12) return null
  return `${y}-${String(mo).padStart(2, '0')}`
}

function buildMobileStoreTrend(stores: StoreRecord[]) {
  const openedByYm = new Map<string, number>()
  const closedByYm = new Map<string, number>()
  const ymSet = new Set<string>()
  for (const s of stores) {
    const oy = parseStoreYm(s.openedAt)
    if (oy) {
      openedByYm.set(oy, (openedByYm.get(oy) ?? 0) + 1)
      ymSet.add(oy)
    }
    if (s.status === '闭店') {
      const cy = parseStoreYm(s.openedAt)
      if (cy) {
        closedByYm.set(cy, (closedByYm.get(cy) ?? 0) + 1)
        ymSet.add(cy)
      }
    }
  }
  const allYms = Array.from(ymSet).sort()
  const latestYm = allYms[allYms.length - 1]
  return {
    latestOpened: latestYm ? (openedByYm.get(latestYm) ?? 0) : 0,
    latestClosed: latestYm ? (closedByYm.get(latestYm) ?? 0) : 0,
    latestLabel: latestYm?.slice(5) ? `${Number(latestYm.slice(5))}月` : '本月'
  }
}

/**
 * Tab 1 总览（黑白 100% 同构 · Obsidian Glass × Porcelain Frost）
 * 统一骨架：
 * 1. 光环头像顶栏 + 圆形毛玻璃快捷按钮
 * 2. 居中超大 KPI 指标切换器
 * 3. 双线发光贝塞尔波浪趋势曲线
 * 4. 4 格极简毛玻璃概览胶囊
 * 5. 底部大圆角毛玻璃抽屉面板（我的核心业务）
 */
export default function MobileHomePage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const pipelineStores = useStores()
  const storeRecords = useStoresStore()
  const patrolReports = usePatrolReports()
  const patrolRectifyTasks = usePatrolRectifyTasks()
  const patrolScope = usePatrolAccessScope()
  const rectifyByReportId = useMemo(
    () => new Map(patrolRectifyTasks.map((t) => [t.reportId, t])),
    [patrolRectifyTasks]
  )
  const locationReviews = useLocationReviews()
  const { all: myNotifications, unread: myUnreadNotifications } = useNotificationsFor(session)
  const scope = allowedDepartmentsOf(session)
  const isFullAccess = !scope || scope.length === 0
  const canPatrol = canAccessModule('patrol', session)
  const canAcademy = canAccessModule('course_manage', session)
  const canTraining = canAccessModule('training', session)
  const canStores = canAccessStores(session)
  const canManagePerms = isAnyAdmin(session)

  /* 当前账号有权限查看的待办整改门店列表 */
  const searchTodoStores = useMemo<MobileSearchTodoStore[]>(() => {
    const list: MobileSearchTodoStore[] = []
    for (const rep of patrolReports) {
      const isSelf = isSelfCheckReport(rep)
      const allowed = isSelf ? patrolScope.matchesSelfCheck(rep) : patrolScope.matchesReport(rep)
      if (!allowed) continue
      if (isSelf) {
        if (rep.supervisorConfirmedAt) continue
      } else {
        const wf = rectifyByReportId.get(rep.id)
        if (wf) {
          const eff = getEffectiveRectifyStatus(wf)
          if (eff === 'approved' || eff === 'audit_dismissed') continue
        }
      }
      const failedCount = isSelf
        ? (rep.checklist?.filter((c) => !c.notApplicable && !c.passed).length ?? 0)
        : (rep.checklist?.filter(
            (c) =>
              !c.notApplicable &&
              (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
          ).length ?? 0)
      const hasIssue = isSelf
        ? isSelfCheckHasIssue(rep)
        : failedCount > 0 || Boolean(rep.issues?.trim()) || (rep.score !== undefined && rep.score < 85)
      if (!hasIssue) continue
      list.push({
        id: rep.id,
        storeName: rep.storeName,
        region: rep.region,
        categoryLabel: isSelf
          ? rep.selfCheckShift === 'close'
            ? '周清异常'
            : '自检异常'
          : `${PATROL_CATEGORY_BY_KEY[rep.category]?.moduleLabel ?? '巡店'}整改`,
        failedCount,
        dateText: rep.patrolDate
      })
    }
    return list.sort((a, b) => b.dateText.localeCompare(a.dateText))
  }, [patrolReports, patrolScope])

  /* 当前账号拥有的全部功能入口（严格按授权部门与模块过滤） */
  const searchQuickEntries = useMemo<MobileSearchQuickEntry[]>(() => {
    const items: MobileSearchQuickEntry[] = [
      {
        key: 'nav-workbench',
        label: '工作台',
        desc: '全部授权部门与快捷业务',
        icon: 'grid',
        to: '/m-admin/workbench',
        keywords: '工作台 部门 入口'
      },
      {
        key: 'nav-todo',
        label: '待办事项',
        desc: `${searchTodoStores.length} 条待整改门店`,
        icon: 'check',
        to: '/m-admin/list',
        keywords: '待办 整改 巡店 自检'
      }
    ]

    const allowedDepts = isFullAccess
      ? departments
      : departments.filter((d) => scope?.includes(d.key))
    for (const d of allowedDepts) {
      items.push({
        key: `dept-${d.key}`,
        label: d.short,
        desc: d.name,
        icon: 'compass',
        to: `/dept/${d.key}`,
        keywords: `${d.short} ${d.name} ${d.key}`
      })
    }

    if (canPatrol) {
      items.push({
        key: 'mod-patrol',
        label: '巡店管理',
        desc: '巡检打分、门店自检与整改',
        icon: 'shield',
        to: '/patrol',
        keywords: '巡店 巡检 督导 评分'
      })
    }
    if (canAcademy) {
      items.push({
        key: 'mod-academy',
        label: '阿蛮学院',
        desc: '门店课程学习与考试',
        icon: 'graduation',
        to: '/course-manage',
        keywords: '学院 培训 课程 考试'
      })
    }
    if (canTraining) {
      items.push({
        key: 'mod-training',
        label: '加盟商管理',
        desc: '加盟商与外部门店账号',
        icon: 'users',
        to: '/training',
        keywords: '加盟商 外部 账号'
      })
    }
    if (canStores) {
      items.push({
        key: 'mod-stores',
        label: '全门店管理',
        desc: '全国门店台账与筹备进度',
        icon: 'store',
        to: '/stores',
        keywords: '门店 台账 营业 筹备'
      })
    }
    if (canManagePerms) {
      items.push({
        key: 'mod-perms',
        label: '人员与权限',
        desc: '账号开通与负责区域分配',
        icon: 'user',
        to: '/settings/permissions',
        keywords: '人员 权限 账号 区域主管'
      })
    }
    items.push({
      key: 'nav-profile',
      label: '个人设置',
      desc: '主题切换、密码与退出登录',
      icon: 'settings',
      to: '/m-admin/profile',
      keywords: '我的 设置 主题 退出'
    })
    return items
  }, [
    isFullAccess,
    scope,
    canPatrol,
    canAcademy,
    canTraining,
    canStores,
    canManagePerms,
    searchTodoStores.length
  ])

  const [metricIdx, setMetricIdx] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [activeLocationReviewFallback, setActiveLocationReviewFallback] =
    useState<LocationReviewItem | null>(null)

  /* 归属当前登录人的选址审核记录（原始管理员与招商/区域部门主管可见全部，区域主管见分配给自己的） */
  const myLocationReviews = useMemo(() => {
    if (!session) return []
    return locationReviews.filter((item) => canViewLocationReview(item, session))
  }, [locationReviews, session])

  const activeLocationReview = useMemo(
    () =>
      activeLocationReviewFallback
        ? locationReviews.find((item) => item.id === activeLocationReviewFallback.id) ??
          activeLocationReviewFallback
        : null,
    [locationReviews, activeLocationReviewFallback]
  )

  /* 优先推送消息：合并待审核选址点位与推送给我的未读通知，按 locationId/caseId 去重 */
  const priorityPushes = useMemo(() => {
    type PushCard =
      | {
          key: string
          type: 'location'
          title: string
          subtitle: string
          sender: string
          time: string
          badge: string
          unread: boolean
          review: LocationReviewItem
          notificationId?: string
        }
      | {
          key: string
          type: 'notification'
          title: string
          subtitle: string
          sender: string
          time: string
          badge: string
          unread: boolean
          notification: AppNotification
        }

    const cards: PushCard[] = []
    const seenReviewIds = new Set<string>()
    const myName = session?.displayName?.trim() ?? ''

    for (const ntf of myUnreadNotifications) {
      const matchedReview = resolveLocationReviewForNotification(ntf, locationReviews)
      if (matchedReview) {
        if (seenReviewIds.has(matchedReview.id)) continue
        seenReviewIds.add(matchedReview.id)
        cards.push({
          key: `loc-${matchedReview.id}`,
          type: 'location',
          title: matchedReview.mallName,
          subtitle:
            [matchedReview.province, matchedReview.city, matchedReview.address]
              .filter(Boolean)
              .join(' · ') || ntf.note || '',
          sender: matchedReview.submitter || ntf.assignedBy,
          time: ntf.createdAt,
          badge: matchedReview.status === 'pending' ? '选址审核' : '选址回复',
          unread: true,
          review: matchedReview,
          notificationId: ntf.id
        })
      } else {
        cards.push({
          key: `ntf-${ntf.id}`,
          type: 'notification',
          title: ntf.customerTitle,
          subtitle: ntf.note || '',
          sender: ntf.assignedBy,
          time: ntf.createdAt,
          badge: '推送消息',
          unread: true,
          notification: ntf
        })
      }
    }

    for (const rev of myLocationReviews) {
      if (rev.status !== 'pending' || seenReviewIds.has(rev.id)) continue
      if (!canViewAllLocationReviews(session) && rev.supervisor.trim() !== myName) continue
      seenReviewIds.add(rev.id)
      cards.push({
        key: `loc-${rev.id}`,
        type: 'location',
        title: rev.mallName,
        subtitle: [rev.province, rev.city, rev.address].filter(Boolean).join(' · '),
        sender: rev.submitter,
        time: rev.createdAt,
        badge: '选址审核',
        unread: true,
        review: rev
      })
    }

    return cards.sort((a, b) => b.time.localeCompare(a.time))
  }, [myUnreadNotifications, myLocationReviews, locationReviews, session])

  const unreadPushCount = priorityPushes.length

  function formatShortTime(iso: string): string {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  function openLocationReview(review: LocationReviewItem, notificationId?: string): void {
    if (notificationId) {
      markNotificationRead(notificationId)
    } else {
      markCaseNotificationsRead(review.id)
    }
    setActiveLocationReviewFallback(review)
  }

  const today = new Date()
  const dateText = `${today.getMonth() + 1}月${today.getDate()}日 · ${WEEKDAY_NAMES[today.getDay()]}`

  const stats = useMemo(() => {
    const visiblePipeline = isFullAccess
      ? pipelineStores
      : pipelineStores.filter((s) => scope?.includes(s.dept))
    const operatingCount = storeRecords.filter((s) => s.status === '营业中').length
    const preparingCount = storeRecords.filter((s) => s.status !== '营业中').length
    const totalStores = storeRecords.length
    const allowedDeptCount = isFullAccess ? departments.length : (scope?.length ?? 0)
    const primaryDept = isFullAccess ? 'quyu' : (scope?.[0] ?? 'quyu')

    return {
      totalStores,
      operatingCount,
      preparingCount,
      inProgressCount: visiblePipeline.length,
      patrolCount: patrolReports.length,
      allowedDeptCount,
      primaryDept,
      primaryDeptName: departmentByKey[primaryDept]?.short ?? '工作台'
    }
  }, [pipelineStores, storeRecords, patrolReports.length, isFullAccess, scope])

  const trend = useMemo(() => buildMobileStoreTrend(storeRecords), [storeRecords])

  const displayName = session?.displayName ?? '伙伴'

  const metrics = [
    {
      label: '在营门店总数',
      value: stats.operatingCount.toLocaleString('en-US'),
      subLeftLabel: '筹备中',
      subLeftValue: `${stats.preparingCount} 家`,
      subRightLabel: '累计巡检',
      subRightValue: `+${stats.patrolCount} 次`
    },
    {
      label: '筹备推进中',
      value: stats.preparingCount.toLocaleString('en-US'),
      subLeftLabel: '全网门店',
      subLeftValue: `${stats.totalStores} 家`,
      subRightLabel: '推进任务',
      subRightValue: `${stats.inProgressCount} 项`
    },
    {
      label: '累计巡检报告',
      value: stats.patrolCount.toLocaleString('en-US'),
      subLeftLabel: '在营门店',
      subLeftValue: `${stats.operatingCount} 家`,
      subRightLabel: '负责部门',
      subRightValue: `${stats.allowedDeptCount} 个`
    }
  ]
  const currentMetric = metrics[metricIdx % metrics.length]

  const quickCells: Array<{
    key: string
    label: string
    value: number
    accent: string
    to: string
  }> = [
    {
      key: 'operating',
      label: '营业中',
      value: stats.operatingCount,
      accent: isDark ? 'text-[#34D399]' : 'text-[#059669]',
      to: canStores ? '/stores' : '/m-admin/list'
    },
    {
      key: 'preparing',
      label: '筹备中',
      value: stats.preparingCount,
      accent: isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]',
      to: '/m-admin/list'
    },
    {
      key: 'patrol',
      label: '已巡检',
      value: stats.patrolCount,
      accent: isDark ? 'text-[#FB7185]' : 'text-[#E11D48]',
      to: canPatrol ? '/patrol' : '/m-admin/workbench'
    },
    {
      key: 'depts',
      label: '部门数',
      value: stats.allowedDeptCount,
      accent: isDark ? 'text-[#C4B5FD]' : 'text-[#6D28D9]',
      to: '/m-admin/workbench'
    }
  ]

  const moduleRows: Array<{
    key: string
    icon: IconName
    title: string
    sub: string
    value: string
    delta: string
    deltaColor: string
    to: string
  }> = [
    ...(canPatrol
      ? [
          {
            key: 'patrol',
            icon: 'clipboard' as IconName,
            title: '现场巡店',
            sub: '开店 / 线下 / 线上巡检打卡',
            value: `${stats.patrolCount} 次`,
            delta: '立即打卡',
            deltaColor: isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]',
            to: '/patrol'
          }
        ]
      : []),
    ...(canAcademy
      ? [
          {
            key: 'academy',
            icon: 'graduation' as IconName,
            title: '阿蛮学院',
            sub: '门店课程学习与考核通行证',
            value: '已开通',
            delta: '进入学习',
            deltaColor: isDark ? 'text-[#34D399]' : 'text-[#059669]',
            to: '/course-manage'
          }
        ]
      : []),
    {
      key: 'dept',
      icon: 'map',
      title: `${stats.primaryDeptName}工作台`,
      sub: departmentByKey[stats.primaryDept]?.name ?? '业务部门',
      value: `${stats.inProgressCount} 项`,
      delta: `${stats.allowedDeptCount} 个部门`,
      deltaColor: isDark ? 'text-[#34D399]' : 'text-[#059669]',
      to: `/dept/${stats.primaryDept}`
    },
    ...(canStores
      ? [
          {
            key: 'stores',
            icon: 'store' as IconName,
            title: '全门店台账',
            sub: '跨部门筹建与营业台账',
            value: `${stats.totalStores} 家`,
            delta: `筹备 ${stats.preparingCount}`,
            deltaColor: isDark ? 'text-[#FB7185]' : 'text-[#E11D48]',
            to: '/stores'
          }
        ]
      : [])
  ]

  const glassCircleBtn = isDark
    ? 'border border-white/[0.08] bg-white/[0.06] text-[#CBD5E1] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl'
    : 'border border-white/90 bg-white/75 text-[#334155] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_20px_-10px_rgba(15,23,42,0.16)] backdrop-blur-xl'

  const glassTile = isDark
    ? 'border border-white/[0.07] bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_30px_-16px_rgba(0,0,0,0.75)] backdrop-blur-xl'
    : 'border border-white/90 bg-white/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_14px_30px_-18px_rgba(15,23,42,0.12)] backdrop-blur-xl'

  return (
    <div className="space-y-4">
      {/* 1. 顶栏：左侧光环头像 + 日期与姓名，右侧圆形毛玻璃快捷钮 */}
      <header className="flex items-center justify-between gap-3 px-0.5 pt-1">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              'grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-bold ring-2',
              isDark
                ? 'bg-[#10172A] text-[#60A5FA] ring-[#2E7CF6]/80 shadow-[0_0_18px_rgba(46,124,246,0.45)]'
                : 'bg-white text-[#2563EB] ring-[#2563EB]/65 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.3)]'
            )}
          >
            {displayName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p
              className={cn(
                'text-[11px] font-medium tabular-nums',
                isDark ? 'text-[#8A94A8]' : 'text-[#64748B]'
              )}
            >
              {dateText}
            </p>
            <h1 className="truncate text-[16px] font-bold tracking-[-0.01em]">
              {displayName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="全局搜索"
            onClick={() => setSearchOpen(true)}
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform active:scale-90',
              glassCircleBtn
            )}
          >
            <Ico name="search" size={17} />
          </button>
          <button
            type="button"
            aria-label="消息通知"
            onClick={() => setInboxOpen(true)}
            className={cn(
              'relative grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform active:scale-90',
              glassCircleBtn
            )}
          >
            <Ico name="bell" size={17} />
            {unreadPushCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                {unreadPushCount > 99 ? '99+' : unreadPushCount}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            aria-label="个人设置"
            onClick={() => navigate('/m-admin/profile')}
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform active:scale-90',
              glassCircleBtn
            )}
          >
            <Ico name="settings" size={17} />
          </button>
        </div>
      </header>

      {/* 1.5 优先展示：推送给我的消息与选址审核（招商推荐地址直达审批） */}
      {priorityPushes.length > 0 ? (
        <section
          className={cn(
            'overflow-hidden rounded-[22px] p-3.5',
            isDark
              ? 'bg-[#1A1A1D] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
              : 'bg-[#FFFFFF] shadow-[0_8px_24px_-12px_rgba(24,24,27,0.1)]'
          )}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[13.5px] font-bold tracking-[-0.01em]">
                推送给我的消息
              </span>
              <span className="rounded-full bg-[var(--primary)] px-2 py-0.5 text-[11px] font-semibold leading-none text-[var(--primary-foreground)] tabular-nums">
                {priorityPushes.length}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[12px]">
              {myUnreadNotifications.length > 0 ? (
                <button
                  type="button"
                  onClick={() => markAllNotificationsReadForSession(session)}
                  className={cn(
                    'font-medium',
                    isDark ? 'text-white/55 active:text-white' : 'text-[#71717A] active:text-[#18181B]'
                  )}
                >
                  全部已读
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setInboxOpen(true)}
                className="font-semibold text-[var(--primary)]"
              >
                全部
              </button>
            </div>
          </div>

          <div
            className={cn(
              'divide-y',
              isDark ? 'divide-white/[0.07]' : 'divide-black/[0.06]'
            )}
          >
            {priorityPushes.slice(0, 4).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (item.type === 'location') {
                    openLocationReview(item.review, item.notificationId)
                  } else {
                    markNotificationRead(item.notification.id)
                    navigate(notificationTargetUrl(item.notification))
                  }
                }}
                className={cn(
                  'flex w-full flex-col gap-1.5 py-2.5 text-left transition-colors first:pt-1 last:pb-0.5 active:scale-[0.99]',
                  isDark ? 'active:bg-white/[0.03]' : 'active:bg-black/[0.02]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
                    {item.badge}
                  </span>
                  <span
                    className={cn(
                      'text-[11px] tabular-nums',
                      isDark ? 'text-white/45' : 'text-[#71717A]'
                    )}
                  >
                    {item.sender} · {formatShortTime(item.time)}
                  </span>
                </div>
                <div className="text-[14.5px] font-semibold leading-snug">
                  {item.title}
                </div>
                {item.subtitle ? (
                  <div
                    className={cn(
                      'line-clamp-2 text-[12.5px] leading-relaxed',
                      isDark ? 'text-white/60' : 'text-[#52525B]'
                    )}
                  >
                    {item.subtitle}
                  </div>
                ) : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* 2. 居中超大核心数字切换器 */}
      <section className="pt-1 text-center">
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            aria-label="上一项指标"
            onClick={() => setMetricIdx((prev) => (prev - 1 + metrics.length) % metrics.length)}
            className={cn(
              'grid h-9 w-9 place-items-center rounded-full transition active:scale-90',
              isDark ? 'text-[#64748B] hover:text-white' : 'text-[#94A3B8] hover:text-[#0F172A]'
            )}
          >
            <Ico name="chevron-left" size={18} />
          </button>

          <div className="min-w-[152px]">
            <div className="text-[44px] leading-none font-bold tracking-[-0.04em] tabular-nums">
              {currentMetric.value}
            </div>
            <div
              className={cn(
                'mt-1.5 text-[11.5px] font-medium',
                isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'
              )}
            >
              {currentMetric.label}
            </div>
          </div>

          <button
            type="button"
            aria-label="下一项指标"
            onClick={() => setMetricIdx((prev) => (prev + 1) % metrics.length)}
            className={cn(
              'grid h-9 w-9 place-items-center rounded-full transition active:scale-90',
              isDark ? 'text-[#64748B] hover:text-white' : 'text-[#94A3B8] hover:text-[#0F172A]'
            )}
          >
            <Ico name="chevron-right" size={18} />
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-5 text-[11.5px] tabular-nums">
          <span className={isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'}>
            {currentMetric.subLeftLabel}:{' '}
            <b className={cn('font-semibold', isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]')}>
              {currentMetric.subLeftValue}
            </b>
          </span>
          <span className={isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'}>
            {currentMetric.subRightLabel}:{' '}
            <b className={cn('font-semibold', isDark ? 'text-[#34D399]' : 'text-[#059669]')}>
              {currentMetric.subRightValue}
            </b>
          </span>
        </div>
      </section>

      {/* 3. 双线发光波浪曲线（原版丝滑质感：电光蓝新增开店 + 珊瑚红闭店） */}
      <div className="-mx-4 overflow-hidden">
        <svg
          viewBox="0 0 390 98"
          fill="none"
          className="h-[92px] w-full"
          aria-label="门店新增与闭店趋势曲线"
        >
          <defs>
            <linearGradient
              id="homeBlueWave"
              x1="0"
              y1="0"
              x2="390"
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={isDark ? '#38BDF8' : '#60A5FA'} stopOpacity="0.22" />
              <stop offset="50%" stopColor={isDark ? '#3B82F6' : '#2563EB'} stopOpacity="1" />
              <stop offset="100%" stopColor={isDark ? '#60A5FA' : '#3B82F6'} stopOpacity="0.95" />
            </linearGradient>
            <linearGradient
              id="homeRedWave"
              x1="0"
              y1="0"
              x2="390"
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={isDark ? '#FB7185' : '#FDA4AF'} stopOpacity="0.22" />
              <stop offset="52%" stopColor={isDark ? '#F43F5E' : '#E11D48'} stopOpacity="0.92" />
              <stop offset="100%" stopColor={isDark ? '#FDA4AF' : '#FB7185'} stopOpacity="0.88" />
            </linearGradient>
            <filter id="waveGlowBlue" x="-10%" y="-40%" width="120%" height="180%">
              <feGaussianBlur stdDeviation={isDark ? '4' : '2.6'} result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="waveGlowRed" x="-10%" y="-40%" width="120%" height="180%">
              <feGaussianBlur stdDeviation={isDark ? '3.5' : '2.2'} result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 右侧柔和延伸线 */}
          <path
            d="M274 44 C308 52, 344 40, 390 50"
            stroke={isDark ? '#60A5FA' : '#2563EB'}
            strokeOpacity={isDark ? '0.22' : '0.18'}
            strokeWidth="1.2"
          />
          <path
            d="M274 66 C312 60, 346 74, 390 68"
            stroke={isDark ? '#FB7185' : '#E11D48'}
            strokeOpacity={isDark ? '0.22' : '0.18'}
            strokeWidth="1.2"
          />

          {/* 电光蓝主波浪：新增开店 */}
          <path
            d="M0 64 C32 50, 52 28, 88 50 C122 72, 152 84, 188 44 C216 14, 242 30, 274 44"
            stroke="url(#homeBlueWave)"
            strokeWidth="2.2"
            strokeLinecap="round"
            filter="url(#waveGlowBlue)"
          />
          {/* 珊瑚红辅波浪：闭店 */}
          <path
            d="M0 76 C44 60, 76 68, 114 40 C154 14, 186 18, 218 46 C242 66, 256 68, 274 66"
            stroke="url(#homeRedWave)"
            strokeWidth="1.9"
            strokeLinecap="round"
            filter="url(#waveGlowRed)"
          />

          <circle
            cx="274"
            cy="44"
            r="4.5"
            fill={isDark ? '#080B14' : '#EDF1F8'}
            stroke={isDark ? '#60A5FA' : '#2563EB'}
            strokeWidth="2.2"
          />
          <circle
            cx="274"
            cy="66"
            r="4.5"
            fill={isDark ? '#080B14' : '#EDF1F8'}
            stroke={isDark ? '#FB7185' : '#E11D48'}
            strokeWidth="2.2"
          />
        </svg>

        {/* 双线实时数据摘要（新增 / 闭店） */}
        <div className="mt-0.5 flex items-center justify-center gap-5 px-4 text-[11px] tabular-nums">
          <span className={isDark ? 'text-[#8A94A8]' : 'text-[#64748B]'}>
            {trend.latestLabel}新增{' '}
            <b className={isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]'}>
              +{trend.latestOpened} 家
            </b>
          </span>
          <span className={isDark ? 'text-[#8A94A8]' : 'text-[#64748B]'}>
            闭店{' '}
            <b className={isDark ? 'text-[#FB7185]' : 'text-[#E11D48]'}>
              {trend.latestClosed} 家
            </b>
          </span>
        </div>
      </div>

      {/* 4. 4 格精简毛玻璃数据胶囊（替代卡通大色块） */}
      <section className="grid grid-cols-4 gap-2">
        {quickCells.map((cell) => (
          <button
            key={cell.key}
            type="button"
            onClick={() => navigate(cell.to)}
            className={cn(
              'flex flex-col items-center justify-center rounded-[18px] px-2 py-3 text-center transition-transform active:scale-95',
              glassTile
            )}
          >
            <span className={cn('text-[19px] leading-none font-bold tabular-nums', cell.accent)}>
              {cell.value}
            </span>
            <span
              className={cn(
                'mt-1.5 text-[10.5px] font-medium',
                isDark ? 'text-[#8A94A8]' : 'text-[#64748B]'
              )}
            >
              {cell.label}
            </span>
          </button>
        ))}
      </section>

      {/* 4.5 移动端专属门店地理分布热力卡片（实时同步全门店数据，位于「我的核心业务」上方） */}
      <Suspense
        fallback={
          <div
            className={cn(
              'flex h-[280px] items-center justify-center rounded-[26px] text-[12px]',
              glassTile,
              isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'
            )}
          >
            正在加载门店地理分布…
          </div>
        }
      >
        <MobileStoreGeoCard />
      </Suspense>

      {/* 5. 底部大圆角毛玻璃抽屉面板（黑白同构） */}
      <section
        style={{
          background: isDark
            ? 'radial-gradient(circle 190px at 80% 8%, rgba(99, 102, 241, 0.24) 0%, rgba(244, 63, 94, 0.08) 38%, rgba(15, 21, 36, 0.92) 76%)'
            : 'radial-gradient(circle 190px at 80% 8%, rgba(59, 130, 246, 0.14) 0%, rgba(139, 92, 246, 0.07) 38%, rgba(255, 255, 255, 0.84) 76%)'
        }}
        className={cn(
          'rounded-[28px] px-4 pb-4 pt-3 backdrop-blur-2xl',
          isDark
            ? 'border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_20px_48px_-20px_rgba(0,0,0,0.88)]'
            : 'border border-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_20px_44px_-22px_rgba(15,23,42,0.14)]'
        )}
      >
        <div className="mb-2 flex justify-center">
          <Ico
            name="chevron-down"
            size={14}
            className={cn('rotate-180', isDark ? 'text-white/30' : 'text-[#94A3B8]')}
          />
        </div>

        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[13px] font-semibold">我的核心业务</span>
          <button
            type="button"
            onClick={() => navigate('/m-admin/workbench')}
            className={cn(
              'text-[11.5px] font-medium transition',
              isDark ? 'text-[#7C88A1] hover:text-white' : 'text-[#64748B] hover:text-[#0F172A]'
            )}
          >
            全部入口
          </button>
        </div>

        <div
          className={cn(
            'divide-y',
            isDark ? 'divide-white/[0.06]' : 'divide-slate-900/[0.06]'
          )}
        >
          {moduleRows.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() => navigate(row.to)}
              className="flex min-h-[62px] w-full items-center justify-between gap-3 py-3 text-left transition-transform active:scale-[0.985]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-full',
                    isDark
                      ? 'border border-white/[0.08] bg-white/[0.06] text-white'
                      : 'border border-white bg-[#EEF2F9] text-[#1E293B] shadow-[0_4px_10px_-4px_rgba(15,23,42,0.1)]'
                  )}
                >
                  <Ico name={row.icon} size={18} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold">{row.title}</div>
                  <div
                    className={cn(
                      'mt-0.5 truncate text-[11.5px]',
                      isDark ? 'text-[#7C88A1]' : 'text-[#64748B]'
                    )}
                  >
                    {row.sub}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="text-[14px] font-bold">{row.value}</div>
                <div className={cn('mt-0.5 text-[11px] font-semibold', row.deltaColor)}>
                  {row.delta}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 全局快捷搜索抽屉（我的功能 / 待办门店 / 选址消息 / 门店） */}
      <MobileGlobalSearchSheet
        open={searchOpen}
        onOpenChange={setSearchOpen}
        stores={storeRecords}
        todoStores={searchTodoStores}
        entries={searchQuickEntries}
        notifications={myNotifications}
        locationReviews={myLocationReviews}
        onOpenLocationReview={(rev) => openLocationReview(rev)}
      />

      {/* 与 PC 端同步的消息中心抽屉（任务 / 通知双栏，选址直开回复不跳转） */}
      <MobileMailCenterSheet
        open={inboxOpen}
        onOpenChange={setInboxOpen}
        session={session}
        onOpenLocationReview={(rev, ntfId) => openLocationReview(rev, ntfId)}
      />

      {/* 选址点位地图查看与回复弹窗 */}
      <LocationReviewModal
        item={activeLocationReview}
        onClose={() => setActiveLocationReviewFallback(null)}
      />
    </div>
  )
}

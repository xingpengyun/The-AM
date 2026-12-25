import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { departmentByKey } from '@/data/org'
import { useWorkspaceTheme } from '@/lib/theme'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession
} from '@/utils/auth'
import type { DepartmentKey } from '@/types/domain'
import { cn } from '@/lib/utils'

interface WorkbenchItem {
  key: string
  label: string
  desc?: string
  to: string
  icon: IconName
  lightTile: string
  darkTile: string
  allowed: boolean
}

const DEPT_STYLE_MAP: Record<
  DepartmentKey,
  { icon: IconName; lightTile: string; darkTile: string }
> = {
  zhaoshang: {
    icon: 'handshake',
    lightTile: 'bg-indigo-500/[0.11] text-indigo-600',
    darkTile: 'bg-indigo-500/[0.18] text-indigo-300'
  },
  yingjian: {
    icon: 'compass',
    lightTile: 'bg-amber-500/[0.12] text-amber-600',
    darkTile: 'bg-amber-500/[0.18] text-amber-300'
  },
  shichang: {
    icon: 'megaphone',
    lightTile: 'bg-rose-500/[0.11] text-rose-600',
    darkTile: 'bg-rose-500/[0.18] text-rose-300'
  },
  kefu: {
    icon: 'headset',
    lightTile: 'bg-sky-500/[0.12] text-sky-600',
    darkTile: 'bg-sky-500/[0.18] text-sky-300'
  },
  peixun: {
    icon: 'graduation',
    lightTile: 'bg-violet-500/[0.11] text-violet-600',
    darkTile: 'bg-violet-500/[0.18] text-violet-300'
  },
  'yunnan-sysops': {
    icon: 'cpu',
    lightTile: 'bg-cyan-500/[0.12] text-cyan-600',
    darkTile: 'bg-cyan-500/[0.18] text-cyan-300'
  },
  quyu: {
    icon: 'map',
    lightTile: 'bg-emerald-500/[0.12] text-emerald-600',
    darkTile: 'bg-emerald-500/[0.18] text-emerald-300'
  },
  'yunnan-online': {
    icon: 'globe',
    lightTile: 'bg-blue-500/[0.11] text-blue-600',
    darkTile: 'bg-blue-500/[0.18] text-blue-300'
  },
  compliance: {
    icon: 'shield',
    lightTile: 'bg-teal-500/[0.12] text-teal-600',
    darkTile: 'bg-teal-500/[0.18] text-teal-300'
  }
}

const DEPT_GROUPS: Array<{
  id: string
  label: string
  keys: DepartmentKey[]
}> = [
  { id: 'build', label: '拓店筹建', keys: ['zhaoshang', 'yingjian', 'shichang'] },
  { id: 'delivery', label: '交付上线', keys: ['kefu', 'peixun', 'yunnan-sysops'] },
  { id: 'ops', label: '经营风控', keys: ['quyu', 'yunnan-online', 'compliance'] }
]

export default function MobileWorkbenchView() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeGroup, setActiveGroup] = useState<string>('all')

  const canAccessAcademy = canAccessModule('course_manage', session)
  const scope = allowedDepartmentsOf(session)
  const isFullAccess = !scope || scope.length === 0

  const { deptItems, groupTabs, specialItems } = useMemo(() => {
    const canDept = (key: DepartmentKey) => isFullAccess || Boolean(scope?.includes(key))
    const q = query.trim().toLowerCase()

    const availableGroups = DEPT_GROUPS.map((g) => ({
      ...g,
      items: g.keys
        .filter(canDept)
        .map((key) => {
          const d = departmentByKey[key]
          const style = DEPT_STYLE_MAP[key]
          return {
            key: `dept-${key}`,
            label: d.short,
            desc: d.name,
            to: `/dept/${key}`,
            icon: style.icon,
            lightTile: style.lightTile,
            darkTile: style.darkTile,
            allowed: true
          }
        })
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            (item.desc ?? '').toLowerCase().includes(q)
        )
    })).filter((g) => g.items.length > 0)

    const totalVisibleDepts = availableGroups.reduce((sum, g) => sum + g.items.length, 0)
    const tabs =
      availableGroups.length > 1 && totalVisibleDepts > 4
        ? [{ id: 'all', label: '全部' }, ...availableGroups.map((g) => ({ id: g.id, label: g.label }))]
        : []

    const flattenedDepts =
      activeGroup === 'all' || tabs.length === 0
        ? availableGroups.flatMap((g) => g.items)
        : (availableGroups.find((g) => g.id === activeGroup)?.items ?? availableGroups.flatMap((g) => g.items))

    const rawSpecial: WorkbenchItem[] = [
      {
        key: 'academy',
        label: '阿蛮学院',
        desc: '门店课程、考核与荣誉通行证',
        to: '/course-manage',
        icon: 'graduation',
        lightTile: 'bg-indigo-500/[0.12] text-indigo-600',
        darkTile: 'bg-indigo-500/[0.20] text-indigo-300',
        allowed: canAccessAcademy
      },
      {
        key: 'stores',
        label: '全门店管理',
        desc: '跨部门筹建进度与台账',
        to: '/stores',
        icon: 'store',
        lightTile: 'bg-emerald-500/[0.12] text-emerald-600',
        darkTile: 'bg-emerald-500/[0.18] text-emerald-300',
        allowed: canAccessStores(session)
      },
      {
        key: 'inspection',
        label: '督导巡店',
        desc: '现场巡检评分与定位打卡',
        to: '/inspection',
        icon: 'clipboard',
        lightTile: 'bg-amber-500/[0.12] text-amber-600',
        darkTile: 'bg-amber-500/[0.18] text-amber-300',
        allowed: canAccessModule('inspection', session)
      },
      {
        key: 'training',
        label: '加盟商管理',
        desc: '开店排期与培训赋能规划',
        to: '/training',
        icon: 'users',
        lightTile: 'bg-sky-500/[0.12] text-sky-600',
        darkTile: 'bg-sky-500/[0.18] text-sky-300',
        allowed: canAccessModule('training', session)
      }
    ]
    const builtSpecial = rawSpecial
      .filter((item) => item.allowed)
      .filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          (item.desc ?? '').toLowerCase().includes(q)
      )

    return { deptItems: flattenedDepts, groupTabs: tabs, specialItems: builtSpecial }
  }, [isFullAccess, scope, session, query, activeGroup, canAccessAcademy])

  const isEmpty = deptItems.length === 0 && specialItems.length === 0

  const displayName = session?.displayName ?? '伙伴'
  const primaryEntry = specialItems.find((i) => i.key === 'stores') ?? specialItems[0] ?? deptItems[0] ?? null
  const totalModules = deptItems.length + specialItems.length

  const PASTEL_CARDS = [
    {
      cardBg: isDark ? 'bg-[#0087FF]/14' : 'bg-[#E7F3FF]',
      iconBg: isDark ? 'bg-[#0087FF]/24 text-[#7cc4ff]' : 'bg-[#D3EAFF] text-[#0087FF]',
      accentBar: 'bg-[#0087FF]'
    },
    {
      cardBg: isDark ? 'bg-[#FF7D53]/14' : 'bg-[#FFE9E1]',
      iconBg: isDark ? 'bg-[#FF7D53]/24 text-[#ffb499]' : 'bg-[#FFDCD0] text-[#FF7D53]',
      accentBar: 'bg-[#FF7D53]'
    },
    {
      cardBg: isDark ? 'bg-[#9260F4]/14' : 'bg-[#EFEAFF]',
      iconBg: isDark ? 'bg-[#9260F4]/24 text-[#c4b5fd]' : 'bg-[#E2D6FF] text-[#5F33E1]',
      accentBar: 'bg-[#5F33E1]'
    },
    {
      cardBg: isDark ? 'bg-[#10B981]/14' : 'bg-[#E5F7F0]',
      iconBg: isDark ? 'bg-[#10B981]/24 text-[#6ee7b7]' : 'bg-[#CCF0E1] text-[#10B981]',
      accentBar: 'bg-[#10B981]'
    }
  ] as const

  const GROUP_BADGES = [
    isDark ? 'bg-[#F478B8]/18 text-[#F478B8]' : 'bg-[#FFE4F2] text-[#F478B8]',
    isDark ? 'bg-[#9260F4]/18 text-[#c4b5fd]' : 'bg-[#EDE4FF] text-[#9260F4]',
    isDark ? 'bg-[#FF9142]/18 text-[#ffb884]' : 'bg-[#FFE6D4] text-[#FF9142]',
    isDark ? 'bg-[#0087FF]/18 text-[#7cc4ff]' : 'bg-[#E3F2FF] text-[#0087FF]'
  ] as const

  return (
    <div
      className={cn(
        'relative min-h-[100dvh] w-full overflow-x-hidden',
        isDark ? 'bg-[#09090b] text-white' : 'bg-white text-[#24252C]'
      )}
    >
      {/* 与阿蛮学院完全同源的弥散柔光背景（顶部留纯白/纯黑与 iOS 灵动岛 / Android 状态栏零色差融合） */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle 220px at 8% 30%, rgba(167, 243, 208, 0.22) 0%, transparent 70%), radial-gradient(circle 240px at 94% 34%, rgba(254, 240, 138, 0.24) 0%, transparent 70%), radial-gradient(circle 260px at 86% 78%, rgba(237, 232, 255, 0.55) 0%, transparent 74%), radial-gradient(circle 220px at 14% 84%, rgba(252, 231, 243, 0.28) 0%, transparent 72%)'
        }}
        className={cn(
          'pointer-events-none fixed inset-0 z-0',
          isDark ? 'opacity-15' : 'opacity-95'
        )}
      />

      <div
        className="relative z-10 mx-auto w-full max-w-xl space-y-5 px-4 pb-32"
        style={{ paddingTop: 'max(18px, calc(12px + env(safe-area-inset-top, 0px)))' }}
      >
        {/* 顶栏：左侧主紫空间切换器 + 右侧纯白圆形搜索按钮 */}
        <header className="flex items-center justify-between gap-3">
          {canAccessAcademy ? (
            <div
              role="tablist"
              aria-label="空间切换"
              className={cn(
                'inline-flex items-center rounded-full p-1 text-[12px] font-semibold',
                isDark ? 'bg-[#1a1a1d]' : 'bg-[#EDE8FF]'
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="rounded-full bg-[#5F33E1] px-3.5 py-1 text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.52)]"
              >
                工作台
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                onClick={() => navigate('/course-manage')}
                className={cn(
                  'rounded-full px-3.5 py-1 transition-colors active:scale-95',
                  isDark ? 'text-white/65 hover:text-white' : 'text-[#5F33E1]'
                )}
              >
                阿蛮学院
              </button>
            </div>
          ) : (
            <h1 className="text-[20px] font-bold tracking-[-0.02em]">工作台</h1>
          )}

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => {
                const next = !v
                if (!next) setQuery('')
                return next
              })
            }}
            aria-label="搜索模块"
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full transition-all active:scale-90',
              searchOpen || query
                ? 'bg-[#5F33E1] text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.58)]'
                : isDark
                  ? 'bg-[#1a1a1d] text-white/75'
                  : 'bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)]'
            )}
          >
            <Ico name="search" size={16} />
          </button>
        </header>

        {/* 可展开纯白圆角搜索栏 */}
        {searchOpen ? (
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-[18px] px-4 py-2.5',
              isDark
                ? 'bg-[#1a1a1d] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                : 'bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
            )}
          >
            <Ico name="search" size={15} className="shrink-0 text-[#5F33E1]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索部门、门店或功能…"
              className={cn(
                'w-full bg-transparent text-[14px] outline-none placeholder:text-[13px]',
                isDark
                  ? 'text-white placeholder:text-white/40'
                  : 'text-[#24252C] placeholder:text-[#6E6A7C]'
              )}
            />
          </div>
        ) : null}

        {/* 头像问候行（与阿蛮学院首页完全对称） */}
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#5F33E1] to-[#9260F4] text-[15px] font-bold text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.55)]">
              {displayName.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <p className={cn('text-[12px] font-medium', isDark ? 'text-white/55' : 'text-[#6E6A7C]')}>
                你好！
              </p>
              <h2 className="truncate text-[19px] font-bold leading-tight tracking-[-0.02em]">
                {displayName}
              </h2>
            </div>
          </div>
        </div>

        {/* 主紫工作台总览大卡（与学院首页 #5F33E1 Hero Card 100% 统一风格） */}
        <div className="relative flex items-center justify-between gap-4 overflow-hidden rounded-[24px] bg-[#5F33E1] p-5 text-white shadow-[0_16px_34px_-12px_rgba(95,51,225,0.55)]">
          <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start gap-4">
            <div className="space-y-1">
              <p className="text-[14.5px] font-medium leading-snug text-white/95">
                已就绪 <span className="font-bold tabular-nums">{totalModules}</span> 项业务入口
              </p>
              <p className="text-[11.5px] text-white/75">
                <span className="tabular-nums">{deptItems.length}</span> 个业务部门 ·{' '}
                <span className="tabular-nums">{specialItems.length}</span> 项专项模块
              </p>
            </div>
            {primaryEntry ? (
              <button
                type="button"
                onClick={() => navigate(primaryEntry.to)}
                className="rounded-[12px] bg-[#EEE9FF] px-4 py-2 text-[13px] font-bold text-[#5F33E1] shadow-sm transition-transform active:scale-95"
              >
                进入{primaryEntry.label}
              </button>
            ) : null}
          </div>

          <div className="relative z-10 grid h-[74px] w-[74px] shrink-0 place-items-center rounded-full border-[6px] border-white/25 bg-white/10">
            <div className="text-center leading-none">
              <span className="block text-[20px] font-bold tabular-nums text-white">
                {totalModules}
              </span>
              <span className="mt-0.5 block text-[9.5px] font-medium text-white/80">模块</span>
            </div>
          </div>
        </div>

        {isEmpty ? (
          <div
            className={cn(
              'rounded-[18px] p-12 text-center text-[13px]',
              isDark
                ? 'bg-[#1a1a1d] text-white/45'
                : 'bg-white text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
            )}
          >
            未找到匹配模块
          </div>
        ) : (
          <div className="space-y-6">
            {/* 专项模块：横向淡彩大圆角卡片（与学院「学习中」完全一致的 In Progress 风格） */}
            {specialItems.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center gap-2 px-0.5">
                  <h3 className="text-[18px] font-bold tracking-[-0.02em]">专项模块</h3>
                  <span
                    className={cn(
                      'grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                      isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
                    )}
                  >
                    {specialItems.length}
                  </span>
                </div>

                <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 no-scrollbar">
                  {specialItems.map((item, idx) => {
                    const pal = PASTEL_CARDS[idx % PASTEL_CARDS.length]
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => navigate(item.to)}
                        className={cn(
                          'flex min-h-[124px] w-[196px] shrink-0 flex-col justify-between rounded-[20px] p-4 text-left transition-transform duration-150 active:scale-[0.98]',
                          pal.cardBg
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'truncate text-[11px] font-medium',
                              isDark ? 'text-white/60' : 'text-[#6E6A7C]'
                            )}
                          >
                            快捷入口
                          </span>
                          <span
                            className={cn(
                              'grid h-8 w-8 shrink-0 place-items-center rounded-[10px]',
                              pal.iconBg
                            )}
                          >
                            <Ico name={item.icon} size={16} strokeWidth={1.85} />
                          </span>
                        </div>

                        <div className="mt-2">
                          <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">
                            {item.label}
                          </p>
                          {item.desc ? (
                            <p
                              className={cn(
                                'mt-0.5 line-clamp-1 text-[11.5px]',
                                isDark ? 'text-white/55' : 'text-[#6E6A7C]'
                              )}
                            >
                              {item.desc}
                            </p>
                          ) : null}
                        </div>

                        <div
                          className={cn(
                            'mt-3 h-[5px] w-full overflow-hidden rounded-full',
                            isDark ? 'bg-white/12' : 'bg-white'
                          )}
                        >
                          <div className={cn('h-full w-2/3 rounded-full', pal.accentBar)} />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : null}

            {/* 业务部门：Task Groups 独立纯白大圆角卡片 + 淡紫分组筛选胶囊 */}
            {deptItems.length > 0 ? (
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[18px] font-bold tracking-[-0.02em]">业务部门</h3>
                    <span
                      className={cn(
                        'grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                        isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
                      )}
                    >
                      {deptItems.length}
                    </span>
                  </div>
                </div>

                {groupTabs.length > 0 ? (
                  <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 no-scrollbar">
                    {groupTabs.map((tab) => {
                      const active = activeGroup === tab.id
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveGroup(tab.id)}
                          className={cn(
                            'shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95',
                            active
                              ? 'bg-[#5F33E1] text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.5)]'
                              : isDark
                                ? 'bg-[#5F33E1]/18 text-[#c4b5fd]'
                                : 'bg-[#EDE8FF] text-[#5F33E1]'
                          )}
                        >
                          {tab.label}
                        </button>
                      )
                    })}
                  </div>
                ) : null}

                <div className="space-y-3">
                  {deptItems.map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className={cn(
                        'flex min-h-[68px] w-full items-center justify-between gap-3.5 rounded-[18px] px-4 py-3.5 text-left transition-transform duration-150 active:scale-[0.985]',
                        isDark
                          ? 'bg-[#1a1a1d] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                          : 'bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className={cn(
                            'grid h-10 w-10 shrink-0 place-items-center rounded-[12px]',
                            GROUP_BADGES[idx % GROUP_BADGES.length]
                          )}
                        >
                          <Ico name={item.icon} size={19} strokeWidth={1.85} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">
                            {item.label}
                          </div>
                          {item.desc ? (
                            <div
                              className={cn(
                                'mt-0.5 truncate text-[11.5px]',
                                isDark ? 'text-white/50' : 'text-[#6E6A7C]'
                              )}
                            >
                              {item.desc}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'grid h-8 w-8 shrink-0 place-items-center rounded-full',
                          isDark ? 'bg-[#5F33E1]/20 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
                        )}
                      >
                        <Ico name="chevron-right" size={15} />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}

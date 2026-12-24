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

  return (
    <div
      className={cn(
        'relative min-h-[100dvh] w-full overflow-x-hidden',
        isDark ? 'bg-[#09090b] text-white' : 'bg-[#f4f4f5] text-[#18181b]'
      )}
    >
      <div
        className="mx-auto w-full max-w-xl space-y-5 px-4 pb-32"
        style={{ paddingTop: 'max(18px, calc(12px + env(safe-area-inset-top, 0px)))' }}
      >

        {/* 顶栏：左侧原生空间切换器 + 右侧极简搜索按钮 */}
        <header className="flex items-center justify-between gap-3">
          {canAccessAcademy ? (
            <div
              role="tablist"
              aria-label="空间切换"
              className={cn(
                'inline-flex items-center rounded-full p-1 text-[12px] font-medium',
                isDark ? 'bg-[#1a1a1d]' : 'bg-[#ebecef]'
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="rounded-full bg-[var(--primary,#4f46e5)] px-3.5 py-1 text-white shadow-[0_2px_8px_rgba(79,70,229,0.28)]"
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
                  isDark ? 'text-white/60 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                )}
              >
                阿蛮学院
              </button>
            </div>
          ) : (
            <h1 className="text-[20px] font-bold tracking-tight">工作台</h1>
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
              'grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors active:scale-90',
              searchOpen || query
                ? 'bg-[var(--primary,#4f46e5)] text-white'
                : isDark
                  ? 'bg-[#1a1a1d] text-white/70'
                  : 'bg-white text-zinc-600 shadow-[0_2px_10px_rgba(24,24,27,0.06)]'
            )}
          >
            <Ico name="search" size={16} />
          </button>
        </header>

        {/* 可展开极简搜索栏 */}
        {searchOpen ? (
          <div className="relative">
            <span
              className={cn(
                'pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2',
                isDark ? 'text-white/40' : 'text-zinc-400'
              )}
            >
              <Ico name="search" size={15} />
            </span>
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索部门、门店或功能…"
              className={cn(
                'h-10 w-full rounded-full pr-4 pl-9 text-[13.5px] outline-none transition-colors placeholder:text-[13px]',
                isDark
                  ? 'bg-[#1a1a1d] text-white placeholder:text-white/40'
                  : 'bg-white text-[#18181b] shadow-[0_4px_16px_-6px_rgba(24,24,27,0.06)] placeholder:text-zinc-400'
              )}
            />
          </div>
        ) : null}

        {isEmpty ? (
          <div
            className={cn(
              'rounded-[22px] p-12 text-center text-[13px]',
              isDark ? 'bg-[#1a1a1d] text-white/45' : 'bg-white text-zinc-400'
            )}
          >
            未找到匹配模块
          </div>
        ) : (
          <div className="space-y-6">
            {/* 核心业务部门：大图标自适应宫格（按个人授权动态适配 2/3 列，大气直观） */}
            {deptItems.length > 0 ? (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span
                    className={cn(
                      'font-mono text-[10px] font-semibold tracking-[0.14em] uppercase',
                      isDark ? 'text-white/45' : 'text-zinc-400'
                    )}
                  >
                    业务部门
                  </span>
                  {groupTabs.length > 0 ? (
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {groupTabs.map((tab) => {
                        const active = activeGroup === tab.id
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveGroup(tab.id)}
                            className={cn(
                              'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                              active
                                ? 'bg-[var(--primary,#4f46e5)] text-white'
                                : isDark
                                  ? 'text-white/50 hover:text-white/80'
                                  : 'text-zinc-500 hover:text-zinc-800'
                            )}
                          >
                            {tab.label}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>

                <div
                  className={cn(
                    'grid gap-x-2 gap-y-5 rounded-[24px] px-3 py-5',
                    deptItems.length <= 2 ? 'grid-cols-2' : 'grid-cols-3',
                    isDark
                      ? 'bg-[#1a1a1d] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                      : 'bg-white shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)]'
                  )}
                >
                  {deptItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="group flex flex-col items-center gap-2.5 rounded-2xl py-1 transition-transform active:scale-95"
                    >
                      <span
                        className={cn(
                          'grid h-14 w-14 place-items-center rounded-[18px] transition-transform duration-150 group-active:scale-95',
                          isDark ? item.darkTile : item.lightTile
                        )}
                      >
                        <Ico name={item.icon} size={26} strokeWidth={1.85} />
                      </span>
                      <span
                        className={cn(
                          'max-w-full truncate px-1 text-[12.5px] font-semibold tracking-tight',
                          isDark ? 'text-white/90' : 'text-zinc-800'
                        )}
                      >
                        {deptItems.length <= 2 ? item.desc : item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {/* 常用专项：大图标原生分组列表 */}
            {specialItems.length > 0 ? (
              <section className="space-y-2.5">
                <span
                  className={cn(
                    'block px-1 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase',
                    isDark ? 'text-white/45' : 'text-zinc-400'
                  )}
                >
                  专项模块
                </span>
                <div
                  className={cn(
                    'divide-y overflow-hidden rounded-[24px]',
                    isDark
                      ? 'divide-white/[0.06] bg-[#1a1a1d] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                      : 'divide-black/[0.06] bg-white shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)]'
                  )}
                >
                  {specialItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className={cn(
                        'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:scale-[0.99]',
                        isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.03]'
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-11 w-11 shrink-0 place-items-center rounded-[14px]',
                          isDark ? item.darkTile : item.lightTile
                        )}
                      >
                        <Ico name={item.icon} size={21} strokeWidth={1.85} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14.5px] font-semibold">{item.label}</div>
                        {item.desc ? (
                          <div
                            className={cn(
                              'mt-0.5 truncate text-[12px]',
                              isDark ? 'text-white/45' : 'text-zinc-500'
                            )}
                          >
                            {item.desc}
                          </div>
                        ) : null}
                      </div>
                      <Ico
                        name="chevron-right"
                        size={16}
                        className={cn('shrink-0', isDark ? 'text-white/30' : 'text-zinc-400')}
                      />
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

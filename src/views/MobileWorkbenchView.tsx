import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import CartoonModuleIcon, { type CartoonIconKind } from '@/components/CartoonModuleIcon'
import Ico from '@/components/Ico'
import { departmentByKey } from '@/data/org'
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
  cartoonKind: CartoonIconKind
  tileBgClass: string
  allowed: boolean
}

interface WorkbenchGroup {
  id: string
  title: string
  items: WorkbenchItem[]
}

const DEPT_CARTOON_MAP: Record<DepartmentKey, CartoonIconKind> = {
  zhaoshang: 'zhaoshang',
  yingjian: 'yingjian',
  shichang: 'shichang',
  kefu: 'kefu',
  peixun: 'peixun',
  'yunnan-sysops': 'sysops',
  quyu: 'quyu',
  'yunnan-online': 'online',
  compliance: 'compliance'
}

const DEPT_GROUPS: Array<{
  id: string
  title: string
  keys: DepartmentKey[]
  tileBgClass: string
}> = [
  {
    id: 'build',
    title: '拓店与筹建前',
    keys: ['zhaoshang', 'yingjian', 'shichang'],
    tileBgClass:
      'bg-gradient-to-b from-sky-50 to-indigo-50/90 dark:from-sky-400/18 dark:to-indigo-500/14'
  },
  {
    id: 'delivery',
    title: '交付与上线',
    keys: ['kefu', 'peixun', 'yunnan-sysops'],
    tileBgClass:
      'bg-gradient-to-b from-emerald-50 to-teal-50/90 dark:from-emerald-400/18 dark:to-teal-500/14'
  },
  {
    id: 'ops',
    title: '经营与风控',
    keys: ['quyu', 'yunnan-online', 'compliance'],
    tileBgClass:
      'bg-gradient-to-b from-amber-50 to-orange-50/90 dark:from-amber-400/18 dark:to-orange-500/14'
  }
]

export default function MobileWorkbenchView() {
  const navigate = useNavigate()
  const session = getSession()
  const [query, setQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>('all')

  const scope = allowedDepartmentsOf(session)
  const isFullAccess = !scope || scope.length === 0
  const roleLabel =
    session?.role === 'admin'
      ? '全权限'
      : session?.role === 'dept_admin'
        ? '部门管理员'
        : '部门成员'

  const { deptGroups, specialItems } = useMemo(() => {
    const canDept = (key: DepartmentKey) => isFullAccess || Boolean(scope?.includes(key))
    const q = query.trim().toLowerCase()

    const builtDeptGroups: WorkbenchGroup[] = DEPT_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      items: g.keys
        .map((key) => {
          const d = departmentByKey[key]
          return {
            key: `dept-${key}`,
            label: d.short,
            desc: d.name,
            to: `/dept/${key}`,
            cartoonKind: DEPT_CARTOON_MAP[key],
            tileBgClass: g.tileBgClass,
            allowed: canDept(key)
          }
        })
        .filter((item) => item.allowed)
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            (item.desc ?? '').toLowerCase().includes(q)
        )
    })).filter((g) => g.items.length > 0)

    const builtSpecial: WorkbenchItem[] = [
      {
        key: 'stores',
        label: '全门店管理',
        desc: '跨部门门店进度与台账追踪',
        to: '/stores',
        cartoonKind: 'stores',
        tileBgClass: 'bg-gradient-to-b from-indigo-50 to-sky-50/90 dark:from-indigo-500/18 dark:to-sky-500/14',
        allowed: canAccessStores(session)
      },
      {
        key: 'inspection',
        label: '督导巡店',
        desc: '现场巡检评分与定位打卡',
        to: '/inspection',
        cartoonKind: 'inspection',
        tileBgClass: 'bg-gradient-to-b from-sky-50 to-cyan-50/90 dark:from-sky-500/18 dark:to-cyan-500/14',
        allowed: canAccessModule('inspection', session)
      },
      {
        key: 'training',
        label: '加盟商管理',
        desc: '开店排期与培训赋能规划',
        to: '/training',
        cartoonKind: 'training',
        tileBgClass: 'bg-gradient-to-b from-violet-50 to-purple-50/90 dark:from-violet-500/18 dark:to-purple-500/14',
        allowed: canAccessModule('training', session)
      },
      {
        key: 'course-manage',
        label: '阿蛮学院',
        desc: '移动端课程学习与考试',
        to: '/course-manage',
        cartoonKind: 'academy',
        tileBgClass: 'bg-gradient-to-b from-rose-50 to-pink-50/90 dark:from-rose-500/18 dark:to-pink-500/14',
        allowed: canAccessModule('course_manage', session)
      }
    ]
      .filter((item) => item.allowed)
      .filter(
        (item) =>
          !q ||
          item.label.toLowerCase().includes(q) ||
          (item.desc ?? '').toLowerCase().includes(q)
      )

    return { deptGroups: builtDeptGroups, specialItems: builtSpecial }
  }, [isFullAccess, scope, session, query])

  const filterChips = useMemo(() => {
    const chips = [{ id: 'all', label: '全部' }]
    for (const g of deptGroups) {
      chips.push({ id: g.id, label: g.title })
    }
    if (specialItems.length > 0) {
      chips.push({ id: 'special', label: '常用专项' })
    }
    return chips
  }, [deptGroups, specialItems.length])

  const visibleDeptGroups =
    activeFilter === 'all'
      ? deptGroups
      : activeFilter === 'special'
        ? []
        : deptGroups.filter((g) => g.id === activeFilter)

  const showSpecial =
    specialItems.length > 0 && (activeFilter === 'all' || activeFilter === 'special')

  const isEmpty = visibleDeptGroups.length === 0 && !showSpecial

  return (
    <div className="relative min-h-full w-full overflow-x-hidden">
      {/* 顶部通透大气渐变光晕（参考 Canva 移动端浅色呼吸感） */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-sky-400/14 via-indigo-400/8 to-transparent dark:from-indigo-500/18 dark:via-sky-500/8 dark:to-transparent"
      />

      <div
        className="relative mx-auto w-full max-w-2xl space-y-5 px-4 pb-32 sm:px-6 md:max-w-4xl md:space-y-6 md:px-8 lg:max-w-5xl"
        style={{ paddingTop: 'max(18px, calc(12px + env(safe-area-inset-top, 0px)))' }}
      >
        {/* 问候与角色标签 */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-medium text-[var(--ink-3)]">
              {session?.displayName ? `你好，${session.displayName}` : '欢迎回来'}
            </p>
            <h1 className="mt-0.5 text-[24px] font-bold tracking-tight text-[var(--ink)]">
              今天处理哪项业务？
            </h1>
          </div>
          <span className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--primary)] shadow-[0_2px_10px_rgba(15,23,42,0.06)] dark:bg-white/[0.08]">
            {roleLabel}
          </span>
        </header>

        {/* 悬浮搜索栏 */}
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--ink-3)]">
            <Ico name="search" size={17} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索部门、门店或功能模块…"
            className="h-12 w-full rounded-2xl bg-[var(--surface)] pr-4 pl-11 text-[15px] text-[var(--ink)] shadow-[0_6px_24px_-6px_rgba(15,23,42,0.10)] outline-none transition-shadow focus:shadow-[0_8px_28px_-6px_rgba(79,70,229,0.22)] placeholder:text-[13.5px] placeholder:text-[var(--ink-3)] dark:bg-[#1C222D] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_28px_-12px_rgba(0,0,0,0.65)]"
          />
        </div>

        {/* 横向分类筛选胶囊 */}
        {filterChips.length > 1 ? (
          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
            {filterChips.map((chip) => {
              const isSelected = activeFilter === chip.id
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveFilter(chip.id)}
                  className={cn(
                    'shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all active:scale-95',
                    isSelected
                      ? 'bg-[var(--primary)] text-white shadow-[0_4px_12px_-2px_rgba(79,70,229,0.4)]'
                      : 'bg-[var(--surface)] text-[var(--ink-2,var(--ink))] shadow-[0_2px_8px_rgba(15,23,42,0.05)] dark:bg-white/[0.07] dark:text-[var(--ink-2)]'
                  )}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        ) : null}

        {isEmpty ? (
          <div className="rounded-2xl bg-[var(--surface)] p-10 text-center text-[13.5px] text-[var(--ink-3)] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.10)] dark:bg-[#141820]">
            没有找到匹配的模块
          </div>
        ) : (
          <div className="space-y-6">
            {/* 部门入口：手机端通栏 3 列开放网格；平板端三组并排成 3 列平衡布局，消除右侧留白 */}
            {visibleDeptGroups.length > 0 ? (
              <div
                className={cn(
                  'grid gap-6',
                  visibleDeptGroups.length > 1
                    ? 'grid-cols-1 md:grid-cols-3 md:gap-4'
                    : 'grid-cols-1'
                )}
              >
                {visibleDeptGroups.map((group) => (
                  <section
                    key={group.id}
                    className={cn(
                      visibleDeptGroups.length > 1 &&
                        'md:rounded-3xl md:bg-[var(--surface)]/80 md:p-5 md:shadow-[0_8px_28px_-12px_rgba(15,23,42,0.08)] md:dark:bg-[#141820]/85'
                    )}
                  >
                    <h2 className="mb-3.5 px-0.5 text-[13.5px] font-semibold text-[var(--ink)]">
                      {group.title}
                    </h2>
                    <div className="grid grid-cols-3 gap-x-2 gap-y-4">
                      {group.items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => navigate(item.to)}
                          className="group flex flex-col items-center gap-2 rounded-2xl py-1 transition-transform active:scale-95"
                        >
                          <span
                            className={cn(
                              'flex h-[58px] w-[58px] items-center justify-center rounded-[18px] shadow-[0_6px_18px_-4px_rgba(15,23,42,0.10),inset_0_1px_0_rgba(255,255,255,0.9)] transition-transform group-hover:scale-105 md:h-[62px] md:w-[62px] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_8px_20px_-6px_rgba(0,0,0,0.45)]',
                              item.tileBgClass
                            )}
                          >
                            <CartoonModuleIcon kind={item.cartoonKind} size={36} />
                          </span>
                          <span className="max-w-full truncate px-1 text-[12.5px] font-medium text-[var(--ink)]">
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : null}

            {/* 常用专项：手机端清爽列表卡；平板端双列卡片网格 */}
            {showSpecial ? (
              <section>
                <h2 className="mb-3 px-0.5 text-[13.5px] font-semibold text-[var(--ink)]">
                  常用专项
                </h2>
                <div className="grid grid-cols-1 overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[0_8px_24px_-10px_rgba(15,23,42,0.08)] sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:shadow-none dark:bg-[#141820] sm:dark:bg-transparent">
                  {specialItems.map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className={cn(
                        'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-all active:scale-[0.985] active:bg-black/[0.03] sm:rounded-2xl sm:bg-[var(--surface)] sm:shadow-[0_8px_24px_-10px_rgba(15,23,42,0.08)] dark:active:bg-white/[0.04] sm:dark:bg-[#141820]',
                        idx > 0 && 'border-t border-[var(--line-soft)] sm:border-t-0'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
                          item.tileBgClass
                        )}
                      >
                        <CartoonModuleIcon kind={item.cartoonKind} size={28} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold text-[var(--ink)]">
                          {item.label}
                        </div>
                        {item.desc ? (
                          <div className="mt-0.5 truncate text-[12px] text-[var(--ink-3)]">
                            {item.desc}
                          </div>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[var(--ink-3)]">
                        <Ico name="chevron-right" size={16} />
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

import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { springSnappy } from '@/lib/motion'
import {
  customStageDisplayOf,
  departmentByKey,
  routeStageKeyOf,
  taskStagesOfDepartment
} from '@/data/org'
import {
  countGroupedPatrolReports,
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports
} from '@/data/patrol-reports'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { useStores } from '@/services/taskRecordStore'
import type { DepartmentKey } from '@/types/domain'
import { allowedDepartmentsOf, canAccessModule, getSession } from '@/utils/auth'
import MobileBottomSheet from '../components/MobileBottomSheet'
import { setMobileQuickShortcut, useMobileQuickShortcut } from '../shortcut'

type GroupFilter = 'all' | 'build' | 'delivery' | 'ops'

let savedWorkbenchScrollY = 0
let savedWorkbenchGroup: GroupFilter = 'all'

interface DeptSubFeature {
  key: string
  label: string
  icon: IconName
  to: string
}

interface DeptCardItem {
  key: DepartmentKey
  short: string
  name: string
  groupLabel: string
  storeCount: number
  icon: IconName
  subFeatures: DeptSubFeature[]
}

function subFeatureIconFor(deptKey: DepartmentKey, stageKey: string, label: string): IconName {
  if (stageKey === 'self_check') return 'clipboard'
  if (label.includes('行程') || label.includes('排期') || label.includes('规划')) return 'calendar'
  if (label.includes('图纸')) return 'ruler'
  if (label.includes('巡店') || label.includes('巡检')) return 'shield'
  if (label.includes('美团') || label.includes('线上')) return 'globe'
  if (label.includes('推广') || label.includes('营销')) return 'megaphone'
  if (label.includes('培训')) return 'graduation'
  if (label.includes('续约') || label.includes('退出') || label.includes('转让')) return 'refresh'
  if (label.includes('任务')) return 'clipboard'
  if (label.includes('其他')) return 'more'
  return DEPT_ICONS[deptKey]
}

function buildDeptSubFeatures(deptKey: DepartmentKey): DeptSubFeature[] {
  const deptStages = taskStagesOfDepartment(deptKey)
  const list: DeptSubFeature[] = deptStages.map((st) => {
    const custom = customStageDisplayOf(deptKey, st.key)
    const label = custom?.name || st.name || st.no
    const routeStage = routeStageKeyOf(deptKey, st.key, deptStages)
    return {
      key: `${deptKey}-${st.key}`,
      label,
      icon: subFeatureIconFor(deptKey, st.key, label),
      to: `/dept/${deptKey}?stage=${routeStage}`
    }
  })

  if (deptKey === 'quyu') {
    const quyuExtraItems: DeptSubFeature[] = [
      {
        key: 'quyu-patrol-reports',
        label: '巡店报告',
        icon: 'shield',
        to: '/dept/quyu?stage=patrol_reports'
      },
      {
        key: 'quyu-self-check',
        label: '门店自检',
        icon: 'clipboard',
        to: '/dept/quyu?stage=self_check'
      }
    ]
    const otherIdx = deptStages.findIndex((st) => st.key === 's10')
    if (otherIdx >= 0) {
      list.splice(otherIdx, 0, ...quyuExtraItems)
    } else {
      list.push(...quyuExtraItems)
    }
  }

  return list
}

const DEPT_ICONS: Record<DepartmentKey, IconName> = {
  zhaoshang: 'handshake',
  yingjian: 'compass',
  shichang: 'megaphone',
  kefu: 'headset',
  peixun: 'graduation',
  quyu: 'map',
  'yunnan-online': 'globe',
  compliance: 'shield'
}

const GROUP_MAP: Record<Exclude<GroupFilter, 'all'>, DepartmentKey[]> = {
  build: ['zhaoshang', 'yingjian', 'shichang'],
  delivery: ['kefu', 'peixun'],
  ops: ['quyu', 'yunnan-online', 'compliance']
}

const ALL_DEPTS: DepartmentKey[] = [
  'zhaoshang',
  'yingjian',
  'shichang',
  'kefu',
  'peixun',
  'quyu',
  'yunnan-online',
  'compliance'
]

/** 克制高级的金属/玻璃折光卡面色阶（黑白双主题通用，彻底杜绝卡通糖果色） */
const DEPT_CARD_GRADIENTS = [
  'linear-gradient(125deg, #DCE8FF 0%, #5B94FF 28%, #2563EB 68%, #1034A6 100%)',
  'linear-gradient(125deg, #E2E8F0 0%, #64748B 30%, #334155 70%, #0F172A 100%)',
  'linear-gradient(125deg, #E0E7FF 0%, #818CF8 30%, #4F46E5 70%, #27227A 100%)',
  'linear-gradient(125deg, #CCFBF1 0%, #2DD4BF 28%, #0F766E 70%, #11423F 100%)'
] as const

/**
 * Tab 2 工作台（黑白 100% 同构 · 统一双层实体折光卡片体系）：
 * 1. 顶部居中标题 + 右侧自定义底栏 `+` 快捷直达入口
 * 2. 横向置顶实体风毛玻璃卡片轮播（虚线 `+` 自定义位 + 暗酒红「现场巡店」+ 钴蓝冷绿「阿蛮学院」）
 * 3. 所有已授权业务部门统一采用同款双层实体折光渐变大卡 + 毛玻璃底条（上下风格 100% 统一）
 */
export default function MobileWorkbenchPage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const allStores = useStores()
  const patrolReports = usePatrolReports()
  const patrolScope = usePatrolAccessScope()
  const scopedPatrolCount = useMemo(
    () =>
      countGroupedPatrolReports(
        patrolReports.filter((r) => !isSelfCheckReport(r) && patrolScope.matchesReport(r))
      ),
    [patrolReports, patrolScope]
  )
  const scope = allowedDepartmentsOf(session)
  const isFullAccess = scope === null
  const canAccessAcademy = canAccessModule('course_manage', session)
  const canAccessPatrol = canAccessModule('patrol', session)
  const { activeKey: shortcutKey, activeOption, options: shortcutOptions } = useMobileQuickShortcut()

  const [activeGroup, setActiveGroup] = useState<GroupFilter>(() => savedWorkbenchGroup)
  const [shortcutSheetOpen, setShortcutSheetOpen] = useState(false)

  useEffect(() => {
    savedWorkbenchGroup = activeGroup
  }, [activeGroup])

  useLayoutEffect(() => {
    if (savedWorkbenchScrollY <= 0) return
    const targetY = savedWorkbenchScrollY
    window.scrollTo(0, targetY)
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo(0, targetY)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const onScroll = () => {
      savedWorkbenchScrollY = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const { visibleGroupChips, deptCards } = useMemo(() => {
    const canDept = (k: DepartmentKey) => isFullAccess || Boolean(scope?.includes(k))
    const allAllowedDepts = ALL_DEPTS.filter(canDept)

    const nonEmptyGroups: Array<{ id: Exclude<GroupFilter, 'all'>; label: string }> = [
      { id: 'build' as const, label: '拓店筹建' },
      { id: 'delivery' as const, label: '开店交付' },
      { id: 'ops' as const, label: '运营督导' }
    ].filter((g) => GROUP_MAP[g.id].some(canDept))

    const chips: Array<{ id: GroupFilter; label: string }> =
      nonEmptyGroups.length > 1 && allAllowedDepts.length > 4
        ? [{ id: 'all', label: '全部' }, ...nonEmptyGroups]
        : []

    const countByDept = new Map<DepartmentKey, number>()
    for (const s of allStores) {
      countByDept.set(s.dept, (countByDept.get(s.dept) ?? 0) + 1)
    }

    const effectiveGroup: GroupFilter =
      chips.length > 0 && chips.some((c) => c.id === activeGroup) ? activeGroup : 'all'
    const keys = effectiveGroup === 'all' ? ALL_DEPTS : GROUP_MAP[effectiveGroup]
    const cards = keys
      .filter(canDept)
      .map<DeptCardItem>((key) => {
        const d = departmentByKey[key]
        const groupLabel = GROUP_MAP.build.includes(key)
          ? '拓店筹建'
          : GROUP_MAP.delivery.includes(key)
            ? '开店交付'
            : '运营督导'
        return {
          key,
          short: d.short,
          name: d.name,
          groupLabel,
          storeCount: countByDept.get(key) ?? 0,
          icon: DEPT_ICONS[key],
          subFeatures: buildDeptSubFeatures(key)
        }
      })

    return { visibleGroupChips: chips, deptCards: cards }
  }, [allStores, activeGroup, isFullAccess, scope])

  const displayName = session?.displayName ?? '伙伴'

  const glassPanel = 'm-surface-card m-virt-card'

  return (
    <div className="space-y-5">
      {/* 顶部标题 + 自定义底栏快捷入口触发钮 */}
      <header className="flex items-center justify-between pt-1">
        <div className="w-10" aria-hidden="true" />
        <h1 className="text-[14px] font-semibold tracking-[0.16em] uppercase text-[var(--ink)]">
          工作台
        </h1>
        <button
          type="button"
          aria-label="自定义底栏快捷直达"
          title={activeOption ? `底栏快捷直达：${activeOption.label}` : '自定义底栏快捷直达'}
          onClick={() => setShortcutSheetOpen(true)}
          className="m-surface-pill grid h-9 w-9 place-items-center rounded-full text-[var(--primary)] transition-transform duration-150 active:scale-90"
        >
          <Ico name="sliders" size={16} />
        </button>
      </header>

      {/* 置顶实体卡片轮播（左侧虚线 `+` 可直接自定义底栏快捷直达） */}
      {canAccessPatrol || canAccessAcademy ? (
        <section className="-mx-4 flex items-stretch gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            aria-label="自定义底栏快捷直达"
            onClick={() => setShortcutSheetOpen(true)}
            className={cn(
              'grid w-[52px] shrink-0 place-items-center rounded-[20px] border border-dashed transition-transform duration-150 active:scale-95',
              isDark
                ? 'border-white/18 bg-white/[0.03] text-white/70'
                : 'border-slate-400/45 bg-white/80 text-[var(--ink-2)]'
            )}
          >
            <Ico name="plus" size={20} />
          </button>

          {canAccessPatrol ? (
            <button
              type="button"
              onClick={() => navigate('/patrol')}
              style={{
                background: isDark
                  ? 'linear-gradient(145deg, #9F3E56 0%, #6D263C 55%, #3E1524 100%)'
                  : 'linear-gradient(145deg, #B54A65 0%, #843048 58%, #581C30 100%)'
              }}
              className="flex h-[156px] w-[148px] shrink-0 flex-col justify-between rounded-[22px] p-4 text-left text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.26),0_14px_28px_-14px_rgba(132,48,72,0.48)] transition-transform duration-150 active:scale-[0.965]"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/90">
                  置顶
                </span>
                <Ico name="clipboard" size={16} className="text-white/90" />
              </div>
              <div>
                <div className="text-[11px] text-white/70">累计巡检</div>
                <div className="mt-0.5 text-[21px] font-bold tabular-nums">
                  {scopedPatrolCount} 次
                </div>
                <div className="mt-2 text-[12.5px] font-semibold text-white">现场巡店</div>
              </div>
            </button>
          ) : null}

          {canAccessAcademy ? (
            <button
              type="button"
              onClick={() => navigate('/course-manage')}
              style={{
                background: isDark
                  ? 'linear-gradient(145deg, #3B5BDB 0%, #1D4ED8 52%, #0F766E 100%)'
                  : 'linear-gradient(145deg, #4F46E5 0%, #2563EB 54%, #0D9488 100%)'
              }}
              className="flex h-[156px] w-[148px] shrink-0 flex-col justify-between rounded-[22px] p-4 text-left text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_28px_-14px_rgba(59,91,219,0.45)] transition-transform duration-150 active:scale-[0.965]"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/18 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/95">
                  置顶
                </span>
                <Ico name="graduation" size={16} className="text-white/95" />
              </div>
              <div>
                <div className="text-[11px] text-white/80">课程与考核</div>
                <div className="mt-0.5 text-[18px] font-bold">阿蛮学院</div>
                <div className="mt-2 text-[11.5px] text-white/85">点击进入学习</div>
              </div>
            </button>
          ) : null}
        </section>
      ) : null}

      {/* 分组筛选胶囊（带弹簧滑动背景指示器） */}
      {visibleGroupChips.length > 0 ? (
        <section className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleGroupChips.map((chip) => {
            const active = activeGroup === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveGroup(chip.id)}
                className={cn(
                  'relative shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors active:scale-95',
                  active
                    ? 'text-white'
                    : 'm-surface-pill text-[var(--ink-2)]'
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="wb-group-pill"
                    transition={springSnappy}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[var(--primary)] shadow-[0_6px_16px_-4px_rgba(59,91,219,0.45)]"
                  />
                ) : null}
                <span className="relative z-10">{chip.label}</span>
              </button>
            )
          })}
        </section>
      ) : null}

      {/* 全部已授权业务部门：100% 统一双层实体折光渐变大卡 + 毛玻璃底条 */}
      <section className="space-y-4">
        {deptCards.map((card, idx) => {
          const isPinnedShortcut = shortcutKey === `dept:${card.key}`
          return (
            <div
              key={card.key}
              className={cn('overflow-hidden rounded-[24px]', glassPanel)}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/dept/${card.key}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate(`/dept/${card.key}`)
                  }
                }}
                style={{
                  background: DEPT_CARD_GRADIENTS[idx % DEPT_CARD_GRADIENTS.length]
                }}
                className="flex h-[112px] w-full cursor-pointer flex-col justify-between p-4 text-left text-white transition-transform active:scale-[0.99]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm">
                    {card.groupLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setMobileQuickShortcut(`dept:${card.key}`)
                        toast(`底栏快捷直达已设为「${card.short}工作台」`, 'success')
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-sm transition active:scale-95',
                        isPinnedShortcut
                          ? 'bg-white text-[var(--primary)]'
                          : 'bg-black/20 text-white/90 hover:bg-black/30'
                      )}
                    >
                      <Ico name="thumbtack" size={11} />
                      <span>{isPinnedShortcut ? '底栏直达' : '设直达'}</span>
                    </button>
                    <Ico name={card.icon} size={18} />
                  </div>
                </div>
                <div className="flex items-end justify-between">
                  <div className="min-w-0">
                    <div className="truncate text-[18px] font-bold tracking-tight">
                      {card.short}工作台
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-white/80">
                      {card.name} · {displayName}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[12.5px] font-semibold tabular-nums text-white/95">
                    {card.storeCount} 店
                  </span>
                </div>
              </div>

              {/* 下半区：该部门各分功能直达入口（图标 + 名称，点击直接进入对应子页） */}
              <div
                className={cn(
                  'px-3 py-2.5',
                  card.subFeatures.length <= 4
                    ? cn(
                        'grid gap-1.5',
                        card.subFeatures.length === 1
                          ? 'grid-cols-1'
                          : card.subFeatures.length === 2
                            ? 'grid-cols-2'
                            : card.subFeatures.length === 3
                              ? 'grid-cols-3'
                              : 'grid-cols-4'
                      )
                    : 'flex items-stretch gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                )}
              >
                {card.subFeatures.map((sub) => (
                  <button
                    key={sub.key}
                    type="button"
                    onClick={() => navigate(sub.to)}
                    className={cn(
                      'flex min-h-[54px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] px-2 py-2 text-center transition active:scale-95',
                      card.subFeatures.length > 4 ? 'w-[78px] shrink-0' : 'min-w-0',
                      isDark
                        ? 'bg-white/[0.04] text-[#E2E8F0] hover:bg-white/[0.08]'
                        : 'bg-slate-900/[0.035] text-[#1E293B] hover:bg-slate-900/[0.06]'
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-7 w-7 place-items-center rounded-[9px]',
                        'bg-[var(--primary)]/12 text-[var(--primary)]'
                      )}
                    >
                      <Ico name={sub.icon} size={14} />
                    </span>
                    <span className="w-full truncate text-[11px] font-semibold leading-tight">
                      {sub.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </section>

      <MobileBottomSheet
        open={shortcutSheetOpen}
        onOpenChange={setShortcutSheetOpen}
        title="自定义底栏快捷直达"
      >
        <div className="space-y-2 pb-2">
          {shortcutOptions.map((opt) => {
            const selected = opt.key === shortcutKey
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setMobileQuickShortcut(opt.key)
                  setShortcutSheetOpen(false)
                  toast(`底栏快捷直达已设为「${opt.label}」`, 'success')
                }}
                className={cn(
                  'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition active:scale-[0.985]',
                  selected
                    ? isDark
                      ? 'bg-[var(--primary)]/20 text-white ring-1 ring-[var(--primary)]/45'
                      : 'bg-[var(--primary)]/10 text-[#1E293B] ring-1 ring-[var(--primary)]/35'
                    : isDark
                      ? 'bg-white/[0.04] text-white/90'
                      : 'bg-slate-100/80 text-[#1E293B]'
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-full',
                      selected
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : isDark
                          ? 'bg-white/[0.08] text-[var(--primary)]'
                          : 'bg-white text-[var(--primary)]'
                    )}
                  >
                    <Ico name={opt.icon} size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{opt.label}</div>
                    <div
                      className={cn(
                        'truncate text-[11.5px]',
                        isDark ? 'text-white/50' : 'text-slate-500'
                      )}
                    >
                      {opt.desc}
                    </div>
                  </div>
                </div>
                {selected ? (
                  <Ico name="check" size={16} className="shrink-0 text-[var(--primary)]" />
                ) : null}
              </button>
            )
          })}
        </div>
      </MobileBottomSheet>
    </div>
  )
}

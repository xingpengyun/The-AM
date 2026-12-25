import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { departmentByKey, stagesOfDepartment } from '@/data/org'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { useStores } from '@/services/taskRecordStore'
import type { DepartmentKey } from '@/types/domain'
import { allowedDepartmentsOf, canAccessModule, getSession } from '@/utils/auth'

type GroupFilter = 'all' | 'build' | 'delivery' | 'ops'

interface DeptCardItem {
  key: DepartmentKey
  short: string
  name: string
  stageSpan: string
  storeCount: number
  icon: IconName
}

const DEPT_ICONS: Record<DepartmentKey, IconName> = {
  zhaoshang: 'handshake',
  yingjian: 'compass',
  shichang: 'megaphone',
  kefu: 'headset',
  peixun: 'graduation',
  'yunnan-sysops': 'cpu',
  quyu: 'map',
  'yunnan-online': 'globe',
  compliance: 'shield'
}

const GROUP_MAP: Record<Exclude<GroupFilter, 'all'>, DepartmentKey[]> = {
  build: ['zhaoshang', 'yingjian', 'shichang'],
  delivery: ['kefu', 'peixun', 'yunnan-sysops'],
  ops: ['quyu', 'yunnan-online', 'compliance']
}

const ALL_DEPTS: DepartmentKey[] = [
  'zhaoshang',
  'yingjian',
  'shichang',
  'kefu',
  'peixun',
  'yunnan-sysops',
  'quyu',
  'yunnan-online',
  'compliance'
]

/**
 * Tab 2：100% 统一 Task Management 风格工作台
 * - 淡紫筛选胶囊条（全部 / 拓店 / 交付 / 经营）
 * - 独立纯白大圆角部门卡片（粉/紫/橙/蓝圆角图标块 + 阶段胶囊 + 推进中门店数）
 */
export default function MobileWorkbenchPage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const allStores = useStores()
  const scope = allowedDepartmentsOf(session)
  const isFullAccess = !scope || scope.length === 0
  const canAccessAcademy = canAccessModule('course_manage', session)

  const [activeGroup, setActiveGroup] = useState<GroupFilter>('all')

  const categoryChips: Array<{ id: GroupFilter; label: string }> = [
    { id: 'all', label: '全部' },
    { id: 'build', label: '拓店筹建' },
    { id: 'delivery', label: '开店交付' },
    { id: 'ops', label: '运营督导' }
  ]

  const deptCards = useMemo(() => {
    const countByDept = new Map<DepartmentKey, number>()
    for (const s of allStores) {
      countByDept.set(s.dept, (countByDept.get(s.dept) ?? 0) + 1)
    }

    const keys = activeGroup === 'all' ? ALL_DEPTS : GROUP_MAP[activeGroup]
    return keys
      .filter((k) => isFullAccess || Boolean(scope?.includes(k)))
      .map<DeptCardItem>((key) => {
        const d = departmentByKey[key]
        const st = stagesOfDepartment(key)
        const stageSpan =
          st.length > 1
            ? `${st[0].no}–${st[st.length - 1].no}`
            : st.length === 1
              ? st[0].no
              : '全链路'
        return {
          key,
          short: d.short,
          name: d.name,
          stageSpan,
          storeCount: countByDept.get(key) ?? 0,
          icon: DEPT_ICONS[key]
        }
      })
  }, [allStores, activeGroup, isFullAccess, scope])

  const BADGE_THEMES = [
    isDark ? 'bg-[#F478B8]/18 text-[#F478B8]' : 'bg-[#FFE4F2] text-[#F478B8]',
    isDark ? 'bg-[#9260F4]/18 text-[#c4b5fd]' : 'bg-[#EDE4FF] text-[#9260F4]',
    isDark ? 'bg-[#FF9142]/18 text-[#ffb884]' : 'bg-[#FFE6D4] text-[#FF9142]',
    isDark ? 'bg-[#0087FF]/18 text-[#7cc4ff]' : 'bg-[#E3F2FF] text-[#0087FF]'
  ] as const

  return (
    <div className="space-y-5">
      {/* 顶部标题与阿蛮学院切换 */}
      <header className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] leading-tight font-bold tracking-[-0.02em]">工作台</h1>
          <span
            className={cn(
              'grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
              isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
            )}
          >
            {deptCards.length}
          </span>
        </div>

        {canAccessAcademy ? (
          <button
            type="button"
            onClick={() => navigate('/course-manage')}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-transform active:scale-95',
              isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
            )}
          >
            <Ico name="graduation" size={14} />
            <span>阿蛮学院</span>
          </button>
        ) : null}
      </header>

      {/* 淡紫分组筛选胶囊条（100% 还原 Today's Tasks 胶囊条） */}
      <section className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {categoryChips.map((chip) => {
          const active = activeGroup === chip.id
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveGroup(chip.id)}
              className={cn(
                'shrink-0 rounded-[10px] px-4 py-1.5 text-[12.5px] font-semibold transition-all active:scale-95',
                active
                  ? 'bg-[#5F33E1] text-white shadow-[0_6px_16px_-4px_rgba(95,51,225,0.52)]'
                  : isDark
                    ? 'bg-[#5F33E1]/18 text-[#c4b5fd]'
                    : 'bg-[#EDE8FF] text-[#5F33E1]'
              )}
            >
              {chip.label}
            </button>
          )
        })}
      </section>

      {/* 业务部门：独立纯白大圆角任务分组卡片 */}
      <section className="space-y-3">
        {deptCards.map((card, idx) => (
          <button
            key={card.key}
            type="button"
            onClick={() => navigate(`/dept/${card.key}`)}
            className={cn(
              'flex min-h-[72px] w-full items-center justify-between gap-3.5 rounded-[18px] px-4 py-3.5 text-left transition-transform duration-150 active:scale-[0.985]',
              isDark
                ? 'bg-[#1A1A1D] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                : 'bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
            )}
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <span
                className={cn(
                  'grid h-11 w-11 shrink-0 place-items-center rounded-[13px]',
                  BADGE_THEMES[idx % BADGE_THEMES.length]
                )}
              >
                <Ico name={card.icon} size={20} strokeWidth={1.85} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-semibold tracking-[-0.01em]">
                    {card.short}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums',
                      isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
                    )}
                  >
                    {card.stageSpan}
                  </span>
                </div>
                <div
                  className={cn(
                    'mt-0.5 truncate text-[11.5px] tabular-nums',
                    isDark ? 'text-white/55' : 'text-[#6E6A7C]'
                  )}
                >
                  {card.name} · {card.storeCount} 家推进中
                </div>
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
      </section>
    </div>
  )
}

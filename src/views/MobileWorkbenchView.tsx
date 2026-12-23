import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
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
  icon: IconName
  toneClass: string
  allowed: boolean
}

interface WorkbenchGroup {
  title: string
  items: WorkbenchItem[]
}

const DEPT_GROUPS: Array<{ title: string; keys: DepartmentKey[]; toneClass: string }> = [
  {
    title: '拓店与筹建前',
    keys: ['zhaoshang', 'yingjian', 'shichang'],
    toneClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
  },
  {
    title: '交付与上线',
    keys: ['kefu', 'peixun', 'yunnan-sysops'],
    toneClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
  },
  {
    title: '经营与风控',
    keys: ['quyu', 'yunnan-online', 'compliance'],
    toneClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
  }
]

export default function MobileWorkbenchView() {
  const navigate = useNavigate()
  const session = getSession()
  const [query, setQuery] = useState('')

  const scope = allowedDepartmentsOf(session)
  const isFullAccess = !scope || scope.length === 0
  const roleLabel =
    session?.role === 'admin'
      ? '全权限'
      : session?.role === 'dept_admin'
        ? '部门管理员'
        : '部门成员'

  const groups: WorkbenchGroup[] = useMemo(() => {
    const canDept = (key: DepartmentKey) => isFullAccess || Boolean(scope?.includes(key))

    const deptGroups: WorkbenchGroup[] = DEPT_GROUPS.map((g) => ({
      title: g.title,
      items: g.keys
        .map((key) => {
          const d = departmentByKey[key]
          return {
            key: `dept-${key}`,
            label: d.short,
            desc: d.name,
            to: `/dept/${key}`,
            icon: d.icon,
            toneClass: g.toneClass,
            allowed: canDept(key)
          }
        })
        .filter((item) => item.allowed)
    })).filter((g) => g.items.length > 0)

    const specialItems: WorkbenchItem[] = [
      {
        key: 'stores',
        label: '全门店',
        desc: '跨部门门店追踪',
        to: '/stores',
        icon: 'store' as IconName,
        toneClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
        allowed: canAccessStores(session)
      },
      {
        key: 'inspection',
        label: '督导巡店',
        desc: '现场巡检与打卡',
        to: '/inspection',
        icon: 'clipboard' as IconName,
        toneClass: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
        allowed: canAccessModule('inspection', session)
      },
      {
        key: 'training',
        label: '加盟商管理',
        desc: '排期与赋能规划',
        to: '/training',
        icon: 'book' as IconName,
        toneClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
        allowed: canAccessModule('training', session)
      },
      {
        key: 'course-manage',
        label: '阿蛮学院',
        desc: '移动端课程学习',
        to: '/course-manage',
        icon: 'video' as IconName,
        toneClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
        allowed: canAccessModule('course_manage', session)
      }
    ].filter((item) => item.allowed)

    const allGroups = [...deptGroups]
    if (specialItems.length > 0) {
      allGroups.push({ title: '常用专项', items: specialItems })
    }

    const q = query.trim().toLowerCase()
    if (!q) return allGroups
    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.desc ?? '').toLowerCase().includes(q)
        )
      }))
      .filter((g) => g.items.length > 0)
  }, [isFullAccess, scope, session, query])

  return (
    <div className="mx-auto w-full max-w-md space-y-4 px-4 pt-4 pb-32">
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--ink)]">
              工作台
            </h1>
            <span className="inline-flex items-center rounded-full bg-[var(--primary)]/12 px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary)]">
              {roleLabel}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12.5px] text-[var(--ink-3)]">
            {session?.displayName ?? '欢迎回来'}
          </p>
        </div>
      </header>

      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--ink-3)]">
          <Ico name="search" size={17} />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索部门或功能模块…"
          className="h-11 w-full rounded-full bg-[var(--surface)] pr-4 pl-11 text-[15px] text-[var(--ink)] shadow-[0_6px_20px_-8px_rgba(15,23,42,0.14)] outline-none placeholder:text-[13.5px] placeholder:text-[var(--ink-3)] dark:bg-white/[0.06] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_28px_-12px_rgba(0,0,0,0.65)]"
        />
      </div>

      {groups.length === 0 ? (
        <div className="rounded-3xl bg-[var(--surface)] p-10 text-center text-[13.5px] text-[var(--ink-3)] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)] dark:bg-white/[0.05]">
          没有找到匹配的模块
        </div>
      ) : (
        <div className="space-y-3.5">
          {groups.map((group) => (
            <section
              key={group.title}
              className="rounded-3xl bg-[var(--surface)] p-4 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)] dark:bg-white/[0.05] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_14px_32px_-16px_rgba(0,0,0,0.72)]"
            >
              <h2 className="mb-3.5 px-1 text-[13px] font-semibold text-[var(--ink-2,var(--ink))]">
                {group.title}
              </h2>
              <div
                className={cn(
                  'grid gap-y-4',
                  group.title === '常用专项' ? 'grid-cols-4' : 'grid-cols-3'
                )}
              >
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="flex flex-col items-center gap-2 rounded-2xl py-1.5 transition-transform active:scale-95"
                  >
                    <span
                      className={cn(
                        'flex h-12 w-12 items-center justify-center rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]',
                        item.toneClass
                      )}
                    >
                      <Ico name={item.icon} size={22} weight="bold" />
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
      )}
    </div>
  )
}

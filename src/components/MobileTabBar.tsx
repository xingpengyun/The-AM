import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { allowedDepartmentsOf, canAccessStores, getSession } from '@/utils/auth'
import { cn } from '@/lib/utils'

interface TabItem {
  key: string
  label: string
  to: string
  icon: IconName
  match: (pathname: string) => boolean
}

export default function MobileTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const session = getSession()
  const scope = allowedDepartmentsOf(session)
  const canSeeGlobal = !scope || scope.length === 0
  const canSeeStores = canAccessStores(session)
  const primaryDept = scope?.[0]

  const tabs: TabItem[] = [
    canSeeGlobal
      ? {
          key: 'home',
          label: '总览',
          to: '/home',
          icon: 'home',
          match: (p) => p === '/home' || p === '/overview'
        }
      : {
          key: 'dept',
          label: '本部门',
          to: primaryDept ? `/dept/${primaryDept}` : '/workbench',
          icon: 'home',
          match: (p) => Boolean(primaryDept && p.startsWith(`/dept/${primaryDept}`) && !p.endsWith('/todo'))
        },
    {
      key: 'workbench',
      label: '工作台',
      to: '/workbench',
      icon: 'grid',
      match: (p) => p === '/workbench'
    },
    canSeeStores
      ? {
          key: 'stores',
          label: '门店',
          to: '/stores',
          icon: 'store',
          match: (p) => p.startsWith('/stores')
        }
      : {
          key: 'todo',
          label: '待办',
          to: primaryDept ? `/dept/${primaryDept}/todo` : '/workbench',
          icon: 'inbox',
          match: (p) => p.endsWith('/todo')
        },
    {
      key: 'settings',
      label: '我的',
      to: '/settings',
      icon: 'user',
      match: (p) => p.startsWith('/settings')
    }
  ]

  return (
    <nav
      aria-label="移动端主导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid h-14 max-w-md grid-cols-4">
        {tabs.map((tab) => {
          const active = tab.match(location.pathname)
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                if (location.pathname !== tab.to) navigate(tab.to)
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                active ? 'text-[var(--primary)]' : 'text-[var(--ink-3)]'
              )}
              aria-current={active ? 'page' : undefined}
            >
              <Ico name={tab.icon} size={20} weight={active ? 'bold' : 'regular'} />
              <span className="leading-none">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

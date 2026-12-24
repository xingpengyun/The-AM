import { useLocation, useNavigate } from 'react-router-dom'
import { FloatingPillTabBar, type FloatingPillTabItem } from '@/components/FloatingPillTabBar'
import { useWorkspaceTheme } from '@/lib/theme'
import { allowedDepartmentsOf, canAccessStores, getSession } from '@/utils/auth'

interface TabItem extends FloatingPillTabItem {
  to: string
  match: (pathname: string) => boolean
}

export default function MobileTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const workspaceTheme = useWorkspaceTheme()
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

  const activeKey = tabs.find((tab) => tab.match(location.pathname))?.key ?? null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
      style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <FloatingPillTabBar
        ariaLabel="移动端主导航"
        size="lg"
        tone={workspaceTheme === 'dark' ? 'dark' : 'auto'}
        iconOnly
        activeKey={activeKey}
        items={tabs.map(({ key, label, icon }) => ({ key, label, icon }))}
        onSelect={(key) => {
          const target = tabs.find((t) => t.key === key)
          if (target && location.pathname !== target.to) {
            navigate(target.to)
          }
        }}
      />
    </div>
  )
}

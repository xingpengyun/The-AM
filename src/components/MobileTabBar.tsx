import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { canAccessStores, getSession } from '@/utils/auth'

interface TabItem {
  key: string
  label: string
  icon: IconName
  to: string
  match: (pathname: string) => boolean
}

/**
 * 移动端全局底部导航栏（与 MobileAdminTabBar 100% 统一为贴底圆角通栏风格）：
 * - 无论停留在 /m-admin/* 还是深层业务页（/dept/*、/stores、/inspection、/training、/settings），
 *   底部导航始终保持同一套贴底通栏视觉，点击主 Tab 统一回到移动端管理主视图。
 */
export default function MobileTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const canSeeStores = canAccessStores(session)

  const tabs: TabItem[] = [
    {
      key: 'home',
      label: '总览',
      to: '/m-admin/home',
      icon: 'home',
      match: (p) =>
        p === '/home' ||
        p === '/overview' ||
        p === '/m-admin' ||
        p === '/m-admin/' ||
        p.startsWith('/m-admin/home')
    },
    {
      key: 'workbench',
      label: '工作台',
      to: '/m-admin/workbench',
      icon: 'grid',
      match: (p) =>
        p === '/workbench' ||
        p.startsWith('/m-admin/workbench') ||
        p.startsWith('/dept/') ||
        p.startsWith('/inspection') ||
        p.startsWith('/training')
    },
    {
      key: 'list',
      label: canSeeStores ? '门店' : '待办',
      to: '/m-admin/list',
      icon: canSeeStores ? 'store' : 'inbox',
      match: (p) =>
        p.startsWith('/stores') ||
        p.startsWith('/m-admin/list') ||
        p.endsWith('/todo')
    },
    {
      key: 'profile',
      label: '我的',
      to: '/m-admin/profile',
      icon: 'user',
      match: (p) => p.startsWith('/settings') || p.startsWith('/m-admin/profile')
    }
  ]

  const activeKey = tabs.find((tab) => tab.match(location.pathname))?.key ?? null

  return (
    <nav
      aria-label="移动端主导航"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 rounded-t-[26px] [-webkit-tap-highlight-color:transparent]',
        isDark
          ? 'bg-[#141418]/95 shadow-[0_-10px_28px_rgba(0,0,0,0.65)] backdrop-blur-xl'
          : 'bg-[#EEE9FF]/95 shadow-[0_-8px_28px_-10px_rgba(95,51,225,0.18)] backdrop-blur-xl'
      )}
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="mx-auto flex h-[64px] max-w-xl items-center justify-around px-3">
        {tabs.map((tab) => {
          const isActive = tab.key === activeKey
          return (
            <button
              key={tab.key}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (location.pathname !== tab.to) {
                  navigate(tab.to)
                }
              }}
              className="flex h-full min-w-[64px] flex-1 flex-col items-center justify-center gap-1 select-none transition-transform duration-150 active:scale-[0.94]"
            >
              <span
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-[13px] transition-all',
                  isActive
                    ? 'bg-[#5F33E1] text-white shadow-[0_6px_16px_-4px_rgba(95,51,225,0.65)]'
                    : isDark
                      ? 'text-white/45'
                      : 'text-[#5F33E1]/55'
                )}
              >
                <Ico
                  name={tab.icon}
                  size={19}
                  strokeWidth={isActive ? 2 : 1.8}
                  weight={isActive ? 'fill' : 'regular'}
                />
              </span>
              <span
                className={cn(
                  'text-[10.5px] leading-none font-semibold',
                  isActive
                    ? isDark
                      ? 'text-[#c4b5fd]'
                      : 'text-[#5F33E1]'
                    : isDark
                      ? 'text-white/45'
                      : 'text-[#6E6A7C]'
                )}
              >
                {tab.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

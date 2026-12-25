import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { useWorkspaceTheme } from '@/lib/theme'
import { canAccessStores, getSession } from '@/utils/auth'
import { cn } from '@/lib/utils'

interface MobileNavTab {
  key: string
  label: string
  to: string
  icon: IconName
  match: (pathname: string) => boolean
}

/**
 * 复刻 Silent Moon 标志性底部 TabBar：
 * - 选中项图标包裹在柔雾薰衣草紫 #8E97FD 圆角方块中，文字同色高亮
 * - 浅色纯白柔和阴影 / 深色午夜星蓝 #03174C 融合底栏
 */
export default function MobileAdminTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const showStores = canAccessStores(session)

  const tabs: MobileNavTab[] = [
    {
      key: 'home',
      label: '总览',
      to: '/m-admin/home',
      icon: 'home',
      match: (p) => p === '/m-admin' || p === '/m-admin/' || p.startsWith('/m-admin/home')
    },
    {
      key: 'workbench',
      label: '工作台',
      to: '/m-admin/workbench',
      icon: 'grid',
      match: (p) => p.startsWith('/m-admin/workbench')
    },
    {
      key: 'list',
      label: showStores ? '门店' : '待办',
      to: '/m-admin/list',
      icon: showStores ? 'store' : 'inbox',
      match: (p) => p.startsWith('/m-admin/list')
    },
    {
      key: 'profile',
      label: '我的',
      to: '/m-admin/profile',
      icon: 'user',
      match: (p) => p.startsWith('/m-admin/profile')
    }
  ]

  const activeKey = tabs.find((t) => t.match(location.pathname))?.key ?? 'home'

  return (
    <nav
      aria-label="移动端管理主导航"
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

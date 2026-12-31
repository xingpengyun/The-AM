import { useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { refreshCloudStateIfChanged } from '@/api/cloud-sync'
import WeatherPullRefreshHeader from '@/components/WeatherPullRefreshHeader'
import { Toaster } from '@/components/ui/toast/Toaster'
import { PAGE_TRANSITION, PAGE_TRANSITION_VARIANTS } from '@/lib/motion'
import { activateWorkspaceTheme, deactivateWorkspaceTheme, useWorkspaceTheme } from '@/lib/theme'
import { useWeatherPullRefresh } from '@/lib/useWeatherPullRefresh'
import { cn } from '@/lib/utils'
import MobileAdminTabBar from './components/MobileAdminTabBar'

function titleForMobileAdmin(pathname: string): string {
  if (pathname.startsWith('/m-admin/workbench')) return '云阿蛮 · 工作台'
  if (pathname.startsWith('/m-admin/list')) return '云阿蛮 · 门店台账'
  if (pathname.startsWith('/m-admin/profile')) return '云阿蛮 · 我的'
  return '云阿蛮 · 总览'
}

/**
 * 移动端管理端统一外壳（黑白同构 · Obsidian Glass × Porcelain Frost）：
 * - 深色：午夜黑曜 #080B14 + 顶部电光蓝 & 中段暗紫极细微光，衬托真毛玻璃折光边
 * - 浅色：冷银瓷雾 #EDF1F8 + 极克制冰蓝 & 银紫柔雾，让白瓷毛玻璃卡片产生清晰的空气层次
 */
export default function MobileAdminLayout() {
  const location = useLocation()
  const isDark = useWorkspaceTheme() === 'dark'

  const { pullY, pullState, dragging } = useWeatherPullRefresh({
    enabled: true,
    threshold: 72,
    onRefresh: () => refreshCloudStateIfChanged().catch(() => undefined)
  })

  useLayoutEffect(() => {
    activateWorkspaceTheme()
    return deactivateWorkspaceTheme
  }, [])

  useEffect(() => {
    document.title = titleForMobileAdmin(location.pathname)
    if (location.pathname.endsWith('/workbench')) return
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div
      style={{ overscrollBehaviorY: 'contain' }}
      className={cn(
        'mobile-admin-shell relative min-h-[100dvh] w-full overflow-x-clip [-webkit-tap-highlight-color:transparent]',
        isDark ? 'bg-[#09090B] text-[#F1F3F7]' : 'bg-[#F4F5F7] text-[#14181F]'
      )}
    >
      {/* 顶部安全区占位 */}
      <div
        className="w-full shrink-0"
        style={{ height: 'env(safe-area-inset-top, 0px)' }}
        aria-hidden="true"
      />

      <WeatherPullRefreshHeader
        pullY={pullY}
        state={pullState}
        threshold={72}
        dragging={dragging}
      />

      <main
        className="relative z-10 mx-auto w-full max-w-xl px-4"
        style={{
          paddingTop: '12px',
          paddingBottom: 'calc(104px + env(safe-area-inset-bottom, 0px))'
        }}
      >
        <motion.div
          key={location.pathname}
          initial={PAGE_TRANSITION_VARIANTS.initial}
          animate={PAGE_TRANSITION_VARIANTS.animate}
          transition={PAGE_TRANSITION}
        >
          <Outlet />
        </motion.div>
      </main>

      <MobileAdminTabBar />
      <Toaster />
    </div>
  )
}

import { useEffect, useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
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
 * 移动端内部管理端独立外壳（100% 统一 Task Management & To-do List App 视觉风格）：
 * - 浅色：纯白通透画布 #FFFFFF + 四角柔和薄荷/柠檬黄/薰衣草紫弥散光晕，主文字 #24252C
 * - 深色：OLED 曜石黑 #09090B 画布 + #1A1A1D 无边框暗卡 + 主紫 #5F33E1
 */
export default function MobileAdminLayout() {
  const location = useLocation()
  const isDark = useWorkspaceTheme() === 'dark'

  const { pullY, pullState, dragging } = useWeatherPullRefresh({
    enabled: true,
    threshold: 64
  })

  useLayoutEffect(() => {
    activateWorkspaceTheme()
    return deactivateWorkspaceTheme
  }, [])

  useEffect(() => {
    document.title = titleForMobileAdmin(location.pathname)
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div
      vaul-drawer-wrapper=""
      style={{ overscrollBehaviorY: 'contain' }}
      className={cn(
        'relative min-h-[100dvh] w-full overflow-x-hidden [-webkit-tap-highlight-color:transparent]',
        isDark ? 'bg-[#09090B] text-white' : 'bg-[#FFFFFF] text-[#24252C]'
      )}
    >
      {/* 与阿蛮学院完全同源的弥散柔光背景（顶部 0~72px 强制纯透明，与 iOS 灵动岛 / Android 状态栏零色差融合） */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle 220px at 8% 32%, rgba(167, 243, 208, 0.24) 0%, transparent 72%), radial-gradient(circle 240px at 94% 36%, rgba(254, 240, 138, 0.26) 0%, transparent 72%), radial-gradient(circle 260px at 86% 78%, rgba(237, 232, 255, 0.55) 0%, transparent 74%), radial-gradient(circle 220px at 14% 84%, rgba(252, 231, 243, 0.28) 0%, transparent 72%)',
          maskImage: 'linear-gradient(to bottom, transparent 0px, transparent 72px, black 170px)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0px, transparent 72px, black 170px)'
        }}
        className={cn(
          'pointer-events-none fixed inset-0 z-0',
          isDark ? 'opacity-15' : 'opacity-95'
        )}
      />

      {/* 顶部安全区占位（iPhone 灵动岛 / 状态栏），确保下拉刷新动画从安全区下方展开、不被遮挡 */}
      <div
        className="w-full shrink-0"
        style={{ height: 'env(safe-area-inset-top, 0px)' }}
        aria-hidden="true"
      />

      <WeatherPullRefreshHeader
        pullY={pullY}
        state={pullState}
        threshold={64}
        dragging={dragging}
      />

      <main
        className="relative z-10 mx-auto w-full max-w-xl px-4"
        style={{
          paddingTop: '14px',
          paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))'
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

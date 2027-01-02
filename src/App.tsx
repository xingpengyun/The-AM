import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { PAGE_TRANSITION, PAGE_TRANSITION_VARIANTS, springSmooth } from '@/lib/motion'
import SideNav from '@/components/SideNav'
import TopBar from '@/components/TopBar'
import StageAxis from '@/components/StageAxis'
import MobileAdminTabBar from '@/mobile-admin/components/MobileAdminTabBar'
import WeatherPullRefreshHeader from '@/components/WeatherPullRefreshHeader'
import Ico from '@/components/Ico'
import ApiTraceMonitor from '@/components/ApiTraceMonitor'
import FloatingBotWidget from '@/components/FloatingBotWidget'
import { Toaster } from '@/components/ui/toast/Toaster'
import { refreshCloudStateIfChanged, syncCloudScope } from '@/api/cloud-sync'
import { departmentByKey, isDepartmentKey, stageOfParam } from '@/data/org'
import { lastRoute, rememberRoute } from '@/lib/route-memory'
import { activateWorkspaceTheme, deactivateWorkspaceTheme } from '@/lib/theme'
import { useWeatherPullRefresh } from '@/lib/useWeatherPullRefresh'
import { useIsMobileViewport } from '@/lib/viewport'
import { getSession, isExternalSession } from '@/utils/auth'

const SIDEBAR_COLLAPSED_KEY = 'bonbon:sidebar-collapsed'

function readSidebarCollapsed(): boolean {
  try {
    if (typeof window !== 'undefined' && window.innerWidth <= 860) return true
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function titleFor(pathname: string): string {
  if (pathname === '/login') return '云阿蛮 · 登录'
  if (pathname === '/home') return '云阿蛮 · 首页'
  if (pathname === '/workbench') return '云阿蛮 · 工作台'
  if (pathname === '/overview') return '云阿蛮 · 总览'
  if (pathname === '/stores') return '云阿蛮 · 全门店管理'
  if (pathname.startsWith('/training')) return '云阿蛮 · 加盟商管理'
  if (pathname.startsWith('/course-manage')) return '云阿蛮 · 阿蛮学院后台'
  if (pathname.startsWith('/patrol')) return '云阿蛮 · 巡店后台'
  if (pathname === '/register') return '云阿蛮 · 注册'
  if (pathname === '/settings') return '云阿蛮 · 设置'
  if (pathname === '/settings/permissions') return '云阿蛮 · 人员权限'
  if (pathname === '/settings/logs') return '云阿蛮 · 操作日志'
  const deptKey = pathname.match(/^\/dept\/([^/]+)/)?.[1]
  const dept = isDepartmentKey(deptKey) ? departmentByKey[deptKey] : null
  const stage = stageOfParam(pathname.match(/^\/dept\/[^/]+\/stage\/([^/]+)/)?.[1])
  const parts = ['云阿蛮']
  if (dept) parts.push(dept.name)
  if (stage) parts.push(stage.name)
  return parts.join(' · ')
}

/* 主壳：侧栏 + 顶栏 + 阶段轴 + 内容（登录 / 注册页不经过这里） */
export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const bootRef = useRef(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed)

  const isHome = location.pathname === '/home'
  /* 总览、全门店与首页同属全局视图，不显示部门阶段轴 */
  const isOverview = location.pathname === '/overview' || location.pathname === '/stores'
  /* 设置页及独立业务模块不显示部门阶段轴 */
  const isSettings = location.pathname.startsWith('/settings')
  const isStandaloneModule =
    location.pathname.startsWith('/training') ||
    location.pathname.startsWith('/course-manage') ||
    location.pathname.startsWith('/patrol')
  const session = getSession()
  const isExternalUser = isExternalSession(session)
  const isMobileViewport = useIsMobileViewport()
  const enableShellPullRefresh =
    isMobileViewport && !isExternalUser && !location.pathname.startsWith('/course-manage')
  const {
    pullY: mobilePullY,
    pullState: mobilePullState,
    dragging: mobilePullDragging
  } = useWeatherPullRefresh({
    enabled: enableShellPullRefresh,
    threshold: 72,
    onRefresh: () => refreshCloudStateIfChanged().catch(() => undefined)
  })
  /* 部门概览页把阶段标签放进页头（与标题同排），不再显示顶部独立阶段轴 */
  const isDeptOverview = /^\/dept\/[^/]+\/?$/.test(location.pathname)

  useEffect(() => {
    try {
      if (window.innerWidth > 860) {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0')
      }
    } catch {
      /* 忽略本地存储异常 */
    }
  }, [sidebarCollapsed])

  /* 仅桌面窄屏抽屉实际展开时锁定背景滚动，移动端壳层与外部员工视图不锁定 */
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (isMobileViewport || isExternalUser) return
    const isNarrow = window.innerWidth <= 860
    if (isNarrow && !sidebarCollapsed) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
    return undefined
  }, [sidebarCollapsed, isMobileViewport, isExternalUser])

  useLayoutEffect(() => {
    activateWorkspaceTheme()
    return deactivateWorkspaceTheme
  }, [])

  useEffect(() => {
    document.title = titleFor(location.pathname)
    if (!bootRef.current) {
      bootRef.current = true
      /* 刷新时若预览环境把地址重置成 /home，则回到刷新前停留的深层页面 */
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      const saved = lastRoute()
      const target = `${location.pathname}${location.search}`
      const entryPath = location.pathname === '/' || location.pathname === '/home'
      if (nav?.type === 'reload' && entryPath && saved && saved !== target) {
        navigate(saved, { replace: true })
        return
      }
    }
    rememberRoute(location.pathname, location.search)
  }, [location.pathname, location.search, navigate])

  /* 仅在路由路径真正切换时回到顶部（工作台页自行恢复上次滚动位置，避免返回时跳回顶部） */
  useEffect(() => {
    if (location.pathname.endsWith('/workbench')) return
    window.scrollTo(0, 0)
  }, [location.pathname])

  /* 多窗口切回前台时自动拉取最新后端状态（3 秒节流），确保另一窗口改完客服进度后本窗口无需手动刷新 */
  useEffect(() => {
    if (isExternalUser) return
    let lastPull = 0
    const pullIfStale = () => {
      const now = Date.now()
      if (now - lastPull < 3000) return
      lastPull = now
      void syncCloudScope('full')
    }
    const onVis = () => {
      if (document.visibilityState === 'visible') pullIfStale()
    }
    window.addEventListener('focus', pullIfStale)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('focus', pullIfStale)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [isExternalUser])

  const toggleSidebar = () => setSidebarCollapsed((prev) => !prev)

  /* 外部员工，或移动端访问培训管理时：隐藏后台侧栏、顶栏、Bot 与页脚，所有人统一呈现纯粹的移动端学习界面 */
  if (isExternalUser || (isMobileViewport && location.pathname.startsWith('/course-manage'))) {
    return (
      <div className="shell is-minimal min-h-[100dvh] w-full bg-[#f4f4f5] dark:bg-[#09090b]">
        <main className="w-full flex-1">
          <Outlet />
        </main>
        <Toaster />
      </div>
    )
  }

  /* 移动端外壳预览：底部 4 Tab + 工作台分组九宫格，点击后直接复用现有自适应业务页面；桌面端完全不变 */
  if (isMobileViewport) {
    const isTabRoot =
      location.pathname === '/home' ||
      location.pathname === '/workbench' ||
      location.pathname === '/stores' ||
      location.pathname === '/settings'
    const isWorkbench = location.pathname === '/workbench'
    const shortTitle = location.pathname.startsWith('/patrol')
      ? '现场巡店'
      : titleFor(location.pathname)
          .replace(/^云阿蛮 · /, '')
          .replace(/^运营中心/, '')

    return (
      <div
        style={{ overscrollBehaviorY: 'contain' }}
        className={`is-minimal flex min-h-[100dvh] w-full flex-col overflow-x-clip ${
          isWorkbench
            ? 'bg-[#f4f4f5] text-[#18181b] dark:bg-[#09090b] dark:text-white'
            : 'bg-[var(--paper)] text-[var(--ink)]'
        }`}
      >
        {isTabRoot ? (
          <div
            className="w-full shrink-0"
            style={{ height: 'env(safe-area-inset-top, 0px)' }}
            aria-hidden="true"
          />
        ) : null}
        <WeatherPullRefreshHeader
          pullY={mobilePullY}
          state={mobilePullState}
          threshold={72}
          dragging={mobilePullDragging}
          safeAreaTop={!isTabRoot}
        />
        {!isTabRoot ? (
          <header
            className="sticky top-0 z-30 flex min-h-11 shrink-0 items-center gap-2 bg-[var(--paper)]/82 px-3 py-1.5 backdrop-blur-[20px] backdrop-saturate-[180%] shadow-[0_1px_0_var(--line-soft)]"
            style={{ paddingTop: 'max(6px, env(safe-area-inset-top, 0px))' }}
          >
            <button
              type="button"
              onClick={() => navigate('/workbench')}
              className="m-surface-pill flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-[var(--primary)] transition-transform duration-150 active:scale-92"
            >
              <Ico name="chevron-left" size={14} weight="bold" />
              <span>工作台</span>
            </button>
            <div className="min-w-0 flex-1 truncate text-center text-[14.5px] font-bold tracking-[-0.01em] text-[var(--ink)]">
              {shortTitle}
            </div>
            <div className="w-[74px] shrink-0" aria-hidden="true" />
          </header>
        ) : null}
        <main
          className={
            isWorkbench ? 'flex-1' : 'flex-1 pb-[calc(7.5rem+env(safe-area-inset-bottom))]'
          }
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

  return (
    <div className={`shell is-minimal${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <SideNav
        collapsed={sidebarCollapsed}
        onNavigateMobile={() => {
          if (window.innerWidth <= 860) setSidebarCollapsed(true)
        }}
      />
      <AnimatePresence>
        {!sidebarCollapsed ? (
          <motion.div
            key="side-mobile-backdrop"
            className="side-mobile-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={springSmooth}
            onClick={() => setSidebarCollapsed(true)}
          />
        ) : null}
      </AnimatePresence>
      <div className="main">
        <TopBar sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggleSidebar} />
        {!isHome && !isOverview && !isSettings && !isDeptOverview && !isStandaloneModule ? (
          <StageAxis />
        ) : null}
        <main className="content pb-[env(safe-area-inset-bottom)]">
          <motion.div
            key={location.pathname}
            initial={PAGE_TRANSITION_VARIANTS.initial}
            animate={PAGE_TRANSITION_VARIANTS.animate}
            transition={PAGE_TRANSITION}
          >
            <Outlet />
          </motion.div>
          <footer className="foot">云阿蛮 管理后台</footer>
        </main>
      </div>
      {!isExternalUser ? <FloatingBotWidget /> : null}
      {!isExternalUser ? <ApiTraceMonitor /> : null}
      <Toaster />
    </div>
  )
}

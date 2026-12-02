import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import SideNav from '@/components/SideNav'
import TopBar from '@/components/TopBar'
import StageAxis from '@/components/StageAxis'
import AssignmentPushPopup from '@/components/AssignmentPushPopup'
import { Toaster } from '@/components/ui/toast/Toaster'
import { departmentByKey, isDepartmentKey, stageOfParam } from '@/data/org'
import { directionOfPath } from '@/lib/route-order'
import { lastRoute, rememberRoute } from '@/lib/route-memory'
import { activateWorkspaceTheme, deactivateWorkspaceTheme } from '@/lib/theme'

const SIDEBAR_COLLAPSED_KEY = 'bonbon:sidebar-collapsed'

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function titleFor(pathname: string): string {
  if (pathname === '/login') return '云阿蛮MS · 登录'
  if (pathname === '/home') return '云阿蛮MS · 首页'
  if (pathname === '/overview') return '云阿蛮MS · 总览'
  if (pathname.startsWith('/inspection')) return '云阿蛮MS · 督导巡店'
  if (pathname.startsWith('/training')) return '云阿蛮MS · 加盟商培训'
  if (pathname === '/register') return '云阿蛮MS · 注册'
  if (pathname === '/settings') return '云阿蛮MS · 设置'
  if (pathname === '/settings/permissions') return '云阿蛮MS · 人员权限'
  const deptKey = pathname.match(/^\/dept\/([^/]+)/)?.[1]
  const dept = isDepartmentKey(deptKey) ? departmentByKey[deptKey] : null
  const stage = stageOfParam(pathname.match(/^\/dept\/[^/]+\/stage\/([^/]+)/)?.[1])
  const parts = ['云阿蛮MS']
  if (dept) parts.push(dept.name)
  if (stage) parts.push(`${stage.no} ${stage.name}`)
  return parts.join(' · ')
}

/* 主壳：侧栏 + 顶栏 + 阶段轴 + 内容（登录 / 注册页不经过这里） */
export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const bootRef = useRef(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed)

  const isHome = location.pathname === '/home'
  /* 总览与首页同属全局视图，不显示部门阶段轴 */
  const isOverview = location.pathname === '/overview'
  /* 设置页及独立业务模块不显示部门阶段轴 */
  const isSettings = location.pathname.startsWith('/settings')
  const isStandaloneModule =
    location.pathname.startsWith('/inspection') || location.pathname.startsWith('/training')
  /* 部门概览页把阶段标签放进页头（与标题同排），不再显示顶部独立阶段轴 */
  const isDeptOverview = /^\/dept\/[^/]+\/?$/.test(location.pathname)
  const direction = directionOfPath(location.pathname)

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0')
    } catch {
      /* 忽略本地存储异常 */
    }
  }, [sidebarCollapsed])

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
    /* 与 Vue 版 router.scrollBehavior 一致：路由切换后回到顶部 */
    window.scrollTo(0, 0)
  }, [location.pathname, location.search, navigate])

  const toggleSidebar = () => setSidebarCollapsed((prev) => !prev)

  return (
    <div className={`shell is-minimal${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <SideNav
        collapsed={sidebarCollapsed}
        onNavigateMobile={() => {
          if (window.innerWidth <= 860) setSidebarCollapsed(true)
        }}
      />
      {!sidebarCollapsed ? (
        <div
          className="side-mobile-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarCollapsed(true)}
        />
      ) : null}
      <div className="main">
        <TopBar sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggleSidebar} />
        {!isHome && !isOverview && !isSettings && !isDeptOverview && !isStandaloneModule ? (
          <StageAxis />
        ) : null}
        <main className="content">
          <div key={location.pathname} className={`page-enter page-${direction}`}>
            <Outlet />
          </div>
          <footer className="foot">云阿蛮MS 管理后台 · 仅用于视觉方向确认，数据均为演示内容</footer>
        </main>
      </div>
      <AssignmentPushPopup />
      <Toaster />
    </div>
  )
}

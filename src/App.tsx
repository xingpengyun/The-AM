import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import SideNav from '@/components/SideNav'
import TopBar from '@/components/TopBar'
import StageAxis from '@/components/StageAxis'
import { Toaster } from '@/components/ui/toast/Toaster'
import { departmentByKey, isDepartmentKey, stageOfParam } from '@/data/org'
import { directionOfPath } from '@/lib/route-order'
import { lastRoute, rememberRoute } from '@/lib/route-memory'
import { activateWorkspaceTheme, deactivateWorkspaceTheme } from '@/lib/theme'

function titleFor(pathname: string): string {
  if (pathname === '/login') return 'Bonbon Admin · 登录'
  if (pathname === '/home') return 'Bonbon Admin · 首页'
  if (pathname === '/overview') return 'Bonbon Admin · 总览'
  if (pathname === '/register') return 'Bonbon Admin · 注册'
  if (pathname === '/settings') return 'Bonbon Admin · 设置'
  if (pathname === '/settings/permissions') return 'Bonbon Admin · 人员权限'
  const deptKey = pathname.match(/^\/dept\/([^/]+)/)?.[1]
  const dept = isDepartmentKey(deptKey) ? departmentByKey[deptKey] : null
  const stage = stageOfParam(pathname.match(/^\/dept\/[^/]+\/stage\/([^/]+)/)?.[1])
  const parts = ['Bonbon Admin']
  if (dept) parts.push(dept.name)
  if (stage) parts.push(`${stage.no} ${stage.name}`)
  return parts.join(' · ')
}

/* 主壳：侧栏 + 顶栏 + 阶段轴 + 内容（登录 / 注册页不经过这里） */
export default function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const bootRef = useRef(false)
  const isHome = location.pathname === '/home'
  /* 总览与首页同属全局视图，不显示部门阶段轴 */
  const isOverview = location.pathname === '/overview'
  /* 设置页不显示部门阶段轴 */
  const isSettings = location.pathname.startsWith('/settings')
  /* 部门概览页把阶段标签放进页头（与标题同排），不再显示顶部独立阶段轴 */
  const isDeptOverview = /^\/dept\/[^/]+\/?$/.test(location.pathname)
  const direction = directionOfPath(location.pathname)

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

  return (
    <div className="shell is-minimal">
      <SideNav />
      <div className="main">
        <TopBar />
        {!isHome && !isOverview && !isSettings && !isDeptOverview ? <StageAxis /> : null}
        <main className="content">
          <div key={location.pathname} className={`page-enter page-${direction}`}>
            <Outlet />
          </div>
          <footer className="foot">Bonbon Admin 管理后台 · 仅用于视觉方向确认，数据均为演示内容</footer>
        </main>
      </div>
      <Toaster />
    </div>
  )
}

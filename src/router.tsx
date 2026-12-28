import { Suspense, lazy, useEffect, useRef, type ReactNode } from 'react'
import { Navigate, Outlet, Routes, Route, useLocation, useParams } from 'react-router-dom'
import AppLayout from '@/App'
import { ParticleLoader } from '@/components/ParticleLoader'
import { IS_STANDALONE_LEARNER } from '@/api/client'
import { useIsMobileViewport } from '@/lib/viewport'
import { toast } from '@/lib/toast'

const LoginView = lazy(() => import('@/views/LoginView'))
const RegisterView = lazy(() => import('@/views/RegisterView'))
const SettingsView = lazy(() => import('@/views/SettingsView'))
const PermissionsView = lazy(() => import('@/views/PermissionsView'))
const DeptOverview = lazy(() => import('@/views/DeptOverview'))
const OverviewView = lazy(() => import('@/views/OverviewView'))
const DeptTodo = lazy(() => import('@/views/DeptTodo'))
const TaskFormView = lazy(() => import('@/views/TaskFormView'))
const StoresView = lazy(() => import('@/views/StoresView'))
const TrainingView = lazy(() => import('@/views/TrainingView'))
const TrainingManageView = lazy(() => import('@/views/TrainingManageView'))
const PatrolManageView = lazy(() => import('@/views/PatrolManageView'))
const MobileWorkbenchView = lazy(() => import('@/views/MobileWorkbenchView'))
const MobileAdminGuard = lazy(() => import('@/mobile-admin/MobileAdminGuard'))
const MobileAdminLayout = lazy(() => import('@/mobile-admin/MobileAdminLayout'))
const MobileHomePage = lazy(() => import('@/mobile-admin/pages/MobileHomePage'))
const MobileWorkbenchPage = lazy(() => import('@/mobile-admin/pages/MobileWorkbenchPage'))
const MobileListPage = lazy(() => import('@/mobile-admin/pages/MobileListPage'))
const MobileProfilePage = lazy(() => import('@/mobile-admin/pages/MobileProfilePage'))

function RouteFallback() {
  return (
    <div className="flex min-h-[260px] w-full items-center justify-center p-8">
      <ParticleLoader size={56} label="正在加载页面…" />
    </div>
  )
}
import { lastRoute } from '@/lib/route-memory'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  isAnyAdmin,
  isExternalSession,
  isLoggedIn
} from '@/utils/auth'
import {
  defaultDepartmentKey,
  isDepartmentKey,
  isStageKey
} from '@/data/org'
import type { AppModuleKey } from '@/types/domain'

/* 登录守卫：未登录先进登录页（带回跳地址） */
function RequireAuth() {
  const location = useLocation()
  if (!isLoggedIn()) {
    const fullPath = `${location.pathname}${location.search}`
    const redirect = fullPath && fullPath !== '/' ? fullPath : undefined
    return <Navigate to={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'} replace />
  }
  return <Outlet />
}

/* 登录 / 注册页：已登录不再停留 */
function PublicOnly({ children }: { children: ReactNode }) {
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  if (session) {
    if (IS_STANDALONE_LEARNER || session.isExternal) {
      return <Navigate to="/course-manage" replace />
    }
    return <Navigate to={isMobileViewport ? '/m-admin' : '/home'} replace />
  }
  return <>{children}</>
}

/* 仅内部员工可访问（外部员工自动进入课程预览） */
function InternalOnly({ children }: { children: ReactNode }) {
  if (isExternalSession(getSession())) return <Navigate to="/course-manage" replace />
  return <>{children}</>
}
/* 全局视图（首页 / 总览）：仅原始管理员可见，部门管理员与普通成员直接进入各自所属部门，外部员工进入课程预览 */
function GlobalGuard({ children }: { children: ReactNode }) {
  const session = getSession()
  if (isExternalSession(session)) return <Navigate to="/course-manage" replace />
  const scope = allowedDepartmentsOf(session)
  if (scope && scope.length > 0) return <Navigate to={`/dept/${scope[0]}`} replace />
  return <>{children}</>
}

/* 全门店管理：原始管理员与客服中心（kefu）账号均可访问 */
function StoresGuard({ children }: { children: ReactNode }) {
  const session = getSession()
  if (isExternalSession(session)) return <Navigate to="/course-manage" replace />
  if (!canAccessStores(session)) {
    const scope = allowedDepartmentsOf(session)
    if (scope && scope.length > 0) return <Navigate to={`/dept/${scope[0]}`} replace />
    return <Navigate to="/home" replace />
  }
  return <>{children}</>
}

/* 首页：移动端统一跳转至 /m-admin/home；PC 端受限账号直接进入授权部门 */
function HomeGuard() {
  const isMobileViewport = useIsMobileViewport()
  if (isMobileViewport) {
    return <Navigate to="/m-admin/home" replace />
  }
  return (
    <GlobalGuard>
      <DeptOverview global />
    </GlobalGuard>
  )
}

/* 人员权限：原始管理员与部门管理员均可进入（页面内按管辖范围过滤） */
function AdminGuard({ children }: { children: ReactNode }) {
  const denied = !isAnyAdmin(getSession())
  const notified = useRef(false)
  useEffect(() => {
    if (denied && !notified.current) {
      notified.current = true
      toast('仅管理员可访问人员权限管理', 'warning')
    }
  }, [denied])
  if (denied) return <Navigate to="/home" replace />
  return <>{children}</>
}

/* 部门 / 阶段参数校验与可查看范围（不同部门账号严格隔离，只能看本部门） */
function DeptGuard({ children }: { children: ReactNode }) {
  const { dept, stage } = useParams()
  const session = getSession()
  const external = isExternalSession(session)
  const scope = allowedDepartmentsOf(session)
  const notified = useRef(false)

  const deptKey = typeof dept === 'string' ? dept : ''
  const invalidDept = !isDepartmentKey(deptKey)
  const invalidStage = Boolean(stage) && !isStageKey(typeof stage === 'string' ? stage : '')
  const outOfScope = !external && !invalidDept && scope && !scope.some((key) => key === deptKey)

  useEffect(() => {
    if (outOfScope && !notified.current) {
      notified.current = true
      toast('当前账号仅可访问本部门信息', 'warning')
    }
  }, [outOfScope])

  if (external) return <Navigate to="/course-manage" replace />
  if (invalidDept) {
    const fallback = scope?.[0] ?? defaultDepartmentKey
    return <Navigate to={`/dept/${fallback}`} replace />
  }
  if (invalidStage) return <Navigate to={`/dept/${deptKey}`} replace />
  if (outOfScope && scope && scope.length > 0) return <Navigate to={`/dept/${scope[0]}`} replace />
  return <>{children}</>
}

/* 独立专项模块守卫（加盟商管理 / 培训管理） */
function ModuleGuard({ mod, children }: { mod: AppModuleKey; children: ReactNode }) {
  const session = getSession()
  const external = isExternalSession(session)
  const denied = !canAccessModule(mod, session)
  const notified = useRef(false)
  useEffect(() => {
    if (denied && !notified.current) {
      notified.current = true
      const label =
        mod === 'training' ? '加盟商管理' : mod === 'patrol' ? '巡店后台' : '阿蛮学院后台'
      toast(`当前账号未开通「${label}」权限`, 'warning')
    }
  }, [denied, mod])
  if (external && mod !== 'course_manage') return <Navigate to="/course-manage" replace />
  if (denied) return <Navigate to={external ? '/course-manage' : '/home'} replace />
  return <>{children}</>
}

/* 工作台入口：移动端统一收口至 /m-admin/workbench，PC 端回落至 /home */
function WorkbenchGuard({ children }: { children: ReactNode }) {
  const isMobileViewport = useIsMobileViewport()
  if (!isMobileViewport) return <Navigate to="/home" replace />
  if (children) return <Navigate to="/m-admin/workbench" replace />
  return <Navigate to="/m-admin/workbench" replace />
}

function RestoreRoute() {
  const isMobileViewport = useIsMobileViewport()
  if (IS_STANDALONE_LEARNER || isExternalSession(getSession())) {
    return <Navigate to="/course-manage" replace />
  }
  if (isMobileViewport) {
    return <Navigate to="/m-admin" replace />
  }
  const saved = lastRoute()
  return <Navigate to={saved ?? '/home'} replace />
}

function RedirectLegacyStage() {
  const { dept, stage } = useParams<{ dept?: string; stage?: string }>()
  const safeDept = dept || 'zhaoshang'
  return <Navigate to={stage ? `/dept/${safeDept}?stage=${encodeURIComponent(stage)}` : `/dept/${safeDept}`} replace />
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
      <Route path="/login" element={<PublicOnly><LoginView /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><RegisterView /></PublicOnly>} />
      <Route element={<RequireAuth />}>
        <Route
          path="/m-admin"
          element={
            <MobileAdminGuard>
              <MobileAdminLayout />
            </MobileAdminGuard>
          }
        >
          <Route index element={<Navigate to="/m-admin/home" replace />} />
          <Route path="home" element={<MobileHomePage />} />
          <Route path="workbench" element={<MobileWorkbenchPage />} />
          <Route path="list" element={<MobileListPage />} />
          <Route path="profile" element={<MobileProfilePage />} />
          <Route path="*" element={<Navigate to="/m-admin/home" replace />} />
        </Route>
        <Route element={<AppLayout />}>
          <Route path="/" element={<RestoreRoute />} />
          <Route path="/home" element={<HomeGuard />} />
          <Route path="/workbench" element={<InternalOnly><WorkbenchGuard><MobileWorkbenchView /></WorkbenchGuard></InternalOnly>} />
          <Route path="/overview" element={<GlobalGuard><OverviewView /></GlobalGuard>} />
          <Route path="/stores" element={<StoresGuard><StoresView /></StoresGuard>} />
          <Route path="/dept/:dept" element={<DeptGuard><DeptOverview /></DeptGuard>} />
          <Route path="/dept/:dept/stage/:stage" element={<DeptGuard><RedirectLegacyStage /></DeptGuard>} />
          <Route
            path="/dept/:dept/stage/:stage/task/:code"
            element={<DeptGuard><TaskFormView /></DeptGuard>}
          />
          <Route path="/dept/:dept/todo" element={<DeptGuard><DeptTodo /></DeptGuard>} />
          <Route
            path="/training"
            element={<ModuleGuard mod="training"><TrainingView /></ModuleGuard>}
          />
          <Route
            path="/course-manage"
            element={<ModuleGuard mod="course_manage"><TrainingManageView /></ModuleGuard>}
          />
          <Route
            path="/patrol"
            element={<ModuleGuard mod="patrol"><PatrolManageView /></ModuleGuard>}
          />
          <Route path="/settings" element={<InternalOnly><SettingsView /></InternalOnly>} />
          <Route
            path="/settings/permissions"
            element={<AdminGuard><PermissionsView /></AdminGuard>}
          />
          <Route path="*" element={<RestoreRoute />} />
        </Route>
      </Route>
      </Routes>
    </Suspense>
  )
}

import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useRef,
  type ErrorInfo,
  type ReactNode
} from 'react'
import { Navigate, Outlet, Routes, Route, useLocation, useParams } from 'react-router-dom'
import AppLayout from '@/App'
import { ParticleLoader } from '@/components/ParticleLoader'
import { IS_STANDALONE_LEARNER } from '@/api/client'
import { useIsMobileViewport } from '@/lib/viewport'
import { toast } from '@/lib/toast'
import LoginView from '@/views/LoginView'

const RegisterView = lazy(() => import('@/views/RegisterView'))
const SettingsView = lazy(() => import('@/views/SettingsView'))
const PermissionsView = lazy(() => import('@/views/PermissionsView'))
const OperationLogsView = lazy(() => import('@/views/OperationLogsView'))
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
  canAccessOverview,
  canAccessStores,
  canViewOperationLogs,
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
/* 全周期总览：仅总管理员与部门主管可见，普通成员回落首页 */
function GlobalGuard({ children }: { children: ReactNode }) {
  const session = getSession()
  if (isExternalSession(session)) return <Navigate to="/course-manage" replace />
  if (!canAccessOverview(session)) return <Navigate to="/home" replace />
  return <>{children}</>
}

/* 全门店管理：所有内部员工均可进入（页面内按地区自动隔离） */
function StoresGuard({ children }: { children: ReactNode }) {
  const session = getSession()
  if (isExternalSession(session)) return <Navigate to="/course-manage" replace />
  if (!canAccessStores(session)) return <Navigate to="/home" replace />
  return <>{children}</>
}

/* 首页：所有内部员工均可进入；移动端统一跳转至 /m-admin/home */
function HomeGuard() {
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  if (isExternalSession(session)) return <Navigate to="/course-manage" replace />
  if (isMobileViewport) {
    return <Navigate to="/m-admin/home" replace />
  }
  return <DeptOverview global />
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

/* 操作日志仅限部门主管及以上（原始管理员 / 部门管理）访问 */
function DeptLeaderGuard({ children }: { children: ReactNode }) {
  const session = getSession()
  const external = isExternalSession(session)
  const denied = !canViewOperationLogs(session)
  const notified = useRef(false)
  useEffect(() => {
    if (denied && !notified.current) {
      notified.current = true
      toast('仅部门主管及以上可查看操作日志', 'warning')
    }
  }, [denied])
  if (denied) return <Navigate to={external ? '/course-manage' : '/home'} replace />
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
  const denied = !external && !canAccessModule(mod, session)
  const notified = useRef(false)
  useEffect(() => {
    if (denied && !notified.current) {
      notified.current = true
      const label =
        mod === 'training' ? '加盟商管理' : mod === 'patrol' ? '巡店后台' : '阿蛮学院后台'
      toast(`当前账号未开通「${label}」权限`, 'warning')
    }
  }, [denied, mod])
  if (external) {
    return mod === 'course_manage' ? <>{children}</> : <Navigate to="/course-manage" replace />
  }
  if (denied) return <Navigate to="/home" replace />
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

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; componentStack: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { error: null, componentStack: '' }
  }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[RouteErrorBoundary]', error, info)
    const stackLines = (info.componentStack || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join('\n')
    this.setState({ componentStack: stackLines })
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children
    const message = this.state.error.message || '页面加载异常'
    return (
      <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--neutral-1,#f4f4f5)] px-6 text-center text-[var(--ink,#18181b)]">
        <div className="w-full max-w-sm rounded-2xl bg-[var(--neutral-2,#ffffff)] p-6 shadow-lg">
          <h2 className="text-[16px] font-semibold">页面加载中断</h2>
          <p className="mt-2 break-words text-[12.5px] leading-relaxed text-[var(--ink-3,#71717a)]">
            {message}
          </p>
          {this.state.componentStack || this.state.error.stack ? (
            <pre className="mt-2 max-h-28 overflow-auto rounded-xl bg-black/[0.04] p-2 text-left font-mono text-[10px] leading-snug text-[var(--ink-3,#71717a)]">
              {this.state.componentStack ||
                (this.state.error.stack || '').split('\n').slice(0, 6).join('\n')}
            </pre>
          ) : null}
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                window.location.href = '/login'
              }}
              className="flex-1 rounded-xl bg-[var(--neutral-3,#ebecef)] py-2.5 text-[13px] font-medium"
            >
              返回登录
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 rounded-xl bg-[var(--primary,#4f46e5)] py-2.5 text-[13px] font-medium text-white"
            >
              重新加载
            </button>
          </div>
        </div>
      </div>
    )
  }
}

export default function AppRoutes() {
  return (
    <RouteErrorBoundary>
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
          <Route
            path="/settings/logs"
            element={<DeptLeaderGuard><OperationLogsView /></DeptLeaderGuard>}
          />
          <Route path="*" element={<RestoreRoute />} />
        </Route>
      </Route>
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}

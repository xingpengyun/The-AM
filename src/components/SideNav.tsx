import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CaretUpDown } from '@phosphor-icons/react'
import { motion } from 'motion/react'
import GraphiteClock from '@/components/GraphiteClock'
import Ico from '@/components/Ico'
import AppsStarfieldOverlay from '@/components/AppsStarfieldOverlay'
import ActiveNavGlow from '@/components/ActiveNavGlow'
import { toast } from '@/lib/toast'
import { departments, isDepartmentKey } from '@/data/org'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessOverview,
  canAccessStores,
  canViewOperationLogs,
  devSwitchAccount,
  getSession,
  isExternalSession,
  listDevSwitchAccounts,
  logout,
  roleLabel
} from '@/utils/auth'
import type { DepartmentKey } from '@/types/domain'

function parseDeptKey(pathname: string): DepartmentKey | null {
  const match = pathname.match(/^\/dept\/([^/]+)/)
  const key = match?.[1]
  return isDepartmentKey(key) ? key : null
}

const ACTIVE_PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 30,
  mass: 0.7
}

const HOVER_PILL_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.55
}

function ActivePill() {
  const { pathname } = useLocation()
  return (
    <motion.span
      layoutId="sidebar-active-pill"
      transition={ACTIVE_PILL_SPRING}
      className="side-active-pill-bg"
      aria-hidden="true"
    >
      <ActiveNavGlow triggerKey={pathname} />
    </motion.span>
  )
}

function HoverPill({ scope = 'main' }: { scope?: 'main' | 'apps' }) {
  return (
    <motion.span
      layoutId={scope === 'apps' ? 'sidebar-apps-hover-pill' : 'sidebar-hover-pill'}
      transition={HOVER_PILL_SPRING}
      className="side-hover-pill-bg"
      aria-hidden="true"
    />
  )
}

export interface SideNavProps {
  collapsed: boolean
  onNavigateMobile?: () => void
}

export default function SideNav({ collapsed, onNavigateMobile }: SideNavProps) {
  const location = useLocation()
  const navigate = useNavigate()

  const isHome = location.pathname === '/home'
  const isOverview = location.pathname === '/overview'
  const isStores = location.pathname === '/stores'
  const isTraining = location.pathname.startsWith('/training')
  const isCourseManage = location.pathname.startsWith('/course-manage')
  const isPatrol = location.pathname.startsWith('/patrol')
  const currentDeptKey = parseDeptKey(location.pathname)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [devSwitchOpen, setDevSwitchOpen] = useState(false)
  const [prismRun, setPrismRun] = useState(0)
  const [appsWarp, setAppsWarp] = useState(false)
  const [hoveredNav, setHoveredNav] = useState<string | null>(null)
  const [hoveredApp, setHoveredApp] = useState<string | null>(null)
  const prevCollapsedRef = useRef(collapsed)
  const userMenuRef = useRef<HTMLDivElement | null>(null)
  const isDevEnv = import.meta.env.DEV
  const devAccounts = isDevEnv && userMenuOpen ? listDevSwitchAccounts() : []

  useEffect(() => {
    if (prevCollapsedRef.current !== collapsed) {
      prevCollapsedRef.current = collapsed
      setPrismRun((n) => n + 1)
    }
  }, [collapsed])
  const touchStartXRef = useRef<number | null>(null)
  const touchStartYRef = useRef<number | null>(null)

  useEffect(() => {
    if (!userMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUserMenuOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [userMenuOpen])

  /* 侧栏全量展示：仅原始管理员 allowedKeys 为 null（全开放）；其余账号非授权项置灰禁点；外部员工仅可见培训课程 */
  const session = getSession()
  const isExternal = isExternalSession(session)
  const scopeList = allowedDepartmentsOf(session)
  const allowedKeys = scopeList ? new Set(scopeList) : null
  const canSeeHome = !isExternal
  const canSeeOverview = !isExternal && canAccessOverview(session)
  const canSeeStores = canAccessStores(session)
  const canTraining = !isExternal && canAccessModule('training', session)
  const canCourseManage = isExternal || canAccessModule('course_manage', session)
  const canPatrol = !isExternal && canAccessModule('patrol', session)

  function goTo(path: string, alreadyActive: boolean, disabled = false): void {
    if (disabled) return
    if (!alreadyActive) {
      navigate(path)
    }
    onNavigateMobile?.()
  }

  return (
    <aside
      className={`aside${collapsed ? ' is-collapsed' : ''}`}
      onTouchStart={(e) => {
        if (collapsed || window.innerWidth > 860) return
        const t = e.touches[0]
        touchStartXRef.current = t.clientX
        touchStartYRef.current = t.clientY
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null || touchStartYRef.current === null) return
        const t = e.changedTouches[0]
        const dx = t.clientX - touchStartXRef.current
        const dy = Math.abs(t.clientY - touchStartYRef.current)
        touchStartXRef.current = null
        touchStartYRef.current = null
        if (dx < -56 && dy < 72) {
          onNavigateMobile?.()
        }
      }}
    >
      {prismRun > 0 ? (
        <span className="side-edge-prism-track" aria-hidden="true">
          <span
            key={prismRun}
            data-dir={collapsed ? 'down' : 'up'}
            className="side-edge-prism is-playing"
          />
        </span>
      ) : null}
      <div className="side-inner">
        <div className="side-brand">
          <span className="side-brand-wordmark">云阿蛮</span>
          <div className="shrink-0 overflow-hidden rounded-[10px] shadow-sm ring-1 ring-black/10 dark:ring-white/10">
            <GraphiteClock size={36} />
          </div>
          <button
            type="button"
            className="side-mobile-close"
            aria-label="收起导航抽屉"
            onClick={() => onNavigateMobile?.()}
          >
            ×
          </button>
        </div>

        <nav className="side-nav" aria-label="主导航" onMouseLeave={() => setHoveredNav(null)}>
          {!isExternal ? (
            <div className="side-group side-group--global">
              <button
                type="button"
                disabled={!canSeeHome}
                className={`side-item${isHome ? ' active' : ''}${!canSeeHome ? ' is-disabled' : ''}`}
                aria-current={isHome ? 'page' : undefined}
                onMouseEnter={() => canSeeHome && setHoveredNav('home')}
                onClick={() => goTo('/home', isHome, !canSeeHome)}
              >
                {hoveredNav === 'home' && !isHome ? <HoverPill /> : null}
                {isHome ? <ActivePill /> : null}
                <Ico name="grid" size={17} weight={isHome ? 'bold' : 'regular'} />
                <span className="side-item-label">首页看板</span>
              </button>
              <button
                type="button"
                disabled={!canSeeOverview}
                title={!canSeeOverview ? '仅部门主管可查看全周期总览' : undefined}
                className={`side-item${isOverview ? ' active' : ''}${!canSeeOverview ? ' is-disabled' : ''}`}
                aria-current={isOverview ? 'page' : undefined}
                onMouseEnter={() => canSeeOverview && setHoveredNav('overview')}
                onClick={() => goTo('/overview', isOverview, !canSeeOverview)}
              >
                {hoveredNav === 'overview' && !isOverview ? <HoverPill /> : null}
                {isOverview ? <ActivePill /> : null}
                <Ico name="layers" size={17} weight={isOverview ? 'bold' : 'regular'} />
                <span className="side-item-label">全周期总览</span>
                {!canSeeOverview ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
              <button
                type="button"
                disabled={!canSeeStores}
                className={`side-item${isStores ? ' active' : ''}${!canSeeStores ? ' is-disabled' : ''}`}
                aria-current={isStores ? 'page' : undefined}
                onMouseEnter={() => canSeeStores && setHoveredNav('stores')}
                onClick={() => goTo('/stores', isStores, !canSeeStores)}
              >
                {hoveredNav === 'stores' && !isStores ? <HoverPill /> : null}
                {isStores ? <ActivePill /> : null}
                <Ico name="store" size={17} weight={isStores ? 'bold' : 'regular'} />
                <span className="side-item-label">全门店管理</span>
                {!canSeeStores ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
            </div>
          ) : null}

          {!isExternal ? (
            <div className="side-group side-group--depts">
              <div className="side-group-title">业务部门</div>
              {departments.map((d) => {
                const allowed = allowedKeys === null || allowedKeys.has(d.key)
                const active = allowed && currentDeptKey === d.key
                return (
                  <button
                    key={d.key}
                    type="button"
                    disabled={!allowed}
                    title={!allowed ? `无「${d.name}」访问权限` : d.name}
                    className={`side-item${active ? ' active' : ''}${!allowed ? ' is-disabled' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onMouseEnter={() => allowed && setHoveredNav(`dept:${d.key}`)}
                    onClick={() => goTo(`/dept/${d.key}`, active, !allowed)}
                  >
                    {hoveredNav === `dept:${d.key}` && !active ? <HoverPill /> : null}
                    {active ? <ActivePill /> : null}
                    <Ico name={d.icon} size={17} weight={active ? 'bold' : 'regular'} />
                    <span className="side-item-label">{d.name}</span>
                    {!allowed ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div
            className="side-group side-group--apps"
            onPointerEnter={() => {
              setAppsWarp(true)
              setHoveredNav(null)
            }}
            onPointerLeave={() => {
              setAppsWarp(false)
              setHoveredApp(null)
            }}
            onTouchStart={() => setAppsWarp(true)}
            onTouchEnd={() => setAppsWarp(false)}
            onTouchCancel={() => setAppsWarp(false)}
          >
            <AppsStarfieldOverlay active={appsWarp} />
            <div className="side-group-title">{isExternal ? '门店学习' : '专项应用'}</div>
            {!isExternal ? (
              <button
                type="button"
                disabled={!canTraining}
                title={!canTraining ? '未开通「加盟商管理」权限，请联系管理员' : '加盟商管理'}
                className={`side-item${isTraining ? ' active' : ''}${!canTraining ? ' is-disabled' : ''}`}
                aria-current={isTraining ? 'page' : undefined}
                onMouseEnter={() => canTraining && setHoveredApp('training')}
                onClick={() => goTo('/training', isTraining, !canTraining)}
              >
                {hoveredApp === 'training' && !isTraining ? <HoverPill scope="apps" /> : null}
                {isTraining ? <ActivePill /> : null}
                <Ico name="book" size={16} weight={isTraining ? 'bold' : 'regular'} />
                <span className="side-item-label">加盟商管理</span>
                {!canTraining ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
            ) : null}
            <button
              type="button"
              disabled={!canCourseManage}
              title={!canCourseManage ? '未开通「阿蛮学院后台」权限，请联系管理员' : isExternal ? '课程预览' : '阿蛮学院后台'}
              className={`side-item${isCourseManage ? ' active' : ''}${!canCourseManage ? ' is-disabled' : ''}`}
              aria-current={isCourseManage ? 'page' : undefined}
              onMouseEnter={() => canCourseManage && setHoveredApp('course-manage')}
              onClick={() => goTo('/course-manage', isCourseManage, !canCourseManage)}
            >
              {hoveredApp === 'course-manage' && !isCourseManage ? <HoverPill scope="apps" /> : null}
              {isCourseManage ? <ActivePill /> : null}
              <Ico name="video" size={16} weight={isCourseManage ? 'bold' : 'regular'} />
              <span className="side-item-label">{isExternal ? '课程预览' : '阿蛮学院后台'}</span>
              {!canCourseManage ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
            </button>
            {!isExternal ? (
              <button
                type="button"
                disabled={!canPatrol}
                title={!canPatrol ? '未开通「巡检设置」权限，请联系管理员' : '巡检设置'}
                className={`side-item${isPatrol ? ' active' : ''}${!canPatrol ? ' is-disabled' : ''}`}
                aria-current={isPatrol ? 'page' : undefined}
                onMouseEnter={() => canPatrol && setHoveredApp('patrol')}
                onClick={() => goTo('/patrol', isPatrol, !canPatrol)}
              >
                {hoveredApp === 'patrol' && !isPatrol ? <HoverPill scope="apps" /> : null}
                {isPatrol ? <ActivePill /> : null}
                <Ico name="clipboard" size={16} weight={isPatrol ? 'bold' : 'regular'} />
                <span className="side-item-label">巡检设置</span>
                {!canPatrol ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
            ) : null}
          </div>
        </nav>

        <div ref={userMenuRef} className="aside-foot relative">
          {userMenuOpen ? (
            <div
              role="menu"
              aria-label="账号菜单"
              className={`min-pop-in absolute z-50 rounded-xl border border-[var(--sb-border)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--elevation-pop)] ${
                collapsed
                  ? 'bottom-2 left-[calc(100%+10px)] w-[192px]'
                  : 'bottom-[calc(100%+8px)] left-2.5 right-2.5'
              }`}
            >
              {!isExternal ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false)
                      navigate('/settings')
                      onNavigateMobile?.()
                    }}
                    className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Ico name="user" size={14} className="shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{session?.displayName ?? '邢鹏昀'} · 个人资料</span>
                  </button>
                  {session?.role === 'admin' ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false)
                        navigate('/settings/permissions')
                        onNavigateMobile?.()
                      }}
                      className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-hover)]"
                    >
                      <Ico name="users" size={14} className="shrink-0 text-[var(--text-muted)]" />
                      <span>人员权限</span>
                    </button>
                  ) : null}
                  {canViewOperationLogs(session) ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false)
                        navigate('/settings/logs')
                        onNavigateMobile?.()
                      }}
                      className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-surface-hover)]"
                    >
                      <Ico name="history" size={14} className="shrink-0 text-[var(--text-muted)]" />
                      <span>操作日志</span>
                    </button>
                  ) : null}
                  {isDevEnv && devAccounts.length > 1 ? (
                    <div className="my-1">
                      <button
                        type="button"
                        onClick={() => setDevSwitchOpen((v) => !v)}
                        className="flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--primary)] transition hover:bg-[var(--bg-surface-hover)]"
                      >
                        <span className="flex items-center gap-2">
                          <Ico name="users" size={14} className="shrink-0" />
                          <span>快速切号</span>
                        </span>
                        <span className="text-[10px] opacity-70">
                          {devSwitchOpen ? '▾' : '▸'}
                        </span>
                      </button>
                      {devSwitchOpen ? (
                        <div className="mt-1 max-h-[210px] space-y-0.5 overflow-y-auto rounded-lg bg-[var(--neutral-3)]/55 p-1">
                          {devAccounts.map((acc) => {
                            const isCurrent = acc.username === session?.username
                            return (
                              <button
                                key={acc.username}
                                type="button"
                                disabled={isCurrent}
                                onClick={() => {
                                  try {
                                    const next = devSwitchAccount(acc.username)
                                    setUserMenuOpen(false)
                                    setDevSwitchOpen(false)
                                    toast(`已切换为 ${next.displayName}`, 'success')
                                    window.location.href = '/home'
                                  } catch (err) {
                                    toast(
                                      err instanceof Error ? err.message : '切号失败',
                                      'warning'
                                    )
                                  }
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition ${
                                  isCurrent
                                    ? 'bg-[var(--primary)]/12 font-semibold text-[var(--primary)]'
                                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                                }`}
                              >
                                <span className="truncate">{acc.displayName}</span>
                                <span className="shrink-0 text-[10.5px] text-[var(--text-muted)]">
                                  {roleLabel(acc.role)}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="my-1 h-px bg-[var(--sb-border)]" />
                </>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setUserMenuOpen(false)
                  logout()
                  toast('已退出登录', 'success')
                  navigate('/login', { replace: true })
                }}
                className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--min-coral-ink)] transition hover:bg-[var(--min-coral-soft)]"
              >
                <Ico name="logout" size={14} className="shrink-0" />
                <span>退出登录</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            aria-expanded={userMenuOpen}
            aria-label={`账号：${session?.displayName ?? '邢鹏昀'}`}
            onClick={() => setUserMenuOpen((v) => !v)}
            className="side-user-btn flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[12px] border border-[var(--sb-border)] bg-[var(--sb-hover-bg)] px-2.5 py-2 text-left transition-colors hover:bg-[var(--sb-active-bg)] active:scale-[0.98]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[var(--sb-border)] bg-[var(--sb-active-bg)] text-[12.5px] font-medium text-[var(--sb-text-active)]">
                {(session?.displayName ?? '邢鹏昀').slice(0, 1)}
              </span>
              <div className="side-user-meta min-w-0">
                <div className="truncate text-[12.5px] font-medium leading-tight text-[var(--sb-text-hover)]">
                  {session?.displayName ?? '邢鹏昀'}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] leading-tight text-[var(--sb-group)]">
                  {session?.role === 'admin'
                    ? '总管理员'
                    : session?.role === 'dept_admin'
                      ? '部门管理'
                      : session?.role === 'region_admin'
                        ? '区域管理'
                        : isExternal
                          ? '门店学习端'
                          : session?.department === 'quyu'
                            ? '区域督导'
                            : '部门成员'}
                </div>
              </div>
            </div>
            <CaretUpDown
              size={14}
              weight="bold"
              className="side-user-caret shrink-0 text-[var(--sb-icon)] opacity-75"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </aside>
  )
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import GraphiteClock from '@/components/GraphiteClock'
import Ico from '@/components/Ico'
import { toast } from '@/lib/toast'
import { departments, isDepartmentKey } from '@/data/org'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  isExternalSession,
  logout
} from '@/utils/auth'
import type { DepartmentKey } from '@/types/domain'

function parseDeptKey(pathname: string): DepartmentKey | null {
  const match = pathname.match(/^\/dept\/([^/]+)/)
  const key = match?.[1]
  return isDepartmentKey(key) ? key : null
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
  const isInspection = location.pathname.startsWith('/inspection')
  const isTraining = location.pathname.startsWith('/training')
  const isCourseManage = location.pathname.startsWith('/course-manage')
  const currentDeptKey = parseDeptKey(location.pathname)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement | null>(null)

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

  const navRef = useRef<HTMLElement | null>(null)
  const [pill, setPill] = useState<{ top: number; height: number; visible: boolean; animate: boolean }>({
    top: 0,
    height: 36,
    visible: false,
    animate: false
  })
  const hasMeasuredRef = useRef(false)

  const measurePill = useCallback(() => {
    const navEl = navRef.current
    if (!navEl) return
    const activeBtn = navEl.querySelector<HTMLElement>('.side-item.active')
    if (!activeBtn) {
      setPill((prev) => (prev.visible ? { ...prev, visible: false } : prev))
      return
    }
    const navRect = navEl.getBoundingClientRect()
    const btnRect = activeBtn.getBoundingClientRect()
    const top = btnRect.top - navRect.top + navEl.scrollTop
    const height = btnRect.height
    const animate = hasMeasuredRef.current
    hasMeasuredRef.current = true
    setPill({ top, height, visible: true, animate })
  }, [])

  useLayoutEffect(() => {
    measurePill()
  }, [location.pathname, collapsed, measurePill])

  useLayoutEffect(() => {
    const navEl = navRef.current
    if (!navEl || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measurePill())
    ro.observe(navEl)
    return () => ro.disconnect()
  }, [measurePill])

  /* 侧栏全量展示：仅原始管理员 allowedKeys 为 null（全开放）；其余账号非授权项置灰禁点；外部员工仅可见培训课程 */
  const session = getSession()
  const isExternal = isExternalSession(session)
  const scopeList = allowedDepartmentsOf(session)
  const allowedKeys = scopeList ? new Set(scopeList) : null
  const canSeeGlobal = !isExternal && allowedKeys === null
  const canSeeStores = canAccessStores(session)
  const canInspection = !isExternal && canAccessModule('inspection', session)
  const canTraining = !isExternal && canAccessModule('training', session)
  const canCourseManage = isExternal || canAccessModule('course_manage', session)

  function goTo(path: string, alreadyActive: boolean, disabled = false): void {
    if (disabled) return
    if (!alreadyActive) {
      navigate(path)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    onNavigateMobile?.()
  }

  return (
    <aside
      className={`aside${collapsed ? ' is-collapsed' : ''}`}
      aria-hidden={collapsed || undefined}
    >
      <div className="side-inner">
        <div className="side-brand">
          <span className="side-brand-wordmark">云阿蛮</span>
          <GraphiteClock size={42} />
          <button
            type="button"
            className="side-mobile-close"
            aria-label="收起导航抽屉"
            onClick={() => onNavigateMobile?.()}
          >
            ×
          </button>
        </div>

        <nav ref={navRef} className="side-nav" aria-label="主导航">
          <span
            aria-hidden="true"
            className={`side-active-pill${pill.visible ? ' is-visible' : ''}${pill.animate ? ' is-animated' : ''}`}
            style={
              {
                height: `${pill.height}px`,
                transform: `translate3d(0, ${pill.top}px, 0)`,
                /* 仅当选中胶囊处于顶部斜向光束覆盖区间（top < 250px）内时触发反光，光束外反光归零 */
                '--pill-glare': Math.max(0, Math.min(1, 1 - Math.max(0, pill.top - 48) / 200)).toFixed(2),
                '--pill-glare-x': `${Math.min(86, Math.max(38, 42 + (pill.top / 230) * 44)).toFixed(0)}%`
              } as CSSProperties
            }
          />
          {!isExternal ? (
            <div className="side-group side-group--global">
              <button
                type="button"
                disabled={!canSeeGlobal}
                title={!canSeeGlobal ? '仅原始管理员可查看全局首页' : undefined}
                className={`side-item${isHome ? ' active' : ''}${!canSeeGlobal ? ' is-disabled' : ''}`}
                aria-current={isHome ? 'page' : undefined}
                onClick={() => goTo('/home', isHome, !canSeeGlobal)}
              >
                <Ico name="grid" size={18} />
                <span className="side-item-label">首页看板</span>
                {!canSeeGlobal ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
              <button
                type="button"
                disabled={!canSeeGlobal}
                title={!canSeeGlobal ? '仅原始管理员可查看全周期总览' : undefined}
                className={`side-item${isOverview ? ' active' : ''}${!canSeeGlobal ? ' is-disabled' : ''}`}
                aria-current={isOverview ? 'page' : undefined}
                onClick={() => goTo('/overview', isOverview, !canSeeGlobal)}
              >
                <Ico name="layers" size={18} />
                <span className="side-item-label">全周期总览</span>
                {!canSeeGlobal ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
              <button
                type="button"
                disabled={!canSeeStores}
                title={!canSeeStores ? '仅原始管理员或客服中心可查看全门店管理' : undefined}
                className={`side-item${isStores ? ' active' : ''}${!canSeeStores ? ' is-disabled' : ''}`}
                aria-current={isStores ? 'page' : undefined}
                onClick={() => goTo('/stores', isStores, !canSeeStores)}
              >
                <Ico name="store" size={18} />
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
                    onClick={() => goTo(`/dept/${d.key}`, active, !allowed)}
                  >
                    <Ico name={d.icon} size={18} />
                    <span className="side-item-label">{d.name}</span>
                    {!allowed ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
                  </button>
                )
              })}
            </div>
          ) : null}
          <div className="side-group side-group--apps">
            <div className="side-group-title">{isExternal ? '门店学习' : '专项应用'}</div>
            {!isExternal ? (
              <>
                <button
                  type="button"
                  disabled={!canInspection}
                  title={!canInspection ? '未开通「督导巡店」权限，请联系管理员' : '督导巡店'}
                  className={`side-item${isInspection ? ' active' : ''}${!canInspection ? ' is-disabled' : ''}`}
                  aria-current={isInspection ? 'page' : undefined}
                  onClick={() => goTo('/inspection', isInspection, !canInspection)}
                >
                  <Ico name="clipboard" size={18} />
                  <span className="side-item-label">督导巡店</span>
                  {!canInspection ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
                </button>
                <button
                  type="button"
                  disabled={!canTraining}
                  title={!canTraining ? '未开通「加盟商管理」权限，请联系管理员' : '加盟商管理'}
                  className={`side-item${isTraining ? ' active' : ''}${!canTraining ? ' is-disabled' : ''}`}
                  aria-current={isTraining ? 'page' : undefined}
                  onClick={() => goTo('/training', isTraining, !canTraining)}
                >
                  <Ico name="book" size={18} />
                  <span className="side-item-label">加盟商管理</span>
                  {!canTraining ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
                </button>
              </>
            ) : null}
            <button
              type="button"
              disabled={!canCourseManage}
              title={!canCourseManage ? '未开通「培训管理」权限，请联系管理员' : isExternal ? '课程预览' : '培训管理'}
              className={`side-item${isCourseManage ? ' active' : ''}${!canCourseManage ? ' is-disabled' : ''}`}
              aria-current={isCourseManage ? 'page' : undefined}
              onClick={() => goTo('/course-manage', isCourseManage, !canCourseManage)}
            >
              <Ico name="video" size={18} />
              <span className="side-item-label">{isExternal ? '课程预览' : '培训管理'}</span>
              {!canCourseManage ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
            </button>
          </div>
        </nav>

        <div ref={userMenuRef} className="aside-foot relative">
          {userMenuOpen ? (
            <div
              role="menu"
              aria-label="账号菜单"
              className="min-pop-in absolute bottom-[calc(100%+8px)] left-2 right-2 z-50 rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-1.5 shadow-[var(--elevation-pop)]"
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
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--min-ink)] transition hover:bg-[var(--min-pod-soft)]"
                  >
                    <Ico name="user" size={14} className="text-[var(--min-ink-3)]" />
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
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--min-ink)] transition hover:bg-[var(--min-pod-soft)]"
                    >
                      <Ico name="users" size={14} className="text-[var(--min-ink-3)]" />
                      <span>人员权限</span>
                    </button>
                  ) : null}
                  <div className="my-1 h-px bg-[var(--line-soft)]" />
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
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--min-coral-ink)] transition hover:bg-[var(--min-coral-soft)]"
              >
                <Ico name="logout" size={14} />
                <span>退出登录</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            aria-expanded={userMenuOpen}
            aria-label={`账号：${session?.displayName ?? '邢鹏昀'}`}
            onClick={() => setUserMenuOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-[14px] border border-[var(--sidebar-border)] bg-[var(--min-flow-surface,var(--surface))] px-2.5 py-2 text-left shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08)] transition hover:border-[var(--line-strong)] active:scale-[0.98]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--min-lavender-soft)] text-[13.5px] font-bold text-[var(--min-lavender-ink)] ring-1 ring-[var(--line-soft)]">
                {(session?.displayName ?? '邢鹏昀').slice(0, 1)}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--min-flow-surface,#fff)] bg-emerald-500"
                />
              </span>
              <div className="min-w-0">
                <div className="truncate text-[12.5px] font-semibold leading-tight text-[var(--min-ink)]">
                  {session?.displayName ?? '邢鹏昀'}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] leading-tight text-[var(--min-ink-3)]">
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
            <Ico
              name="chevron-down"
              size={14}
              className={`shrink-0 text-[var(--min-ink-3)] transition-transform duration-150 ${userMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>
    </aside>
  )
}

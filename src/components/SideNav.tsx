import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import GraphiteClock from '@/components/GraphiteClock'
import Ico from '@/components/Ico'
import { departments, isDepartmentKey } from '@/data/org'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  isExternalSession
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
  const isSettings = location.pathname.startsWith('/settings')
  const currentDeptKey = parseDeptKey(location.pathname)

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
        </div>

        <nav ref={navRef} className="side-nav" aria-label="主导航">
          <span
            aria-hidden="true"
            className={`side-active-pill${pill.visible ? ' is-visible' : ''}${pill.animate ? ' is-animated' : ''}`}
            style={{
              height: `${pill.height}px`,
              transform: `translate3d(0, ${pill.top}px, 0)`
            }}
          />
          {!isExternal ? (
            <div className="side-group">
              <button
                type="button"
                disabled={!canSeeGlobal}
                title={!canSeeGlobal ? '仅原始管理员可查看全局首页' : undefined}
                className={`side-item${isHome ? ' active' : ''}${!canSeeGlobal ? ' is-disabled' : ''}`}
                aria-current={isHome ? 'page' : undefined}
                onClick={() => goTo('/home', isHome, !canSeeGlobal)}
              >
                <Ico name="grid" size={16} />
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
                <Ico name="pulse" size={16} />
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
                <Ico name="store" size={16} />
                <span className="side-item-label">全门店管理</span>
                {!canSeeStores ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
              </button>
            </div>
          ) : null}

          {!isExternal ? (
            <div className="side-group">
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
                    <Ico name={d.icon} size={16} />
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
                  <Ico name="clipboard" size={16} />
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
                  <Ico name="book" size={16} />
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
              <Ico name="video" size={16} />
              <span className="side-item-label">{isExternal ? '课程预览' : '培训管理'}</span>
              {!canCourseManage ? <Ico name="lock" size={12} className="side-item-lock" /> : null}
            </button>
          </div>
        </nav>

        {!isExternal ? (
          <div className="aside-foot">
            <button
              type="button"
              className={`side-item${isSettings ? ' active' : ''}`}
              aria-current={isSettings ? 'page' : undefined}
              onClick={() => goTo('/settings', isSettings)}
            >
              <Ico name="settings" size={16} />
              <span className="side-item-label">系统设置</span>
            </button>
          </div>
        ) : null}
      </div>
    </aside>
  )
}

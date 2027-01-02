import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import GlobalSearchModal from '@/components/GlobalSearchModal'
import HelpCenterModal from '@/components/HelpCenterModal'
import TopBarCalendarPopover from '@/components/TopBarCalendarPopover'
import TopBarMailPopover from '@/components/TopBarMailPopover'
import PixelThemeToggle from '@/components/PixelThemeToggle'
import { Tooltip } from '@/components/ui/tooltip'
import { toggleWorkspaceTheme, useWorkspaceTheme } from '@/lib/theme'
import { departmentOfParam, stageOfParam } from '@/data/org'
import { taskOf } from '@/data/tasks'
import { allowedDepartmentsOf, getSession, isExternalSession } from '@/utils/auth'

function parseDeptParam(pathname: string): string | undefined {
  return pathname.match(/^\/dept\/([^/]+)/)?.[1]
}

function parseStageParam(pathname: string): string | undefined {
  return pathname.match(/^\/dept\/[^/]+\/stage\/([^/]+)/)?.[1]
}

function parseTaskCode(pathname: string): string | undefined {
  const raw = pathname.match(/^\/dept\/[^/]+\/stage\/[^/]+\/task\/([^/]+)/)?.[1]
  return raw ? decodeURIComponent(raw) : undefined
}

interface CrumbItem {
  label: string
  to?: string
}

export interface TopBarProps {
  sidebarCollapsed: boolean
  onToggleSidebar: () => void
}

export default function TopBar({ sidebarCollapsed, onToggleSidebar }: TopBarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const theme = useWorkspaceTheme()
  const session = getSession()
  const isExternal = isExternalSession(session)
  const scope = allowedDepartmentsOf(session)
  const [searchOpen, setSearchOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const rootTarget = isExternal
    ? '/course-manage'
    : scope && scope.length > 0
      ? `/dept/${scope[0]}`
      : '/home'

  const crumbs = ((): CrumbItem[] => {
    const { pathname } = location

    if (pathname === '/home') {
      return [{ label: '首页看板' }]
    }
    if (pathname === '/overview') {
      return [{ label: '全周期总览' }]
    }
    if (pathname === '/stores') {
      return [{ label: '全门店管理' }]
    }
    if (pathname.startsWith('/training')) {
      return [{ label: '加盟商管理' }]
    }
    if (pathname.startsWith('/course-manage')) {
      return [{ label: isExternal ? '课程预览' : '阿蛮学院后台' }]
    }
    if (pathname.startsWith('/patrol')) {
      return [{ label: '巡检设置' }]
    }
    if (pathname === '/settings/permissions') {
      return [
        { label: '系统设置', to: '/settings' },
        { label: '人员权限' }
      ]
    }
    if (pathname.startsWith('/settings')) {
      return [{ label: '系统设置' }]
    }
    if (pathname.startsWith('/dept/')) {
      const dept = departmentOfParam(parseDeptParam(pathname))
      const stage = stageOfParam(parseStageParam(pathname))
      const taskCode = parseTaskCode(pathname)

      if (pathname.endsWith('/todo')) {
        return [
          { label: dept.name, to: `/dept/${dept.key}` },
          { label: '我的待办' }
        ]
      }
      if (stage && taskCode) {
        const foundTask = taskOf(dept.key, stage.key, taskCode)
        return [
          { label: dept.name, to: `/dept/${dept.key}` },
          { label: stage.name, to: `/dept/${dept.key}/stage/${stage.key}` },
          { label: foundTask ? `${foundTask.code} ${foundTask.name}` : taskCode }
        ]
      }
      if (stage) {
        return [
          { label: dept.name, to: `/dept/${dept.key}` },
          { label: stage.name }
        ]
      }
      return [{ label: dept.name }]
    }
    return [{ label: '工作台' }]
  })()

  const parentCrumbTarget = crumbs.length >= 2 ? crumbs[crumbs.length - 2]?.to : undefined
  const showMobileBack = location.pathname !== rootTarget

  function handleMobileBack(): void {
    if (parentCrumbTarget && parentCrumbTarget !== location.pathname) {
      navigate(parentCrumbTarget)
      return
    }
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(rootTarget)
  }

  return (
    <header className="topbar">
      <div className="top-left">
        <button
          type="button"
          className="top-nav-trigger"
          aria-label={sidebarCollapsed ? '展开导航栏' : '收起导航栏'}
          aria-expanded={!sidebarCollapsed}
          onClick={onToggleSidebar}
        >
          <svg
            viewBox="0 0 18 18"
            width={17}
            height={17}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="2.5" y="2.75" width="13" height="12.5" rx="2.5" />
            <path d="M6.75 2.75v12.5" />
          </svg>
        </button>

        {showMobileBack ? (
          <button
            type="button"
            className="top-back-btn"
            aria-label="返回上一页"
            onClick={handleMobileBack}
          >
            <svg
              viewBox="0 0 16 16"
              width={16}
              height={16}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10 3.5 5.5 8 10 12.5" />
            </svg>
            <span className="top-back-label">返回</span>
          </button>
        ) : null}

        <span className="top-nav-divider" aria-hidden="true" />

        <TopBarCalendarPopover />
      </div>

      <div className="top-search-wrap">
        <button
          ref={searchTriggerRef}
          type="button"
          className={`top-search-trigger${searchOpen ? ' is-open' : ''}`}
          onClick={() => setSearchOpen((prev) => !prev)}
          aria-label="打开全局搜索"
          aria-expanded={searchOpen}
        >
          <Ico name="search" size={14} />
          <span className="top-search-placeholder">搜索门店、部门或页面…</span>
          <kbd className="top-search-kbd">⌘K</kbd>
        </button>

        <GlobalSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          anchorRef={searchTriggerRef}
        />
      </div>

      <div className="top-actions">
        <Tooltip content="帮助中心 · 页面引导" side="bottom">
          <button
            type="button"
            className={`top-icon${helpOpen ? ' is-active' : ''}`}
            aria-label="帮助中心"
            aria-expanded={helpOpen}
            onClick={() => setHelpOpen((prev) => !prev)}
          >
            <Ico name="help" size={16} />
          </button>
        </Tooltip>

        <HelpCenterModal open={helpOpen} onClose={() => setHelpOpen(false)} />

        <TopBarMailPopover session={session} />

        <Tooltip content={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'} side="bottom">
          <PixelThemeToggle theme={theme} onToggle={toggleWorkspaceTheme} />
        </Tooltip>

        {!isExternal ? (
          <Tooltip content="系统设置" side="bottom">
            <button
              type="button"
              className={`top-icon${location.pathname.startsWith('/settings') ? ' is-active' : ''}`}
              aria-label="系统设置"
              onClick={() => navigate('/settings')}
            >
              <Ico name="settings" size={16} />
            </button>
          </Tooltip>
        ) : null}
      </div>
    </header>
  )
}

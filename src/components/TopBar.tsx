import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import GlobalSearchModal from '@/components/GlobalSearchModal'
import TopBarCalendarPopover from '@/components/TopBarCalendarPopover'
import PixelThemeToggle from '@/components/PixelThemeToggle'
import { DropdownMenu, type MenuItem } from '@/components/ui/dropdown-menu'
import { Tooltip } from '@/components/ui/tooltip'
import { toast } from '@/lib/toast'
import { toggleWorkspaceTheme, useWorkspaceTheme } from '@/lib/theme'
import { departmentOfParam, stageOfParam } from '@/data/org'
import {
  markAllNotificationsReadForSession,
  notificationTargetUrl,
  useNotificationsFor
} from '@/data/notifications'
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

  const isDeptOverview = /^\/dept\/[^/]+\/?$/.test(location.pathname)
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
    if (pathname.startsWith('/inspection')) {
      return [{ label: '督导巡店' }]
    }
    if (pathname.startsWith('/training')) {
      return [{ label: '加盟商管理' }]
    }
    if (pathname.startsWith('/course-manage')) {
      return [{ label: isExternal ? '课程预览' : '培训管理' }]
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
          { label: `${stage.no} ${stage.name}`, to: `/dept/${dept.key}/stage/${stage.key}` },
          { label: foundTask ? `${foundTask.code} ${foundTask.name}` : taskCode }
        ]
      }
      if (stage) {
        return [
          { label: dept.name, to: `/dept/${dept.key}` },
          { label: `${stage.no} ${stage.name}` }
        ]
      }
      return [{ label: dept.name }]
    }
    return [{ label: '工作台' }]
  })()

  const { all: myNotices, unread: unreadNotices } = useNotificationsFor(session)

  const noticeOptions: MenuItem[] =
    unreadNotices.length > 0
      ? [
          {
            key: 'summary',
            label: `有 ${unreadNotices.length} 条待处理客户通知`,
            icon: 'bell'
          },
          { key: 'd-top', separator: true },
          ...unreadNotices.slice(0, 6).map((item) => ({
            key: `ntf:${item.id}`,
            label: item.note
              ? `${item.customerTitle} · ${item.note.slice(0, 14)}`
              : item.customerTitle,
            icon: 'user' as const
          })),
          { key: 'd-end', separator: true },
          { key: 'read-all', label: '已阅读（全部标为已读）', icon: 'check' }
        ]
      : myNotices.length > 0
        ? [
            { key: 'empty', label: '暂无未读分配通知', icon: 'check' },
            { key: 'd-hist', separator: true },
            ...myNotices.slice(0, 4).map((item) => ({
              key: `hist:${item.id}`,
              label: `已读 · ${item.customerTitle}`,
              icon: 'file' as const
            }))
          ]
        : [{ key: 'empty', label: '暂无新通知', icon: 'bell' }]

  function notify(text: string): void {
    toast(text)
  }

  function onNotice(key: string): void {
    if (key === 'read-all') {
      markAllNotificationsReadForSession(session)
      toast('已标记全部通知为已阅读', 'success')
      return
    }
    if (key === 'summary') {
      navigate(notificationTargetUrl(unreadNotices[0]))
      return
    }
    if (key.startsWith('ntf:')) {
      const id = key.slice(4)
      const target = unreadNotices.find((n) => n.id === id)
      navigate(notificationTargetUrl(target))
      return
    }
    if (key.startsWith('hist:')) {
      const id = key.slice(5)
      const target = myNotices.find((n) => n.id === id)
      navigate(notificationTargetUrl(target))
    }
  }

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
        <Tooltip content={sidebarCollapsed ? '展开导航栏' : '收起导航栏'} side="bottom" delay={100}>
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
        </Tooltip>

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

        {isDeptOverview ? (
          <TopBarCalendarPopover />
        ) : (
          <>
            <nav className="top-crumbs" aria-label="路由路径导航">
              {crumbs.map((item, idx) => {
                const isLast = idx === crumbs.length - 1
                return (
                  <span
                    key={`${item.label}-${idx}`}
                    className="top-crumb-seg"
                  >
                    {idx > 0 ? (
                      <svg
                        className="top-crumb-chevron"
                        viewBox="0 0 16 16"
                        width={14}
                        height={14}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m6 4 4 4-4 4" />
                      </svg>
                    ) : null}
                    {!isLast && item.to ? (
                      <button
                        type="button"
                        className="top-crumb-btn"
                        onClick={() => navigate(item.to!)}
                      >
                        {item.label}
                      </button>
                    ) : (
                      <span
                        className={isLast ? 'top-crumb-current' : 'top-crumb-btn is-static'}
                        aria-current={isLast ? 'page' : undefined}
                      >
                        {item.label}
                      </span>
                    )}
                  </span>
                )
              })}
            </nav>
            <span className="top-nav-divider top-date-divider" aria-hidden="true" />
            <TopBarCalendarPopover />
          </>
        )}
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
        <Tooltip content="帮助中心" side="bottom">
          <button
            className="top-icon"
            aria-label="帮助中心"
            onClick={() => notify('提示：点击左上角图标可收起或展开整个导航栏')}
          >
            <Ico name="help" size={16} />
          </button>
        </Tooltip>

        <DropdownMenu items={noticeOptions} onSelect={onNotice}>
          <button
            className="top-icon"
            aria-label={unreadNotices.length > 0 ? `通知（${unreadNotices.length} 条未读）` : '通知'}
          >
            <Ico name="bell" size={16} />
            {unreadNotices.length > 0 ? <span className="dot"></span> : null}
          </button>
        </DropdownMenu>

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

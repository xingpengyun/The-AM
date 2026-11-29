import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { DropdownMenu, type MenuItem } from '@/components/ui/dropdown-menu'
import { Tooltip } from '@/components/ui/tooltip'
import { toast } from '@/lib/toast'
import { toggleWorkspaceTheme, useWorkspaceTheme } from '@/lib/theme'
import { departmentOfParam, stageOfParam } from '@/data/org'
import { getSession, logout } from '@/utils/auth'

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

export default function TopBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const theme = useWorkspaceTheme()

  const isHome = location.pathname === '/home'

  const crumbs = ((): CrumbItem[] => {
    const { pathname } = location
    if (pathname === '/home') return [{ label: '全国门店分布看板' }]
    if (pathname === '/overview') return [{ label: '总览' }]
    if (pathname === '/settings/permissions') {
      return [
        { label: '设置', to: '/settings' },
        { label: '人员权限' }
      ]
    }
    if (pathname.startsWith('/settings')) return [{ label: '设置' }]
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
        return [
          { label: dept.name, to: `/dept/${dept.key}` },
          { label: `${stage.no} ${stage.name}`, to: `/dept/${dept.key}/stage/${stage.key}` },
          { label: taskCode }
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

  const session = getSession()
  const userName = session?.displayName ?? '邢鹏昀'
  const userInitial = userName.slice(0, 1)

  const noticeOptions: MenuItem[] = [
    { key: 'n1', label: '订单 BB202611210089 已完成支付', icon: 'check' },
    { key: 'n2', label: '客户「林知远」提交了退款申请', icon: 'refund' },
    { key: 'n3', label: '本周经营周报已生成', icon: 'file' },
    { key: 'd1', separator: true },
    { key: 'all', label: '查看全部通知', icon: 'bell' }
  ]

  const userOptions: MenuItem[] = [
    { key: 'profile', label: `${userName} · 个人设置`, icon: 'user' },
    { key: 'settings', label: '系统设置', icon: 'settings' },
    { key: 'd2', separator: true },
    { key: 'logout', label: '退出登录', icon: 'logout' }
  ]

  function notify(text: string): void {
    toast(text)
  }

  function onNotice(key: string): void {
    if (key === 'all') notify('通知中心为示例模块')
    else notify('通知详情为示例内容')
  }

  function onUser(key: string): void {
    if (key === 'logout') {
      logout()
      toast('已退出登录', 'success')
      navigate('/login', { replace: true })
      return
    }
    if (key === 'settings' || key === 'profile') {
      navigate('/settings')
    }
  }

  return (
    <header className="topbar">
      {isHome || crumbs.length <= 1 ? (
        <div className="top-title">{crumbs[0]?.label ?? '工作台'}</div>
      ) : (
        <nav className="top-crumbs" aria-label="面包屑导航">
          {crumbs.map((item, idx) => (
            <span key={`${item.label}-${idx}`} className="inline-flex min-w-0 items-center gap-1.5">
              {idx > 0 ? <span className="top-crumb-sep">/</span> : null}
              {item.to ? (
                <button type="button" className="top-crumb-btn" onClick={() => navigate(item.to!)}>
                  {item.label}
                </button>
              ) : (
                <span className="top-crumb-current">{item.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="top-actions">
        <Tooltip content="帮助中心">
          <button
            className="top-icon"
            aria-label="帮助中心"
            onClick={() => notify('提示：左侧导航可进入各部门与阶段，页内右上角可查看当前任务的填报与记录')}
          >
            <Ico name="help" size={16} />
          </button>
        </Tooltip>

        <DropdownMenu items={noticeOptions} onSelect={onNotice}>
          <button className="top-icon" aria-label="通知">
            <Ico name="bell" size={16} />
            <span className="dot"></span>
          </button>
        </DropdownMenu>

        <Tooltip content={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}>
          <button
            className="top-icon"
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            onClick={toggleWorkspaceTheme}
          >
            <Ico name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
        </Tooltip>

        <DropdownMenu items={userOptions} onSelect={onUser}>
          <button className="top-avatar" aria-label={`账号：${userName}`}>
            <span className="user-initial">{userInitial}</span>
          </button>
        </DropdownMenu>
      </div>
    </header>
  )
}

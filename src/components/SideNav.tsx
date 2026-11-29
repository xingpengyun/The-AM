import { type ReactElement } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { Tooltip } from '@/components/ui/tooltip'
import { departments, isDepartmentKey } from '@/data/org'
import { getSession } from '@/utils/auth'
import yunamanLogo from '@/assets/yunaman-logo.png'
import type { DepartmentKey } from '@/types/domain'

function parseDeptKey(pathname: string): DepartmentKey | null {
  const match = pathname.match(/^\/dept\/([^/]+)/)
  const key = match?.[1]
  return isDepartmentKey(key) ? key : null
}

export default function SideNav() {
  const location = useLocation()
  const navigate = useNavigate()

  const isHome = location.pathname === '/home'
  const isOverview = location.pathname === '/overview'
  const isSettings = location.pathname.startsWith('/settings')
  const currentDeptKey = parseDeptKey(location.pathname)

  /* 可查看部门：管理员或未限制账号返回 null（全部） */
  const session = getSession()
  const allowedKeys =
    !session || session.role === 'admin' || !session.departments?.length
      ? null
      : (() => {
          const valid = session.departments.filter(isDepartmentKey)
          return valid.length ? new Set(valid) : null
        })()
  const visibleDepartments = allowedKeys
    ? departments.filter((d) => allowedKeys.has(d.key))
    : departments
  const canSeeHome = allowedKeys === null

  function goHome(): void {
    if (isHome) return
    navigate('/home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goOverview(): void {
    if (isOverview) return
    navigate('/overview')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goDept(key: DepartmentKey): void {
    if (key === currentDeptKey) return
    navigate(`/dept/${key}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function goSettings(): void {
    if (isSettings) return
    navigate('/settings')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function wrapTip(label: string, node: ReactElement) {
    return (
      <Tooltip content={label} side="right" delay={100}>
        {node}
      </Tooltip>
    )
  }

  return (
    <aside className="aside">
      <div className="side-brand" title="Bonbon Admin · 运营中台">
        <img className="side-logo" src={yunamanLogo} alt="云阿蛮" width={32} height={32} />
        <div className="side-brand-text">
          <b>Bonbon Admin</b>
          <span>运营中台</span>
        </div>
      </div>

      <nav className="side-nav">
        {canSeeHome ? (
          <div className="side-group">
            <div className="side-group-title">工作台</div>
            {wrapTip(
              '首页',
              <button
                className={`side-item${isHome ? ' active' : ''}`}
                aria-current={isHome ? 'page' : undefined}
                aria-label="首页"
                onClick={goHome}
              >
                <Ico name="home" size={16} />
                <span className="side-item-label">首页</span>
              </button>
            )}
            {wrapTip(
              '总览',
              <button
                className={`side-item${isOverview ? ' active' : ''}`}
                aria-current={isOverview ? 'page' : undefined}
                aria-label="总览"
                onClick={goOverview}
              >
                <Ico name="grid" size={16} />
                <span className="side-item-label">总览</span>
              </button>
            )}
          </div>
        ) : null}

        <div className="side-group">
          <div className="side-group-title">部门</div>
          {visibleDepartments.map((d) =>
            wrapTip(
              d.name,
              <button
                key={d.key}
                className={`side-item${currentDeptKey === d.key ? ' active' : ''}`}
                aria-current={currentDeptKey === d.key ? 'page' : undefined}
                aria-label={d.name}
                onClick={() => goDept(d.key)}
              >
                <Ico name={d.icon} size={16} />
                <span className="side-item-label">{d.name}</span>
              </button>
            )
          )}
        </div>
      </nav>

      <div className="aside-foot">
        {wrapTip(
          '系统设置',
          <button
            className={`side-item${isSettings ? ' active' : ''}`}
            aria-current={isSettings ? 'page' : undefined}
            aria-label="设置"
            onClick={goSettings}
          >
            <Ico name="settings" size={16} />
            <span className="side-item-label">设置</span>
          </button>
        )}
      </div>
    </aside>
  )
}

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { setWorkspaceTheme, useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { departmentName, departments } from '@/data/org'
import { clearTaskRecords, getAllTaskRecords } from '@/data/task-records'
import { standardTasks } from '@/data/tasks'
import {
  allowedDepartmentsOf,
  getSession,
  isAnyAdmin,
  isSuperAdmin,
  listAccounts,
  logout,
  roleLabel
} from '@/utils/auth'
import './SettingsView.css'

export default function SettingsView() {
  const navigate = useNavigate()
  const theme = useWorkspaceTheme()
  const session = getSession()
  const isAdmin = isAnyAdmin(session)
  const isRootAdmin = isSuperAdmin(session)

  const [recordCount, setRecordCount] = useState(
    () => Object.keys(getAllTaskRecords()).length
  )
  const [confirmClear, setConfirmClear] = useState(false)

  const accountStats = useMemo(() => {
    const list = listAccounts()
    const pending = list.filter((a) => a.permission === 'pending').length
    const active = list.filter((a) => a.permission === 'active').length
    return { total: list.length, pending, active }
  }, [])

  const scopeSummary = useMemo(() => {
    const scope = allowedDepartmentsOf(session)
    if (!scope) {
      return `全部 ${departments.length} 个业务部门 · 全部标准任务节点`
    }
    const deptText = scope.map((k) => departmentName(k)).join('、')
    if (session?.role === 'dept_admin' || session?.role === 'region_admin') {
      return `${deptText}（本部门全部任务节点）`
    }
    const taskCodeMap = new Map(standardTasks.map((t) => [t.id, t.code]))
    const codes = (session?.taskIds ?? [])
      .map((id) => taskCodeMap.get(id))
      .filter((c): c is string => Boolean(c))
    const taskSummary =
      codes.length === 0
        ? '未授权任务节点（进入部门显示灰色锁定界面）'
        : codes.length <= 5
          ? `已授权节点：${codes.join('、')}`
          : `已授权 ${codes.length} 项节点（${codes.slice(0, 4).join('、')} 等）`
    return `${deptText} · ${taskSummary}`
  }, [session])

  function openPermissions(): void {
    if (!isAdmin) {
      toast('仅管理员可管理人员权限', 'warning')
      return
    }
    navigate('/settings/permissions')
  }

  function handleResetRecords(): void {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    clearTaskRecords()
    setRecordCount(0)
    setConfirmClear(false)
    toast('已清空本地任务演示记录', 'success')
  }

  function handleLogout(): void {
    logout()
    toast('已退出登录', 'success')
    navigate('/login', { replace: true })
  }

  const displayName = session?.displayName ?? '未登录'

  return (
    <div className="settings-page">
      <header className="settings-header">
        <div>
          <h1>系统设置</h1>
          <p>管理界面显示模式、人员权限范围与本地工作台偏好</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="settings-card settings-profile-card">
          <div className="settings-profile-left">
            <span className="settings-avatar">{displayName.slice(0, 1)}</span>
            <div className="settings-profile-meta">
              <div className="settings-profile-name">
                <b>{displayName}</b>
                <Badge
                  variant={
                    isRootAdmin
                      ? 'lavender'
                      : session?.role === 'dept_admin'
                        ? 'sky'
                        : 'mint'
                  }
                >
                  {roleLabel(session?.role)}
                </Badge>
              </div>
              <p>可查看范围：{scopeSummary}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <Ico name="logout" size={14} />
            退出登录
          </Button>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <div>
              <h2>主题与外观</h2>
              <p>即时切换浅色 / 深色模式，设置自动保存在当前浏览器</p>
            </div>
          </div>

          <div className="settings-block">
            <div className="settings-label">显示模式</div>
            <div className="theme-mode-grid">
              <button
                type="button"
                className={`theme-mode-card${theme === 'light' ? ' on' : ''}`}
                onClick={() => setWorkspaceTheme('light')}
              >
                <div className="theme-preview is-light" aria-hidden="true">
                  <span className="tp-rail" />
                  <span className="tp-body">
                    <i className="tp-bar" />
                    <i className="tp-row" />
                    <i className="tp-row short" />
                  </span>
                </div>
                <div className="theme-mode-foot">
                  <div>
                    <b>浅色模式</b>
                    <span>清晰通透，适合日间办公</span>
                  </div>
                  {theme === 'light' ? (
                    <span className="theme-check">
                      <Ico name="check" size={12} />
                    </span>
                  ) : null}
                </div>
              </button>

              <button
                type="button"
                className={`theme-mode-card${theme === 'dark' ? ' on' : ''}`}
                onClick={() => setWorkspaceTheme('dark')}
              >
                <div className="theme-preview is-dark" aria-hidden="true">
                  <span className="tp-rail" />
                  <span className="tp-body">
                    <i className="tp-bar" />
                    <i className="tp-row" />
                    <i className="tp-row short" />
                  </span>
                </div>
                <div className="theme-mode-foot">
                  <div>
                    <b>深色模式</b>
                    <span>低眩光对比，适合暗光专注</span>
                  </div>
                  {theme === 'dark' ? (
                    <span className="theme-check">
                      <Ico name="check" size={12} />
                    </span>
                  ) : null}
                </div>
              </button>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-row-card">
            <div className="settings-row-left">
              <span className="settings-icon-tile">
                <Ico name="shield" size={18} />
              </span>
              <div className="settings-copy">
                <div className="settings-title-line">
                  <h2>人员权限管理</h2>
                  {accountStats.pending > 0 ? (
                    <Badge variant="lemon">{accountStats.pending} 位待审核</Badge>
                  ) : (
                    <Badge variant="mint">共 {accountStats.total} 个账号</Badge>
                  )}
                </div>
                <p>
                  审核自助注册人员，开通或停用账号访问权限，并精细配置每人可查看的部门工作台范围。
                </p>
              </div>
            </div>

            <Button
              size="sm"
              variant={isAdmin ? 'default' : 'outline'}
              onClick={openPermissions}
            >
              {isAdmin ? '进入管理 →' : '仅管理员可进入'}
            </Button>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-row-card">
            <div className="settings-row-left">
              <span className="settings-icon-tile is-muted">
                <Ico name="sliders" size={18} />
              </span>
              <div className="settings-copy">
                <div className="settings-title-line">
                  <h2>本地任务演示档案</h2>
                </div>
                <p>
                  当前环境将标准任务表单提交记录保存在浏览器 localStorage 中，可随时重置为初始状态。
                </p>
              </div>
            </div>

            <div className="settings-reset-actions">
              {confirmClear ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmClear(false)}
                  >
                    取消
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleResetRecords}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    确认清空
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={recordCount === 0}
                  onClick={handleResetRecords}
                >
                  重置演示记录
                </Button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { QuyuInspectionPolicyCard } from '@/components/settings/QuyuInspectionPolicyCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SPRING_PILL } from '@/lib/motion'
import {
  setWorkspaceThemePreference,
  useWorkspaceThemePreference,
  type ThemePreference
} from '@/lib/theme'
import { toast } from '@/lib/toast'
import { departmentName, departments } from '@/data/org'
import { clearTaskRecords, getAllTaskRecords } from '@/data/task-records'
import { standardTasks } from '@/data/tasks'
import { useIsMobileViewport } from '@/lib/viewport'
import {
  allowedDepartmentsOf,
  canAccessModule,
  changeMyPassword,
  getSession,
  isAnyAdmin,
  isExternalSession,
  isSuperAdmin,
  listAccounts,
  logout,
  roleLabel
} from '@/utils/auth'
import './SettingsView.css'

export default function SettingsView() {
  const navigate = useNavigate()
  const themePref = useWorkspaceThemePreference()
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  const canSwitchAcademy =
    isMobileViewport && !isExternalSession(session) && canAccessModule('course_manage', session)
  const isAdmin = isAnyAdmin(session)
  const isRootAdmin = isSuperAdmin(session)

  const [recordCount, setRecordCount] = useState(
    () => Object.keys(getAllTaskRecords()).length
  )
  const [confirmClear, setConfirmClear] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdCurrent, setPwdCurrent] = useState('')
  const [pwdNext, setPwdNext] = useState('')
  const [pwdConfirm, setPwdConfirm] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  async function handleChangePassword(): Promise<void> {
    setPwdError('')
    if (!pwdCurrent.trim()) {
      setPwdError('请输入当前密码')
      return
    }
    if (pwdNext.trim().length < 4 || pwdNext.trim().length > 20) {
      setPwdError('新密码长度需为 4～20 位')
      return
    }
    if (pwdNext.trim() !== pwdConfirm.trim()) {
      setPwdError('两次输入的新密码不一致')
      return
    }
    setPwdSaving(true)
    try {
      await changeMyPassword(pwdCurrent, pwdNext)
      setPwdOpen(false)
      setPwdCurrent('')
      setPwdNext('')
      setPwdConfirm('')
      toast('密码修改成功，下次登录请使用新密码', 'success')
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setPwdSaving(false)
    }
  }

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

        {canSwitchAcademy ? (
          <section className="settings-card">
            <div className="settings-row-card">
              <div className="settings-row-left">
                <span className="settings-icon-tile">
                  <Ico name="graduation" size={18} />
                </span>
                <div className="settings-copy">
                  <div className="settings-title-line">
                    <h2>阿蛮学院</h2>
                  </div>
                  <p>已开通移动端学习与督导巡店权限</p>
                </div>
              </div>
              <Button size="sm" onClick={() => navigate('/course-manage')}>
                进入学院
              </Button>
            </div>
          </section>
        ) : null}

        <section className="settings-card">
          <div className="settings-row-card">
            <div className="settings-row-left">
              <span className="settings-icon-tile">
                <Ico name="lock" size={18} />
              </span>
              <div className="settings-copy">
                <div className="settings-title-line">
                  <h2>账号登录密码</h2>
                </div>
                <p>
                  修改当前账号的登录密码；通过总部手机号开通的账号初始默认密码为手机号后 4 位。
                </p>
              </div>
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPwdError('')
                setPwdOpen((v) => !v)
              }}
            >
              {pwdOpen ? '收起' : '修改密码'}
            </Button>
          </div>

          {pwdOpen ? (
            <div className="mt-4 grid gap-3 border-t border-[var(--line-soft)] pt-4 sm:grid-cols-3">
              <label className="block space-y-1 text-[12px]">
                <span className="font-medium text-[var(--ink-2)]">当前密码</span>
                <input
                  type="password"
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  placeholder="输入当前密码"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </label>
              <label className="block space-y-1 text-[12px]">
                <span className="font-medium text-[var(--ink-2)]">新密码（4～20 位）</span>
                <input
                  type="password"
                  value={pwdNext}
                  onChange={(e) => setPwdNext(e.target.value)}
                  placeholder="输入新密码"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </label>
              <label className="block space-y-1 text-[12px]">
                <span className="font-medium text-[var(--ink-2)]">确认新密码</span>
                <input
                  type="password"
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  placeholder="再次输入新密码"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-3">
                <span className="text-[12px] text-[var(--min-coral-ink)]">{pwdError}</span>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setPwdOpen(false)}>
                    取消
                  </Button>
                  <Button
                    size="sm"
                    disabled={pwdSaving}
                    onClick={() => void handleChangePassword()}
                  >
                    {pwdSaving ? '保存中…' : '确认修改'}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section className="settings-card">
          <div className="settings-row-card">
            <div className="settings-row-left">
              <span className="settings-icon-tile">
                <Ico name={themePref === 'dark' ? 'moon' : 'sun'} size={18} />
              </span>
              <div className="settings-copy">
                <div className="settings-title-line">
                  <h2>外观模式</h2>
                  <Badge variant="default">
                    {themePref === 'system' ? '跟随系统' : themePref === 'dark' ? '深色' : '浅色'}
                  </Badge>
                </div>
                <p>支持浅色、深色或跟随操作系统外观自动切换</p>
              </div>
            </div>

            <div
              className="inline-flex rounded-[10px] bg-[var(--neutral-3)] p-1"
              role="tablist"
              aria-label="外观模式选择"
            >
              {(
                [
                  { key: 'light', label: '浅色' },
                  { key: 'dark', label: '深色' },
                  { key: 'system', label: '跟随系统' }
                ] as ReadonlyArray<{ key: ThemePreference; label: string }>
              ).map((opt) => {
                const active = themePref === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setWorkspaceThemePreference(opt.key)}
                    className={`relative rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
                      active
                        ? 'text-[var(--primary-foreground)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="settings-theme-pref-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-[8px] bg-[var(--primary)]"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                )
              })}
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

        {isRootAdmin ||
        session?.department === 'quyu' ||
        session?.departments?.includes('quyu') ||
        session?.department === 'peixun' ||
        session?.departments?.includes('peixun') ? (
          <QuyuInspectionPolicyCard
            canEdit={
              isRootAdmin ||
              ((session?.department === 'quyu' ||
                session?.department === 'peixun' ||
                Boolean(session?.departments?.includes('quyu')) ||
                Boolean(session?.departments?.includes('peixun'))) &&
                (session?.role === 'dept_admin' || session?.role === 'region_admin'))
            }
          />
        ) : null}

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

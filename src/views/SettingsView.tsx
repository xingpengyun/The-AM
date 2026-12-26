import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  clearAllBusinessDataAndSync,
  forcePushAllToCloud,
  useCloudSyncStatus
} from '@/api/cloud-sync'
import Ico from '@/components/Ico'
import { QuyuInspectionPolicyCard } from '@/components/settings/QuyuInspectionPolicyCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { savePatrolConfig, usePatrolConfig } from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import {
  setWorkspaceThemePreference,
  useWorkspaceThemePreference,
  type ThemePreference
} from '@/lib/theme'
import { toast } from '@/lib/toast'
import { departmentName, departments } from '@/data/org'
import { clearTaskRecords } from '@/data/task-records'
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
  const [searchParams, setSearchParams] = useSearchParams()
  const themePref = useWorkspaceThemePreference()
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  const canSwitchAcademy =
    isMobileViewport && !isExternalSession(session) && canAccessModule('course_manage', session)
  const isAdmin = isAnyAdmin(session)
  const isRootAdmin = isSuperAdmin(session)
  const cloudStatus = useCloudSyncStatus()
  const patrolConfig = usePatrolConfig()

  const canManagePatrolRules =
    isRootAdmin ||
    session?.department === 'quyu' ||
    Boolean(session?.departments?.includes('quyu')) ||
    session?.department === 'peixun' ||
    Boolean(session?.departments?.includes('peixun'))
  const canEditPatrolPolicy =
    isRootAdmin ||
    (canManagePatrolRules &&
      (session?.role === 'dept_admin' || session?.role === 'region_admin'))

  type DesktopSettingsTab = 'account' | 'patrol' | 'system'
  const rawTab = searchParams.get('tab')
  const activeTab: DesktopSettingsTab =
    rawTab === 'patrol' && canManagePatrolRules
      ? 'patrol'
      : rawTab === 'system'
        ? 'system'
        : 'account'

  const setActiveTab = (tab: DesktopSettingsTab) => {
    setSearchParams(tab === 'account' ? {} : { tab }, { replace: true })
  }

  const updatePatrolRule = (
    patch: Partial<typeof patrolConfig.rules>
  ) => {
    const { updatedAt: _u, ...rest } = patrolConfig
    savePatrolConfig({
      ...rest,
      rules: {
        ...rest.rules,
        ...patch
      }
    })
    toast('巡检规则已保存生效', 'success')
  }

  const [confirmClear, setConfirmClear] = useState(false)
  const [clearingAll, setClearingAll] = useState(false)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [policyOpen, setPolicyOpen] = useState(false)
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

  async function handleClearAllData(): Promise<void> {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    setClearingAll(true)
    try {
      clearTaskRecords()
      const res = await clearAllBusinessDataAndSync()
      setConfirmClear(false)
      toast(
        res.syncedCloud
          ? '已清空全部业务数据并同步至云端（账号已保留）'
          : '已清空本地全部业务数据（账号已保留）',
        'success'
      )
    } finally {
      setClearingAll(false)
    }
  }

  async function handleForceSyncCloud(): Promise<void> {
    setSyncingCloud(true)
    try {
      const ok = await forcePushAllToCloud()
      toast(ok ? '已同步全部数据至云端' : '云端暂不可用，请检查接口配置', ok ? 'success' : 'warning')
    } finally {
      setSyncingCloud(false)
    }
  }

  const cloudStatusText =
    cloudStatus.mode === 'cloud'
      ? '云端已连接'
      : cloudStatus.mode === 'syncing'
        ? '正在同步'
        : cloudStatus.mode === 'offline'
          ? '同步异常'
          : '仅本地模式'

  function handleLogout(): void {
    logout()
    toast('已退出登录', 'success')
    navigate('/login', { replace: true })
  }

  const displayName = session?.displayName ?? '未登录'
  const canSeeInspectionPolicy =
    isRootAdmin ||
    session?.department === 'quyu' ||
    session?.departments?.includes('quyu') ||
    session?.department === 'peixun' ||
    session?.departments?.includes('peixun')

  /* ==================== 移动端专属原生分组列表（Grouped List） ==================== */
  if (isMobileViewport) {
    return (
      <div
        className="mx-auto w-full max-w-xl space-y-5 overflow-x-hidden px-4 pb-6"
        style={{ paddingTop: 'max(18px, calc(12px + env(safe-area-inset-top, 0px)))' }}
      >
        <header className="px-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--ink)]">设置</h1>
        </header>

        {/* 个人信息卡（无边框极简汇总） */}
        <section className="flex items-center gap-3.5 rounded-[22px] bg-[var(--surface)] p-4 shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--primary)] text-[17px] font-bold text-white">
            {displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-[16px] font-semibold text-[var(--ink)]">
                {displayName}
              </span>
              <span className="shrink-0 rounded-full bg-[var(--primary)]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--primary)]">
                {roleLabel(session?.role)}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-[var(--ink-3)]">{scopeSummary}</p>
          </div>
        </section>

        {/* 分组 1：外观与空间 */}
        <section className="space-y-1.5">
          <p className="px-2 font-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-3)] uppercase">
            外观与空间
          </p>
          <div className="divide-y divide-black/[0.06] overflow-hidden rounded-[20px] bg-[var(--surface)] shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)] dark:divide-white/[0.06] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink)]">
                  <Ico name={themePref === 'dark' ? 'moon' : 'sun'} size={16} />
                </span>
                <span className="text-[14px] font-medium text-[var(--ink)]">外观模式</span>
              </div>
              <div
                className="inline-flex shrink-0 rounded-full bg-[var(--neutral-3)] p-0.5 text-[11px] font-medium"
                role="tablist"
                aria-label="外观模式选择"
              >
                {(
                  [
                    { key: 'light', label: '浅色' },
                    { key: 'dark', label: '深色' },
                    { key: 'system', label: '系统' }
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
                      className={`rounded-full px-2.5 py-1 transition-all active:scale-95 ${
                        active
                          ? 'bg-[var(--primary)] text-white shadow-xs'
                          : 'text-[var(--ink-2)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {canSwitchAcademy ? (
              <button
                type="button"
                onClick={() => navigate('/course-manage')}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                    <Ico name="graduation" size={16} />
                  </span>
                  <span className="text-[14px] font-medium text-[var(--ink)]">阿蛮学院</span>
                </div>
                <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ink-3)]" />
              </button>
            ) : null}
          </div>
        </section>

        {/* 分组 2：账号与管理 */}
        <section className="space-y-1.5">
          <p className="px-2 font-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-3)] uppercase">
            账号与管理
          </p>
          <div className="divide-y divide-black/[0.06] overflow-hidden rounded-[20px] bg-[var(--surface)] shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)] dark:divide-white/[0.06] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
            <div>
              <button
                type="button"
                onClick={() => {
                  setPwdError('')
                  setPwdOpen((v) => !v)
                }}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink)]">
                    <Ico name="lock" size={16} />
                  </span>
                  <span className="text-[14px] font-medium text-[var(--ink)]">修改登录密码</span>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-[12px] text-[var(--ink-3)]">
                  <span>{pwdOpen ? '收起' : ''}</span>
                  <Ico name="chevron-right" size={16} />
                </span>
              </button>

              {pwdOpen ? (
                <div className="space-y-2.5 px-4 pb-4 pt-1">
                  <input
                    type="password"
                    value={pwdCurrent}
                    onChange={(e) => setPwdCurrent(e.target.value)}
                    placeholder="当前密码（默认手机号后 4 位）"
                    className="h-10 w-full rounded-xl bg-[var(--neutral-3)] px-3 text-[13.5px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
                  />
                  <input
                    type="password"
                    value={pwdNext}
                    onChange={(e) => setPwdNext(e.target.value)}
                    placeholder="新密码（4～20 位）"
                    className="h-10 w-full rounded-xl bg-[var(--neutral-3)] px-3 text-[13.5px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
                  />
                  <input
                    type="password"
                    value={pwdConfirm}
                    onChange={(e) => setPwdConfirm(e.target.value)}
                    placeholder="确认新密码"
                    className="h-10 w-full rounded-xl bg-[var(--neutral-3)] px-3 text-[13.5px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
                  />
                  {pwdError ? (
                    <p className="text-[12px] text-rose-500">{pwdError}</p>
                  ) : null}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPwdOpen(false)}
                      className="h-10 flex-1 rounded-xl bg-[var(--neutral-3)] text-[13px] font-medium text-[var(--ink-2)] active:scale-[0.98]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={pwdSaving}
                      onClick={() => void handleChangePassword()}
                      className="h-10 flex-1 rounded-xl bg-[var(--primary)] text-[13px] font-semibold text-white active:scale-[0.98] disabled:opacity-60"
                    >
                      {pwdSaving ? '保存中…' : '确认修改'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {isAdmin ? (
              <button
                type="button"
                onClick={openPermissions}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink)]">
                    <Ico name="shield" size={16} />
                  </span>
                  <span className="text-[14px] font-medium text-[var(--ink)]">人员权限管理</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[12px] tabular-nums text-[var(--ink-3)]">
                    {accountStats.pending > 0
                      ? `${accountStats.pending} 待审`
                      : `${accountStats.total} 人`}
                  </span>
                  <Ico name="chevron-right" size={16} className="text-[var(--ink-3)]" />
                </div>
              </button>
            ) : null}

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink-2)]">
                  <Ico name="sliders" size={16} />
                </span>
                <span className="text-[14px] font-medium text-[var(--ink)]">全部业务数据</span>
              </div>
              {confirmClear ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => setConfirmClear(false)}
                    className="rounded-full bg-[var(--neutral-3)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-2)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => void handleClearAllData()}
                    className="rounded-full bg-rose-500 px-2.5 py-1 text-[11.5px] font-semibold text-white"
                  >
                    {clearingAll ? '清空中...' : '确认清空'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleClearAllData()}
                  className="shrink-0 rounded-full bg-[var(--neutral-3)] px-3 py-1 text-[11.5px] font-medium text-[var(--ink-2)]"
                >
                  清空数据
                </button>
              )}
            </div>
          </div>
        </section>

        {canSeeInspectionPolicy ? (
          <section className="space-y-2">
            <span className="block px-1 font-mono text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-3)] uppercase">
              业务规则
            </span>
            <div className="overflow-hidden rounded-[22px] bg-[var(--surface)] shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
              <button
                type="button"
                onClick={() => setPolicyOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-black/[0.03] dark:active:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink)]">
                    <Ico name="store" size={16} />
                  </span>
                  <span className="truncate text-[14px] font-medium text-[var(--ink)]">
                    排班与巡检规则
                  </span>
                </div>
                <span className="flex shrink-0 items-center gap-1 text-[12px] text-[var(--ink-3)]">
                  <span>{policyOpen ? '收起' : '配置'}</span>
                  <Ico
                    name="chevron-right"
                    size={16}
                    className={policyOpen ? 'rotate-90 transition-transform' : 'transition-transform'}
                  />
                </span>
              </button>

              {policyOpen ? (
                <div className="quyu-policy-mobile border-t border-black/[0.06] px-4 pb-4 pt-3 dark:border-white/[0.06]">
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
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* 独立底部退出登录按钮（经典原生设置收尾） */}
        <button
          type="button"
          onClick={handleLogout}
          className="flex h-12 w-full items-center justify-center rounded-[20px] bg-[var(--surface)] text-[14px] font-semibold text-rose-500 shadow-[0_8px_24px_-12px_rgba(24,24,27,0.08)] transition active:scale-[0.985] dark:bg-[#1a1a1d] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
        >
          退出登录
        </button>
      </div>
    )
  }

  /* ==================== 桌面端：左侧分组导航 + 右侧纯净分组列表 ==================== */
  const desktopTabs: Array<{
    key: DesktopSettingsTab
    label: string
    icon: 'users' | 'clipboard' | 'sliders'
  }> = [
    { key: 'account', label: '账号与偏好', icon: 'users' },
    ...(canManagePatrolRules
      ? [{ key: 'patrol' as const, label: '巡店与开店规则', icon: 'clipboard' as const }]
      : []),
    { key: 'system', label: '权限与数据', icon: 'sliders' }
  ]

  return (
    <div className="w-full space-y-5 px-1 pb-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
          系统设置
        </h1>
      </header>

      <div className="grid gap-6 md:grid-cols-[210px_minmax(0,1fr)] md:items-start">
        {/* 左侧清爽分组导航 */}
        <nav className="flex gap-1 overflow-x-auto md:sticky md:top-4 md:flex-col">
          {desktopTabs.map((t) => {
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`flex shrink-0 items-center gap-2.5 rounded-[12px] px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors active:scale-[0.985] ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[0_4px_14px_-6px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none'
                    : 'text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]/60 hover:text-[var(--min-ink)]'
                }`}
              >
                <Ico name={t.icon} size={15} />
                <span>{t.label}</span>
              </button>
            )
          })}
        </nav>

        {/* 右侧单列纯净分组内容 */}
        <div className="min-w-0 space-y-4">
          {activeTab === 'account' ? (
            <>
              {/* 账号信息 */}
              <section className="rounded-[20px] bg-[var(--surface)] px-5 py-4 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[var(--primary)]/12 text-[17px] font-bold text-[var(--primary)]">
                      {displayName.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <b className="text-[15.5px] font-bold text-[var(--min-ink)]">
                          {displayName}
                        </b>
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
                      <p className="mt-0.5 text-[12px] text-[var(--min-ink-3)]">
                        可查看范围：{scopeSummary}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleLogout}>
                    <Ico name="logout" size={14} />
                    退出登录
                  </Button>
                </div>
              </section>

              {/* 外观与安全 */}
              <section className="divide-y divide-[var(--line-soft)] rounded-[20px] bg-[var(--surface)] px-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                {/* 外观模式 */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    外观模式
                  </div>
                  <div
                    className="inline-flex rounded-[10px] bg-[var(--neutral-3)]/80 p-1 dark:bg-[#121214]"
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
                          className={`relative rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                            active
                              ? 'text-[var(--primary-foreground)]'
                              : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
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

                {/* 账号登录密码 */}
                <div className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                      登录密码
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
                          className="w-full rounded-lg border border-[var(--neutral-7)] bg-transparent px-3 py-2 text-[12.5px] text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                        />
                      </label>
                      <label className="block space-y-1 text-[12px]">
                        <span className="font-medium text-[var(--ink-2)]">新密码（4～20 位）</span>
                        <input
                          type="password"
                          value={pwdNext}
                          onChange={(e) => setPwdNext(e.target.value)}
                          placeholder="输入新密码"
                          className="w-full rounded-lg border border-[var(--neutral-7)] bg-transparent px-3 py-2 text-[12.5px] text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
                        />
                      </label>
                      <label className="block space-y-1 text-[12px]">
                        <span className="font-medium text-[var(--ink-2)]">确认新密码</span>
                        <input
                          type="password"
                          value={pwdConfirm}
                          onChange={(e) => setPwdConfirm(e.target.value)}
                          placeholder="再次输入新密码"
                          className="w-full rounded-lg border border-[var(--neutral-7)] bg-transparent px-3 py-2 text-[12.5px] text-[var(--ink)] focus:border-[var(--primary)] focus:outline-none"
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
                </div>

                {canSwitchAcademy ? (
                  <div className="flex items-center justify-between gap-3 py-4">
                    <div className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                      阿蛮学院
                    </div>
                    <Button size="sm" onClick={() => navigate('/course-manage')}>
                      进入学院
                    </Button>
                  </div>
                ) : null}
              </section>
            </>
          ) : activeTab === 'patrol' ? (
            <>
              {/* 巡检达标与自检周期规则 */}
              <section className="divide-y divide-[var(--line-soft)] rounded-[20px] bg-[var(--surface)] px-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
                <div className="flex items-center justify-between gap-3 py-4">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    巡检达标分数线
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={50}
                      max={100}
                      disabled={!canEditPatrolPolicy}
                      value={patrolConfig.rules.passingScore}
                      onChange={(e) => {
                        const n = Math.max(50, Math.min(100, Number(e.target.value) || 80))
                        updatePatrolRule({ passingScore: n })
                      }}
                      className="h-8.5 w-20 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-2.5 text-center text-[13px] font-semibold tabular-nums text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none disabled:opacity-50"
                    />
                    <span className="text-[12px] text-[var(--min-ink-3)]">分</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 py-4">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    门店自检周期
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      disabled={!canEditPatrolPolicy}
                      value={patrolConfig.rules.selfCheckCycleDays}
                      onChange={(e) => {
                        const n = Math.max(1, Math.min(30, Number(e.target.value) || 7))
                        updatePatrolRule({ selfCheckCycleDays: n })
                      }}
                      className="h-8.5 w-20 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-2.5 text-center text-[13px] font-semibold tabular-nums text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none disabled:opacity-50"
                    />
                    <span className="text-[12px] text-[var(--min-ink-3)]">天 / 次</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 py-4">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    现场签到强制拍摄水印照
                  </span>
                  <button
                    type="button"
                    role="switch"
                    disabled={!canEditPatrolPolicy}
                    aria-checked={patrolConfig.rules.requireWatermarkPhoto}
                    onClick={() =>
                      updatePatrolRule({
                        requireWatermarkPhoto: !patrolConfig.rules.requireWatermarkPhoto
                      })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                      patrolConfig.rules.requireWatermarkPhoto
                        ? 'bg-[var(--primary)]'
                        : 'bg-[var(--neutral-5)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        patrolConfig.rules.requireWatermarkPhoto ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 py-4">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    允许督导发起免定位打卡审批
                  </span>
                  <button
                    type="button"
                    role="switch"
                    disabled={!canEditPatrolPolicy}
                    aria-checked={patrolConfig.rules.allowBypassApply}
                    onClick={() =>
                      updatePatrolRule({
                        allowBypassApply: !patrolConfig.rules.allowBypassApply
                      })
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                      patrolConfig.rules.allowBypassApply
                        ? 'bg-[var(--primary)]'
                        : 'bg-[var(--neutral-5)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        patrolConfig.rules.allowBypassApply ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </section>

              {/* 督导开店带教天数与月度巡店策略 */}
              <QuyuInspectionPolicyCard canEdit={canEditPatrolPolicy} />
            </>
          ) : (
            /* 权限与数据 */
            <section className="divide-y divide-[var(--line-soft)] rounded-[20px] bg-[var(--surface)] px-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    人员权限管理
                  </span>
                  {accountStats.pending > 0 ? (
                    <Badge variant="lemon">{accountStats.pending} 位待审核</Badge>
                  ) : (
                    <Badge variant="mint">共 {accountStats.total} 个账号</Badge>
                  )}
                </div>
                <Button
                  size="sm"
                  variant={isAdmin ? 'default' : 'outline'}
                  onClick={openPermissions}
                >
                  {isAdmin ? '进入管理' : '仅管理员'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                    云端数据同步
                  </span>
                  <Badge variant={cloudStatus.mode === 'cloud' ? 'mint' : 'default'}>
                    {cloudStatusText}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={syncingCloud || clearingAll}
                  onClick={() => void handleForceSyncCloud()}
                >
                  {syncingCloud ? '同步中...' : '立即同步'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span className="text-[13.5px] font-semibold text-rose-500">
                  清空全部业务数据
                </span>
                <div className="flex items-center gap-2">
                  {confirmClear ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={clearingAll}
                        onClick={() => setConfirmClear(false)}
                      >
                        取消
                      </Button>
                      <Button
                        size="sm"
                        disabled={clearingAll}
                        onClick={() => void handleClearAllData()}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {clearingAll ? '清空中...' : '确认清空'}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={clearingAll}
                      onClick={() => void handleClearAllData()}
                    >
                      清空数据
                    </Button>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

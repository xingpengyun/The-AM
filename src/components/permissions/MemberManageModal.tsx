import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { HandoverSelect } from '@/components/HandoverPickers'
import { ProvinceScopePicker } from '@/components/permissions/ProvinceScopePicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { departments } from '@/data/org'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_PILL
} from '@/lib/motion'
import { toast } from '@/lib/toast'
import {
  adminResetAccountPassword,
  roleLabel,
  setAccountPermission,
  setAccountRole,
  updateAccountBasicInfo,
  updateAccountDepartments,
  updateAccountModules,
  updateAccountQuyuProfile,
  type AccountPermission,
  type AccountRole,
  type AccountSummary
} from '@/utils/auth'
import type { AppModuleKey, DepartmentKey } from '@/types/domain'

type ModalTab = 'profile' | 'access'

interface MemberManageModalProps {
  account: AccountSummary | null
  sessionRole?: AccountRole
  isRootAdmin: boolean
  isQuyu: boolean
  quyuManagers: AccountSummary[]
  taskSummaryLabel: string
  onClose: () => void
  onOpenTaskModal: (account: AccountSummary) => void
  onRequestDelete: (account: AccountSummary) => void
  onChanged: (updated?: AccountSummary) => void
}

const MODULE_OPTIONS: ReadonlyArray<{ key: AppModuleKey; label: string }> = [
  { key: 'inspection', label: '督导巡店' },
  { key: 'training', label: '加盟商管理' },
  { key: 'course_manage', label: '培训管理' }
]

export function MemberManageModal({
  account,
  sessionRole,
  isRootAdmin,
  isQuyu,
  quyuManagers,
  taskSummaryLabel,
  onClose,
  onOpenTaskModal,
  onRequestDelete,
  onChanged
}: MemberManageModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('profile')
  const [displayName, setDisplayName] = useState('')
  const [phone, setPhone] = useState('')
  const [roleDraft, setRoleDraft] = useState<'dept_admin' | 'region_admin' | 'staff'>('staff')
  const [quyuManagerDraft, setQuyuManagerDraft] = useState('')
  const [managedProvincesDraft, setManagedProvincesDraft] = useState<string[]>([])
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorText, setErrorText] = useState('')

  useEffect(() => {
    if (!account) return
    setActiveTab('profile')
    setDisplayName(account.displayName ?? '')
    setPhone(account.phone ?? (account.role === 'admin' ? '' : account.username))
    setRoleDraft(
      account.role === 'dept_admin'
        ? 'dept_admin'
        : account.role === 'region_admin'
          ? 'region_admin'
          : 'staff'
    )
    setQuyuManagerDraft(account.managerUsername ?? quyuManagers[0]?.username ?? '')
    setManagedProvincesDraft(account.managedProvinces ? [...account.managedProvinces] : [])
    setNewPassword('')
    setErrorText('')
  }, [account?.username])

  useEffect(() => {
    if (!account) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [account, onClose])

  const isAdmin = account?.role === 'admin'
  const currentDepts: DepartmentKey[] = account
    ? account.departments?.length
      ? account.departments
      : account.department
        ? [account.department]
        : []
    : []

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (!account || saving) return
    setErrorText('')
    setSaving(true)

    try {
      let latest = updateAccountBasicInfo(account.username, {
        displayName,
        phone
      })

      if (!isAdmin) {
        if (isQuyu) {
          const prevRole =
            account.role === 'dept_admin'
              ? 'dept_admin'
              : account.role === 'region_admin'
                ? 'region_admin'
                : 'staff'
          const prevManager = account.managerUsername ?? ''
          const nextManager = roleDraft === 'staff' ? quyuManagerDraft : ''
          const prevProvinces = [...(account.managedProvinces ?? [])].sort().join(',')
          const nextProvinces =
            roleDraft === 'staff' || roleDraft === 'region_admin'
              ? [...managedProvincesDraft].sort().join(',')
              : ''
          if (
            roleDraft !== prevRole ||
            nextManager !== prevManager ||
            nextProvinces !== prevProvinces
          ) {
            latest = updateAccountQuyuProfile(latest.username, {
              role: roleDraft,
              managerUsername: roleDraft === 'staff' ? quyuManagerDraft : undefined,
              managedProvinces:
                roleDraft === 'staff' || roleDraft === 'region_admin'
                  ? managedProvincesDraft
                  : undefined
            })
          }
        } else if (isRootAdmin && (roleDraft === 'dept_admin' || roleDraft === 'staff')) {
          if (roleDraft !== account.role) {
            latest = setAccountRole(latest.username, roleDraft)
          }
        }
      }

      if (newPassword.trim()) {
        latest = await adminResetAccountPassword(latest.username, newPassword)
      }

      toast(
        newPassword.trim()
          ? `已保存 ${latest.displayName} 的信息并重置登录密码`
          : `已保存 ${latest.displayName} 的人员信息`,
        'success'
      )
      onChanged(latest)
      onClose()
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  function handleToggleDept(deptKey: DepartmentKey): void {
    if (!account || isAdmin || !isRootAdmin) return
    const exists = currentDepts.includes(deptKey)
    if (exists && currentDepts.length <= 1) {
      toast('至少保留一个所属部门', 'warning')
      return
    }
    const nextDepts = exists
      ? currentDepts.filter((d) => d !== deptKey)
      : [...currentDepts, deptKey]
    try {
      const latest = updateAccountDepartments(account.username, nextDepts)
      toast(`已更新 ${latest.displayName} 的部门范围`, 'success')
      onChanged(latest)
    } catch (err) {
      toast(err instanceof Error ? err.message : '部门更新失败', 'warning')
    }
  }

  function handleToggleModule(mod: AppModuleKey): void {
    if (!account || isAdmin) return
    const has = account.modules.includes(mod)
    const next = has ? account.modules.filter((m) => m !== mod) : [...account.modules, mod]
    try {
      const latest = updateAccountModules(account.username, next)
      const label = MODULE_OPTIONS.find((item) => item.key === mod)?.label ?? mod
      toast(has ? `已关闭「${label}」` : `已开通「${label}」`, 'success')
      onChanged(latest)
    } catch (err) {
      toast(err instanceof Error ? err.message : '模块权限更新失败', 'warning')
    }
  }

  function handleTogglePermission(): void {
    if (!account || isAdmin) return
    const next: AccountPermission = account.permission === 'active' ? 'disabled' : 'active'
    try {
      const latest = setAccountPermission(account.username, next)
      toast(
        next === 'active'
          ? `已开通 ${latest.displayName} 的登录权限`
          : `已停用 ${latest.displayName} 的权限`,
        'success'
      )
      onChanged(latest)
    } catch (err) {
      toast(err instanceof Error ? err.message : '状态切换失败', 'warning')
    }
  }

  const tabs: ReadonlyArray<{ key: ModalTab; label: string }> = isAdmin
    ? [{ key: 'profile', label: '基础信息' }]
    : [
        { key: 'profile', label: '基础信息与身份' },
        { key: 'access', label: '权限与账号状态' }
      ]

  return createPortal(
    <AnimatePresence>
      {account ? (
        <motion.div
          className="scope-mask"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose()
          }}
        >
          <motion.div
            className="scope-modal max-w-[520px]"
            role="dialog"
            aria-modal="true"
            aria-label="编辑人员信息与权限"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
          >
            <div className="scope-modal-head">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <strong className="truncate">{account.displayName}</strong>
                  <Badge
                    variant={
                      account.role === 'admin'
                        ? 'lavender'
                        : account.role === 'dept_admin'
                          ? 'sky'
                          : account.role === 'region_admin'
                            ? 'mint'
                            : 'default'
                    }
                  >
                    {roleLabel(account.role)}
                  </Badge>
                </div>
                <span>登录账号：{account.username}</span>
              </div>
              <button
                type="button"
                className="scope-close"
                onClick={onClose}
                aria-label="关闭"
              >
                ×
              </button>
            </div>

            {tabs.length > 1 ? (
              <div className="mt-3 flex rounded-[10px] bg-[var(--neutral-3)] p-1">
                {tabs.map((tab) => {
                  const selected = activeTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`relative flex-1 rounded-[8px] px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        selected
                          ? 'text-[var(--primary-foreground)]'
                          : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {selected ? (
                        <motion.span
                          layoutId="perm-member-modal-tab"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-[8px] bg-[var(--primary)]"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  )
                })}
              </div>
            ) : null}

            {activeTab === 'profile' ? (
              <form onSubmit={handleSaveProfile}>
                <div className="space-y-3 py-3.5">
                  <label className="perm-field">
                    <span>姓名</span>
                    <Input
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value)
                        if (errorText) setErrorText('')
                      }}
                      placeholder="请输入成员姓名"
                      maxLength={20}
                    />
                  </label>

                  <label className="perm-field">
                    <span>{isAdmin ? '联系手机号（选填）' : '手机号（登录账号）'}</span>
                    <Input
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\s+/g, ''))
                        if (errorText) setErrorText('')
                      }}
                      placeholder="请输入 11 位手机号"
                      inputMode="tel"
                      maxLength={11}
                    />
                  </label>

                  {!isAdmin && isQuyu ? (
                    <>
                      <div className="perm-field">
                        <span>运营部角色职级</span>
                        <HandoverSelect
                          value={roleDraft}
                          options={[
                            ...(isRootAdmin ? [{ value: 'dept_admin', label: '部门管理' }] : []),
                            ...(isRootAdmin || sessionRole === 'dept_admin'
                              ? [{ value: 'region_admin', label: '区域管理' }]
                              : []),
                            { value: 'staff', label: '区域督导' }
                          ]}
                          onChange={(val) =>
                            setRoleDraft(val as 'dept_admin' | 'region_admin' | 'staff')
                          }
                        />
                      </div>

                      {roleDraft === 'staff' ? (
                        <div className="perm-field">
                          <span>直属区域管理</span>
                          <HandoverSelect
                            value={quyuManagerDraft}
                            options={quyuManagers.map((m) => ({
                              value: m.username,
                              label: m.displayName
                            }))}
                            placeholder="请选择直属区域管理"
                            onChange={(val) => setQuyuManagerDraft(val)}
                          />
                        </div>
                      ) : null}

                      {roleDraft === 'staff' || roleDraft === 'region_admin' ? (
                        <ProvinceScopePicker
                          value={managedProvincesDraft}
                          onChange={setManagedProvincesDraft}
                          label={
                            roleDraft === 'region_admin'
                              ? '分管区域 / 省份（建店将按地区自动分配给该经理）'
                              : '负责区域 / 省份（支持按华南、华东大区或具体省份选择）'
                          }
                        />
                      ) : null}
                    </>
                  ) : null}

                  {!isAdmin && !isQuyu && isRootAdmin ? (
                    <div className="perm-field">
                      <span>管理身份</span>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { value: 'staff', label: '部门成员' },
                            { value: 'dept_admin', label: '部门管理' }
                          ] as const
                        ).map((opt) => {
                          const active = roleDraft === opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setRoleDraft(opt.value)}
                              className={`h-9 rounded-[9px] border text-[12.5px] font-medium transition-colors ${
                                active
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                                  : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}

                  <label className="perm-field">
                    <span>重置登录密码（留空则不修改）</span>
                    <Input
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value)
                        if (errorText) setErrorText('')
                      }}
                      placeholder="输入至少 6 位新密码（默认创建密码为 123456）"
                      autoComplete="new-password"
                    />
                  </label>

                  <p className="text-[11.5px] leading-relaxed text-[var(--ink-3)]">
                    {isAdmin
                      ? '原始管理员登录账号 admin 保持不变，仅更新显示姓名与联系手机号。'
                      : '修改手机号后会同步更新该成员的登录账号，密码与已分配权限保持不变。'}
                  </p>

                  {errorText ? (
                    <p className="text-[12px] font-medium text-[var(--destructive-ink)]">
                      {errorText}
                    </p>
                  ) : null}
                </div>

                <div className="scope-foot">
                  <Button type="button" variant="outline" size="sm" onClick={onClose}>
                    取消
                  </Button>
                  <Button type="submit" size="sm" loading={saving}>
                    保存修改
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-4 py-3.5">
                {/* 1. 所属 / 分管部门 */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-[var(--ink)]">
                      所属 / 分管部门
                    </span>
                    <span className="text-[11px] text-[var(--ink-3)]">
                      {isRootAdmin ? '点击切换（至少保留 1 个）' : '仅原始管理员可调整'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {departments.map((d) => {
                      const selected = currentDepts.includes(d.key)
                      return (
                        <button
                          key={d.key}
                          type="button"
                          disabled={!isRootAdmin}
                          onClick={() => handleToggleDept(d.key)}
                          className={`rounded-[8px] border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                            selected
                              ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                          } disabled:cursor-not-allowed disabled:opacity-60`}
                        >
                          {d.short}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 2. 专项模块 */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[12.5px] font-semibold text-[var(--ink)]">
                      专项模块权限
                    </span>
                    <span className="text-[11px] text-[var(--ink-3)]">点击即时生效</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {MODULE_OPTIONS.map((mod) => {
                      const enabled = account.modules.includes(mod.key)
                      return (
                        <button
                          key={mod.key}
                          type="button"
                          onClick={() => handleToggleModule(mod.key)}
                          className={`rounded-[8px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                            enabled
                              ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {enabled ? `✓ ${mod.label}` : `+ ${mod.label}`}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 3. 任务节点权限 */}
                {account.role === 'staff' ? (
                  <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--neutral-3)] px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--ink)]">
                        任务操作权限
                      </div>
                      <div className="truncate text-[11.5px] text-[var(--ink-3)]">
                        {taskSummaryLabel}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onClose()
                        onOpenTaskModal(account)
                      }}
                    >
                      配置任务节点
                    </Button>
                  </div>
                ) : null}

                {/* 4. 账号状态与危险操作 */}
                <div className="space-y-2.5 border-t border-[var(--line)] pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[12.5px] font-semibold text-[var(--ink)]">
                        账号登录状态
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-3)]">
                        当前状态：
                        {account.permission === 'active'
                          ? '已开通，可正常登录'
                          : account.permission === 'pending'
                            ? '待审核，开通后可登录'
                            : '已停用，禁止登录'}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={account.permission === 'active' ? 'outline' : 'default'}
                      onClick={handleTogglePermission}
                    >
                      {account.permission === 'active' ? '停用账号' : '开通账号'}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[12.5px] font-semibold text-[var(--destructive-ink)]">
                        删除人员
                      </div>
                      <div className="text-[11.5px] text-[var(--ink-3)]">
                        移除该成员账号及其授权配置，操作不可恢复
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-[var(--destructive-ink)]"
                      onClick={() => {
                        onClose()
                        onRequestDelete(account)
                      }}
                    >
                      删除人员
                    </Button>
                  </div>
                </div>

                <div className="scope-foot">
                  <Button type="button" size="sm" onClick={onClose}>
                    完成
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

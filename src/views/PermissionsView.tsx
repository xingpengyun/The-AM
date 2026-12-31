import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { MemberManageModal } from '@/components/permissions/MemberManageModal'
import {
  formatProvinceScopeSummary,
  ProvinceScopePicker
} from '@/components/permissions/ProvinceScopePicker'
import { HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { departmentByKey, departmentName, departmentShort, departments, stages } from '@/data/org'
import { childTasksOf, standardTasks, tasksOf, tasksOfDepartment } from '@/data/tasks'
import {
  DEMO_MEMBER_PASSWORD,
  allowedDepartmentsOf,
  canManageAccount,
  createMemberAccount,
  deleteAccount,
  ensureSeeded,
  getSession,
  isAdminOnlyTask,
  isSuperAdmin,
  listAccounts,
  listQuyuAccounts,
  roleLabel,
  setAccountPermission,
  updateAccountDepartments,
  updateAccountModules,
  updateAccountQuyuProfile,
  updateAccountTasks,
  type AccountPermission,
  type AccountSummary,
  type Gender
} from '@/utils/auth'
import type { AppModuleKey, DepartmentKey, StandardTask } from '@/types/domain'
import './PermissionsView.css'

const ACCOUNT_STORAGE_KEY = 'bonbon.accounts.v1'
const taskByIdMap = new Map(standardTasks.map((t) => [t.id, t]))

type PermFilter = 'all' | 'admins' | 'active' | 'pending' | 'disabled'

function statusVariant(permission: AccountPermission): 'mint' | 'lemon' | 'sakura' {
  if (permission === 'active') return 'mint'
  if (permission === 'pending') return 'lemon'
  return 'sakura'
}

function statusText(permission: AccountPermission): string {
  if (permission === 'active') return '已开通'
  if (permission === 'pending') return '待开通'
  return '已停用'
}

function departmentText(row: AccountSummary): string {
  const key = row.department ?? row.departments?.[0]
  return key ? departmentName(key) : '全局跨部门'
}

function scopeTitle(row: AccountSummary): string {
  if (row.role === 'admin') return '全部部门'
  const keys = row.departments?.length
    ? row.departments
    : row.department
      ? [row.department]
      : []
  return keys.length ? keys.map((key) => departmentName(key)).join('、') : '—'
}

function scopeText(row: AccountSummary): string {
  if (row.role === 'admin') return '全部部门'
  const keys = row.departments?.length
    ? row.departments
    : row.department
      ? [row.department]
      : []
  if (!keys.length) return '—'
  const names = keys.map((key) => departmentShort(key))
  return names.length <= 3 ? names.join('、') : `${names.slice(0, 3).join('、')} 等 ${names.length} 个`
}

function totalDeptTasksCount(row: AccountSummary): number {
  const depts = row.departments?.length
    ? row.departments
    : row.department
      ? [row.department]
      : []
  return depts.reduce((sum, d) => sum + tasksOfDepartment(d).length, 0)
}

function taskSummaryInfo(row: AccountSummary): {
  label: string
  title: string
  empty: boolean
} {
  if (row.role === 'admin') {
    return { label: '全部任务节点', title: '原始管理员拥有全部部门所有标准任务权限', empty: false }
  }
  if (row.role === 'dept_admin' || row.role === 'region_admin') {
    const total = totalDeptTasksCount(row)
    return {
      label: `本部门全部（${total} 项）`,
      title: `${row.role === 'dept_admin' ? '部门管理' : '区域管理'}默认拥有所属部门全部任务节点权限`,
      empty: false
    }
  }
  const total = totalDeptTasksCount(row)
  const ids = row.taskIds ?? []
  const names = ids
    .map((id) => taskByIdMap.get(id)?.name)
    .filter((name): name is string => Boolean(name))

  if (names.length === 0) {
    return {
      label: `未分配 (0/${total})`,
      title: '尚未分配任务权限',
      empty: true
    }
  }
  const preview = names.length <= 2 ? names.join('、') : `${names.slice(0, 2).join('、')} 等`
  return {
    label: `${preview} (${names.length}/${total})`,
    title: `已授权任务：${names.join('、')}`,
    empty: false
  }
}

export default function PermissionsView() {
  const navigate = useNavigate()
  const session = getSession()
  const isRootAdmin = isSuperAdmin(session)
  const operatorScope = allowedDepartmentsOf(session)

  const availableDepartments = useMemo(() => {
    if (!operatorScope) return departments
    const allowed = new Set(operatorScope)
    return departments.filter((d) => allowed.has(d.key))
  }, [operatorScope])

  const [accounts, setAccounts] = useState<AccountSummary[]>([])
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState<PermFilter>('all')
  const [deptFilter, setDeptFilter] = useState<DepartmentKey | 'all'>('all')

  /* 部门范围弹窗状态 */
  const [scopeUser, setScopeUser] = useState<AccountSummary | null>(null)
  const [scopeDraft, setScopeDraft] = useState<DepartmentKey[]>([])

  /* 任务流程（L 节点）权限弹窗状态 */
  const [taskUser, setTaskUser] = useState<AccountSummary | null>(null)
  const [taskDraft, setTaskDraft] = useState<string[]>([])
  const [taskModalDept, setTaskModalDept] = useState<DepartmentKey | null>(null)
  const [taskSearch, setTaskSearch] = useState('')

  /* 新增成员弹窗状态 */
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newPassword, setNewPassword] = useState(DEMO_MEMBER_PASSWORD)
  const [newDept, setNewDept] = useState<DepartmentKey>(
    () => availableDepartments[0]?.key ?? departments[0].key
  )
  const [newGender, setNewGender] = useState<Gender>('male')
  const [newRole, setNewRole] = useState<'staff' | 'region_admin' | 'dept_admin'>('staff')
  const [newManagerUsername, setNewManagerUsername] = useState<string>('')
  const [newManagedProvinces, setNewManagedProvinces] = useState<string[]>([])
  const [quyuEditUser, setQuyuEditUser] = useState<AccountSummary | null>(null)
  const [quyuRoleDraft, setQuyuRoleDraft] = useState<'dept_admin' | 'region_admin' | 'staff'>('staff')
  const [quyuManagerDraft, setQuyuManagerDraft] = useState<string>('')
  const [openTasksAfterCreate, setOpenTasksAfterCreate] = useState(true)
  const [creating, setCreating] = useState(false)
  const [pendingDeleteAccount, setPendingDeleteAccount] = useState<AccountSummary | null>(null)
  const [editingInfoUser, setEditingInfoUser] = useState<AccountSummary | null>(null)

  const quyuManagers = useMemo(
    () =>
      listQuyuAccounts().filter(
        (a) => a.role === 'region_admin' || a.quyuRole === 'regional_manager'
      ),
    [accounts]
  )

  const quyuManagerNameMap = useMemo(
    () => new Map(quyuManagers.map((m) => [m.username, m.displayName])),
    [quyuManagers]
  )

  function isQuyuAccount(row: AccountSummary): boolean {
    const depts = row.departments ?? (row.department ? [row.department] : [])
    return depts.includes('quyu') || row.department === 'quyu'
  }

  function quyuSupervisorGroupLabel(row: AccountSummary): string | null {
    if (row.role !== 'staff' || !row.managerUsername) return null
    const mName = quyuManagerNameMap.get(row.managerUsername)
    return mName ? `归属：${mName}` : null
  }

  function openQuyuProfileModal(row: AccountSummary): void {
    const effectiveRole: 'dept_admin' | 'region_admin' | 'staff' =
      row.role === 'dept_admin'
        ? 'dept_admin'
        : row.role === 'region_admin'
          ? 'region_admin'
          : 'staff'
    setQuyuEditUser(row)
    setQuyuRoleDraft(effectiveRole)
    setQuyuManagerDraft(row.managerUsername ?? quyuManagers[0]?.username ?? '')
  }

  function saveQuyuProfile(): void {
    if (!quyuEditUser) return
    try {
      updateAccountQuyuProfile(quyuEditUser.username, {
        role: quyuRoleDraft,
        managerUsername: quyuRoleDraft === 'staff' ? quyuManagerDraft : undefined
      })
      toast(`已更新 ${quyuEditUser.displayName} 的角色身份与归属`, 'success')
      setQuyuEditUser(null)
      refresh()
    } catch (err) {
      toast(err instanceof Error ? err.message : '角色配置更新失败', 'warning')
    }
  }

  const stats = useMemo(() => {
    const total = accounts.length
    const admins = accounts.filter(
      (a) => a.role === 'admin' || a.role === 'dept_admin' || a.role === 'region_admin'
    ).length
    const active = accounts.filter((a) => a.role === 'staff' && a.permission === 'active').length
    const pending = accounts.filter((a) => a.permission === 'pending').length
    const disabled = accounts.filter((a) => a.permission === 'disabled').length
    return { total, admins, active, pending, disabled }
  }, [accounts])

  /* 按已开通权限（permission === 'active'，不含原始超管）统计各部门人数 */
  const deptMemberCounts = useMemo(() => {
    const counts = new Map<DepartmentKey, number>()
    for (const d of availableDepartments) counts.set(d.key, 0)
    for (const acc of accounts) {
      if (acc.role === 'admin' || acc.permission !== 'active') continue
      const keys = acc.departments?.length
        ? acc.departments
        : acc.department
          ? [acc.department]
          : []
      const unique = new Set(keys)
      for (const key of unique) {
        if (counts.has(key)) {
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    }
    return availableDepartments.map((d) => ({
      key: d.key,
      short: d.short,
      name: d.name,
      count: counts.get(d.key) ?? 0
    }))
  }, [accounts, availableDepartments])

  const filteredAccounts = useMemo(() => {
    const query = keyword.trim().toLowerCase()
    return accounts.filter((row) => {
      if (deptFilter !== 'all') {
        if (row.role === 'admin') return false
        const rowDepts = row.departments?.length
          ? row.departments
          : row.department
            ? [row.department]
            : []
        if (!rowDepts.includes(deptFilter)) return false
      }
      if (
        statusFilter === 'admins' &&
        row.role !== 'admin' &&
        row.role !== 'dept_admin' &&
        row.role !== 'region_admin'
      ) {
        return false
      }
      if (statusFilter === 'active' && (row.role !== 'staff' || row.permission !== 'active')) {
        return false
      }
      if (statusFilter === 'pending' && row.permission !== 'pending') return false
      if (statusFilter === 'disabled' && row.permission !== 'disabled') return false
      if (!query) return true
      const deptKey = row.department ?? row.departments?.[0]
      const department = deptKey
        ? `${departmentName(deptKey)} ${departmentShort(deptKey)}`
        : '全部部门'
      const phone = row.phone ?? row.username
      const codes = (row.taskIds ?? [])
        .map((id) => taskByIdMap.get(id)?.code ?? '')
        .join(' ')
      return [row.displayName, row.username, phone, department, roleLabel(row.role), codes].some(
        (value) => value.toLowerCase().includes(query)
      )
    })
  }, [accounts, keyword, statusFilter, deptFilter])

  function refresh(): void {
    setAccounts(listAccounts())
  }

  useEffect(() => {
    void ensureSeeded().then(refresh)
    function onStorage(event: StorageEvent): void {
      if (!event.key || event.key === ACCOUNT_STORAGE_KEY) refresh()
    }
    function onKeydown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        closeScope()
        closeTaskModal()
        setCreateOpen(false)
      }
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('keydown', onKeydown)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('keydown', onKeydown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function togglePermission(row: AccountSummary): void {
    const next: AccountPermission = row.permission === 'active' ? 'disabled' : 'active'
    try {
      setAccountPermission(row.username, next)
      toast(
        next === 'active' ? `已开通 ${row.displayName} 的登录权限` : `已停用 ${row.displayName} 的权限`,
        'success'
      )
      refresh()
    } catch (err) {
      toast(err instanceof Error ? err.message : '操作失败，请稍后重试', 'warning')
    }
  }

  function handleDeleteAccount(row: AccountSummary): void {
    setPendingDeleteAccount(row)
  }

  function confirmDeleteAccount(): void {
    if (!pendingDeleteAccount) return
    const row = pendingDeleteAccount
    setPendingDeleteAccount(null)
    try {
      deleteAccount(row.username)
      toast(`已删除人员 ${row.displayName}`, 'success')
      refresh()
    } catch (err) {
      toast(err instanceof Error ? err.message : '删除失败，请稍后重试', 'warning')
    }
  }

  /* ---------------- 部门范围弹窗逻辑 ---------------- */

  function openScope(row: AccountSummary): void {
    const currentDepts = row.departments?.length
      ? [...row.departments]
      : row.department
        ? [row.department]
        : [availableDepartments[0]?.key ?? departments[0].key]
    setScopeUser(row)
    setScopeDraft(currentDepts)
  }

  function closeScope(): void {
    setScopeUser(null)
    setScopeDraft([])
  }

  function toggleScope(key: DepartmentKey): void {
    setScopeDraft((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    )
  }

  function saveScope(): void {
    if (!scopeUser || scopeDraft.length === 0) return
    const ordered = departments
      .filter((item) => scopeDraft.includes(item.key))
      .map((item) => item.key)
    try {
      updateAccountDepartments(scopeUser.username, ordered)
      toast(
        scopeUser.role === 'dept_admin'
          ? `已更新 ${scopeUser.displayName} 的分管部门范围`
          : `已更新 ${scopeUser.displayName} 的所属部门范围`,
        'success'
      )
      refresh()
      closeScope()
    } catch (err) {
      toast(err instanceof Error ? err.message : '保存失败，请稍后重试', 'warning')
    }
  }

  /* ---------------- 任务流程（L 节点）权限弹窗逻辑 ---------------- */

  const taskUserEditableDepts = useMemo((): DepartmentKey[] => {
    if (!taskUser) return []
    const userDepts = taskUser.departments?.length
      ? taskUser.departments
      : taskUser.department
        ? [taskUser.department]
        : []
    if (!operatorScope) return userDepts
    const opSet = new Set(operatorScope)
    return userDepts.filter((d) => opSet.has(d))
  }, [taskUser, operatorScope])

  function openTaskModal(row: AccountSummary): void {
    if (row.role === 'admin' || row.role === 'dept_admin' || row.role === 'region_admin') {
      toast('管理角色默认拥有所属部门全部任务节点权限，无需单独配置', 'info')
      return
    }
    const userDepts = row.departments?.length
      ? row.departments
      : row.department
        ? [row.department]
        : []
    const editable = operatorScope
      ? userDepts.filter((d) => operatorScope.includes(d))
      : userDepts
    setTaskUser(row)
    setTaskDraft([...(row.taskIds ?? [])])
    setTaskModalDept(editable[0] ?? null)
    setTaskSearch('')
  }

  function closeTaskModal(): void {
    setTaskUser(null)
    setTaskDraft([])
    setTaskModalDept(null)
    setTaskSearch('')
  }

  const currentModalDeptTasks = useMemo(() => {
    return taskModalDept ? tasksOfDepartment(taskModalDept) : []
  }, [taskModalDept])

  const modalStageGroups = useMemo(() => {
    if (!taskModalDept) return []
    const q = taskSearch.trim().toLowerCase()
    const matchTask = (t: StandardTask): boolean => {
      if (!q) return true
      return (
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.action ?? '').toLowerCase().includes(q)
      )
    }

    return stages
      .map((stage) => {
        const stageTasks = tasksOf(taskModalDept, stage.key)
        if (stageTasks.length === 0) return null
        const topTasks = stageTasks.filter((t) => !t.parent)
        const groups = topTasks
          .map((parent) => {
            const children = childTasksOf(parent)
            const matchedChildren = children.filter(matchTask)
            if (!matchTask(parent) && matchedChildren.length === 0) return null
            return {
              parent,
              children: q ? matchedChildren : children
            }
          })
          .filter((g): g is { parent: StandardTask; children: StandardTask[] } => g !== null)

        if (groups.length === 0) return null
        const flatIds = groups.flatMap((g) => [g.parent.id, ...g.children.map((c) => c.id)])
        return { stage, groups, flatIds }
      })
      .filter((s): s is NonNullable<typeof s> => s !== null)
  }, [taskModalDept, taskSearch])

  function toggleTaskId(taskId: string): void {
    if (isAdminOnlyTask(taskId)) return
    setTaskDraft((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    )
  }

  function toggleTaskGroupWithChildren(parent: StandardTask, children: StandardTask[]): void {
    const groupIds = [parent.id, ...children.map((c) => c.id)].filter((id) => !isAdminOnlyTask(id))
    if (groupIds.length === 0) return
    setTaskDraft((prev) => {
      const allChecked = groupIds.every((id) => prev.includes(id))
      if (allChecked) {
        return prev.filter((id) => !groupIds.includes(id))
      }
      return [...new Set([...prev, ...groupIds])]
    })
  }

  function toggleStageAll(stageTaskIds: string[]): void {
    const assignableIds = stageTaskIds.filter((id) => !isAdminOnlyTask(id))
    if (assignableIds.length === 0) return
    setTaskDraft((prev) => {
      const allChecked = assignableIds.every((id) => prev.includes(id))
      if (allChecked) {
        return prev.filter((id) => !assignableIds.includes(id))
      }
      return [...new Set([...prev, ...assignableIds])]
    })
  }

  function selectAllCurrentDeptTasks(): void {
    const deptIds = currentModalDeptTasks
      .map((t) => t.id)
      .filter((id) => !isAdminOnlyTask(id))
    setTaskDraft((prev) => [...new Set([...prev, ...deptIds])])
  }

  function invertCurrentDeptTasks(): void {
    const deptIds = currentModalDeptTasks
      .map((t) => t.id)
      .filter((id) => !isAdminOnlyTask(id))
    setTaskDraft((prev) => {
      const prevSet = new Set(prev)
      const keptOther = prev.filter((id) => !deptIds.includes(id))
      const inverted = deptIds.filter((id) => !prevSet.has(id))
      return [...keptOther, ...inverted]
    })
  }

  function toggleModuleAccess(row: AccountSummary, mod: AppModuleKey): void {
    const has = row.modules.includes(mod)
    const next = has ? row.modules.filter((m) => m !== mod) : [...row.modules, mod]
    try {
      updateAccountModules(row.username, next)
      toast(
        `${has ? '已关闭' : '已开通'} ${row.displayName} 的「${
          mod === 'training' ? '加盟商管理' : mod === 'patrol' ? '巡检设置' : '阿蛮学院后台'
        }」权限`,
        'success'
      )
      refresh()
    } catch (err) {
      toast(err instanceof Error ? err.message : '模块权限更新失败', 'warning')
    }
  }

  function clearCurrentDeptTasks(): void {
    const deptIds = new Set(currentModalDeptTasks.map((t) => t.id))
    setTaskDraft((prev) => prev.filter((id) => !deptIds.has(id)))
  }

  function saveTaskPermissions(): void {
    if (!taskUser) return
    try {
      const updated = updateAccountTasks(taskUser.username, taskDraft)
      const count = updated.taskIds?.length ?? 0
      toast(
        count > 0
          ? `已保存 ${taskUser.displayName} 的任务权限（共授权 ${count} 项节点，其余置灰）`
          : `已清空 ${taskUser.displayName} 的任务权限（进入部门显示灰色锁定界面）`,
        'success'
      )
      refresh()
      closeTaskModal()
    } catch (err) {
      toast(err instanceof Error ? err.message : '任务权限保存失败', 'warning')
    }
  }

  /* ---------------- 新增成员弹窗逻辑 ---------------- */

  function openCreateModal(): void {
    setNewName('')
    setNewPhone('')
    setNewPassword(DEMO_MEMBER_PASSWORD)
    const initialDept = availableDepartments[0]?.key ?? departments[0].key
    setNewDept(initialDept)
    setNewGender('male')
    setNewRole('staff')
    setNewManagerUsername(
      session?.role === 'region_admin' ? session.username : (quyuManagers[0]?.username ?? '')
    )
    setNewManagedProvinces([])
    setOpenTasksAfterCreate(true)
    setCreateOpen(true)
  }

  async function handleCreateMember(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (creating) return
    setCreating(true)
    try {
      const allowedRole: 'staff' | 'region_admin' | 'dept_admin' = isRootAdmin
        ? newRole
        : session?.role === 'dept_admin' && newDept === 'quyu' && newRole === 'region_admin'
          ? 'region_admin'
          : 'staff'
      const created = await createMemberAccount({
        name: newName,
        phone: newPhone,
        password: newPassword,
        department: newDept,
        gender: newGender,
        role: allowedRole,
        managerUsername:
          newDept === 'quyu' && allowedRole === 'staff' ? newManagerUsername : undefined,
        managedProvinces:
          newDept === 'quyu' && (allowedRole === 'staff' || allowedRole === 'region_admin')
            ? newManagedProvinces
            : undefined,
        taskIds: allowedRole === 'staff' ? [] : undefined
      })
      toast(
        created.role === 'dept_admin'
          ? `已创建部门管理「${created.displayName}」（分管 ${departmentName(newDept)}）`
          : created.role === 'region_admin'
            ? `已创建区域管理「${created.displayName}」`
            : `已创建${newDept === 'quyu' ? '区域督导' : '部门成员'}「${created.displayName}」（登录账号：${created.username}）`,
        'success'
      )
      refresh()
      setCreateOpen(false)
      if (created.role === 'staff' && openTasksAfterCreate) {
        openTaskModal(created)
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : '创建失败', 'warning')
    } finally {
      setCreating(false)
    }
  }

  const checkedInCurrentDeptCount = useMemo(() => {
    const set = new Set(taskDraft)
    return currentModalDeptTasks.filter((t) => set.has(t.id)).length
  }, [currentModalDeptTasks, taskDraft])

  const operatorScopeLabel = operatorScope
    ? operatorScope.map((d) => departmentName(d)).join('、')
    : '全部 9 个业务部门'

  return (
    <div className="perm-page">
      <div className="page-head">
        <div>
          <div className="page-title-row">
            <h1>人员权限管理</h1>
            <Badge variant={isRootAdmin ? 'lavender' : 'sky'}>
              {isRootAdmin
                ? '原始管理员视角'
                : `${roleLabel(session?.role)} · ${operatorScopeLabel}`}
            </Badge>
          </div>
          <p className="page-sub">
            {isRootAdmin
              ? '您是原始管理员：可设置或撤销各部门管理与区域管理，并按部门及具体任务为每位成员分配操作权限（无权限任务自动呈现灰色锁定界面）。'
              : `您是${roleLabel(session?.role)}（管辖：${operatorScopeLabel}）：可管理权限范围内的成员与具体任务权限。`}
          </p>
        </div>
        <div className="page-actions">
          <Button variant="outline" size="sm" onClick={() => navigate('/settings')}>
            返回设置
          </Button>
          <Button variant="outline" size="sm" onClick={refresh}>
            <Ico name="refresh" size={14} />
            刷新列表
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Ico name="user-plus" size={14} />
            新增成员
          </Button>
        </div>
      </div>

      <div className="perm-stats">
        <button
          type="button"
          className={`perm-stat${statusFilter === 'all' ? ' on' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          <div className="perm-stat-top">
            <span>{isRootAdmin ? '全部账号' : '本部门账号'}</span>
            <span className="perm-stat-ico is-sky">
              <Ico name="users" size={14} />
            </span>
          </div>
          <b>{stats.total}</b>
          <em>含管理员 {stats.admins} 人 · 演示成员默认密码 {DEMO_MEMBER_PASSWORD}</em>
        </button>

        <button
          type="button"
          className={`perm-stat${statusFilter === 'active' ? ' on' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
        >
          <div className="perm-stat-top">
            <span>已开通部门成员</span>
            <span className="perm-stat-ico is-mint">
              <Ico name="check" size={14} />
            </span>
          </div>
          <b>{stats.active}</b>
          <em>按已授权任务节点操作，未授权节点置灰</em>
        </button>

        <button
          type="button"
          className={`perm-stat${statusFilter === 'pending' ? ' on' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
        >
          <div className="perm-stat-top">
            <span>待开通审核</span>
            <span className="perm-stat-ico is-lemon">
              <Ico name="bell" size={14} />
            </span>
          </div>
          <b>{stats.pending}</b>
          <em>{stats.pending > 0 ? '需管理员审核并分配任务节点' : '当前无待审申请'}</em>
        </button>
      </div>

      <div className="perm-card">
        <div className="perm-head">
          <div className="perm-tabs" role="tablist" aria-label="账号状态筛选">
            {(
              [
                { key: 'all', label: '全部', count: stats.total },
                { key: 'admins', label: '管理员', count: stats.admins },
                { key: 'active', label: '已开通成员', count: stats.active },
                { key: 'pending', label: '待开通', count: stats.pending },
                { key: 'disabled', label: '已停用', count: stats.disabled }
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === item.key}
                className={`perm-tab${statusFilter === item.key ? ' on' : ''}`}
                onClick={() => setStatusFilter(item.key)}
              >
                {statusFilter === item.key ? (
                  <motion.span
                    layoutId="perm-status-tab-pill"
                    className="perm-tab-pill"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{item.label}</span>
                <em>{item.count}</em>
              </button>
            ))}
          </div>

          <div className="perm-search">
            <Ico name="search" size={14} className="perm-search-ico" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              type="text"
              placeholder="搜索姓名、手机号、部门或任务名称…"
              aria-label="搜索人员"
            />
            {keyword ? (
              <button
                type="button"
                className="perm-search-clear"
                aria-label="清空搜索"
                onClick={() => setKeyword('')}
              >
                清除
              </button>
            ) : null}
          </div>
        </div>

        {/* 按已开通权限统计的各部门人数分布（点击可快速按部门筛选） */}
        <div className="mb-4 flex flex-wrap items-center gap-1.5 rounded-[14px] bg-[var(--neutral-2)] px-3 py-2 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] dark:bg-[var(--neutral-3)] dark:shadow-none">
          <span className="mr-1.5 text-[11.5px] font-semibold text-[var(--neutral-11)]">部门人数</span>
          <button
            type="button"
            onClick={() => setDeptFilter('all')}
            className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition-all active:scale-[0.985] ${
              deptFilter === 'all'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[0_4px_12px_-4px_rgba(79,70,229,0.45)]'
                : 'bg-[var(--neutral-3)]/80 text-[var(--neutral-11)] hover:bg-[var(--neutral-4)] hover:text-[var(--neutral-12)] dark:bg-white/[0.06]'
            }`}
          >
            <span>全部部门</span>
          </button>
          <span className="mx-0.5 h-3.5 w-px bg-black/[0.08] dark:bg-white/[0.1]" aria-hidden="true" />
          {deptMemberCounts.map((item) => {
            const active = deptFilter === item.key
            return (
              <button
                key={item.key}
                type="button"
                title={`${item.name}：已开通 ${item.count} 人`}
                onClick={() => setDeptFilter((prev) => (prev === item.key ? 'all' : item.key))}
                className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition-all active:scale-[0.985] ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[0_4px_12px_-4px_rgba(79,70,229,0.45)]'
                    : item.count > 0
                      ? 'bg-[var(--neutral-3)]/85 text-[var(--neutral-12)] hover:bg-[var(--neutral-4)] dark:bg-white/[0.07] dark:hover:bg-white/[0.12]'
                      : 'bg-transparent text-[var(--neutral-11)] hover:bg-[var(--neutral-3)]/70 hover:text-[var(--neutral-12)] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span>{item.short}</span>
                <span
                  className={`inline-flex min-w-[18px] items-center justify-center rounded-[5px] px-1 font-mono text-[10.5px] font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : item.count > 0
                        ? 'bg-[var(--primary)]/12 text-[var(--primary)] dark:bg-[var(--primary)]/20'
                        : 'text-[var(--neutral-11)]/70'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* 移动端卡片式人员权限列表 */}
        <div className="space-y-3 md:hidden">
          {filteredAccounts.map((row) => {
            const manageable = canManageAccount(session, row)
            const taskInfo = taskSummaryInfo(row)
            return (
              <article
                key={row.username}
                className="min-pod rounded-2xl border border-[var(--line-soft)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="perm-user min-w-0">
                    <span
                      className={`perm-avatar${
                        row.role === 'admin'
                          ? ' is-admin'
                          : row.role === 'dept_admin'
                            ? ' is-dept-admin'
                            : ''
                      }`}
                    >
                      {row.displayName.slice(0, 1)}
                    </span>
                    <div className="perm-user-meta min-w-0">
                      <b className="truncate">{row.displayName}</b>
                      <span className="truncate">{row.phone ?? row.username}</span>
                    </div>
                  </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={statusVariant(row.permission)}>
                        {statusText(row.permission)}
                      </Badge>
                      {row.role === 'admin' ? (
                        <Badge variant="lavender">原始管理员</Badge>
                      ) : row.role === 'dept_admin' ? (
                        <Badge variant="sky">部门管理</Badge>
                      ) : row.role === 'region_admin' ? (
                        <Badge variant="mint">区域管理</Badge>
                      ) : (
                        <Badge variant="default">
                          {isQuyuAccount(row) ? '区域督导' : '部门成员'}
                        </Badge>
                      )}
                      {isQuyuAccount(row) && quyuSupervisorGroupLabel(row) ? (
                        <span className="text-[11px] text-[var(--min-ink-3)]">
                          {quyuSupervisorGroupLabel(row)}
                        </span>
                      ) : null}
                    </div>
                </div>

                <div className="mt-3 space-y-2 rounded-xl bg-[var(--min-pod-soft)] p-3 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--min-ink-3)]">部门范围</span>
                    <span className="font-medium text-[var(--min-ink)]">
                      {row.role === 'admin' ? '全部部门' : isRootAdmin ? scopeText(row) : departmentText(row)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--min-ink-3)]">任务权限</span>
                    <span className="font-medium text-[var(--min-ink)]">{taskInfo.label}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[var(--min-ink-3)]">专项模块</span>
                    {row.role === 'admin' ? (
                      <span className="text-[var(--min-ink-2)]">全部开通</span>
                    ) : manageable ? (
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: 'training', label: '加盟商' },
                            { key: 'course_manage', label: '阿蛮学院后台' },
                            { key: 'patrol', label: '巡检设置' }
                          ] as const
                        ).map((mod) => (
                          <button
                            key={mod.key}
                            type="button"
                            className={`scope-pill-btn min-h-[36px]${!row.modules.includes(mod.key) ? ' is-empty-warn' : ''}`}
                            onClick={() => toggleModuleAccess(row, mod.key)}
                          >
                            <span className="scope-text">
                              {row.modules.includes(mod.key) ? `✓ ${mod.label}` : `+ ${mod.label}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[var(--min-ink-2)]">
                        {row.modules.length > 0
                          ? row.modules
                              .map((m) =>
                                m === 'training' ? '加盟商' : m === 'patrol' ? '巡检设置' : '阿蛮学院后台'
                              )
                              .join(' / ')
                          : '未开通'}
                      </span>
                    )}
                  </div>
                </div>

                {(row.role === 'admin' && row.username === session?.username) ||
                (row.role !== 'admin' && manageable) ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {row.role !== 'admin' && row.permission === 'pending' ? (
                      <Button
                        size="sm"
                        className="min-h-[44px] flex-1"
                        onClick={() => togglePermission(row)}
                      >
                        开通
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[44px] flex-1"
                      onClick={() => setEditingInfoUser(row)}
                    >
                      编辑
                    </Button>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>

        <div className="perm-table-wrap hidden md:block">
          <table className="perm-table">
            <thead>
              <tr>
                <th>姓名 / 登录账号</th>
                <th>角色身份</th>
                <th>所属 / 分管部门</th>
                <th>任务操作权限</th>
                <th>专项模块</th>
                <th>账号状态</th>
                <th className="right">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.map((row) => {
                const manageable = canManageAccount(session, row)
                const taskInfo = taskSummaryInfo(row)
                return (
                  <tr key={row.username}>
                    <td>
                      <div className="perm-user">
                        <span
                          className={`perm-avatar${
                            row.role === 'admin'
                              ? ' is-admin'
                              : row.role === 'dept_admin'
                                ? ' is-dept-admin'
                                : ''
                          }`}
                        >
                          {row.displayName.slice(0, 1)}
                        </span>
                        <div className="perm-user-meta">
                          <b>{row.displayName}</b>
                          <span>{row.phone ?? row.username}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.role === 'admin' ? (
                          <Badge variant="lavender">原始管理员</Badge>
                        ) : row.role === 'dept_admin' ? (
                          <Badge variant="sky">部门管理</Badge>
                        ) : row.role === 'region_admin' ? (
                          <Badge variant="mint">区域管理</Badge>
                        ) : (
                          <Badge variant="default">
                            {isQuyuAccount(row) ? '区域督导' : '部门成员'}
                          </Badge>
                        )}
                        {row.role !== 'admin' && isQuyuAccount(row) && quyuSupervisorGroupLabel(row) ? (
                          <button
                            type="button"
                            className="scope-pill-btn"
                            title="点击调整运营部角色身份与直属区域管理"
                            onClick={() => openQuyuProfileModal(row)}
                          >
                            <span className="scope-text">{quyuSupervisorGroupLabel(row)}</span>
                          </button>
                        ) : null}
                        {row.role !== 'admin' &&
                        isQuyuAccount(row) &&
                        row.managedProvinces &&
                        row.managedProvinces.length > 0 ? (
                          <span
                            className="inline-flex items-center rounded-md bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--min-blue-ink)]"
                            title={`负责省份：${row.managedProvinces.join('、')}`}
                          >
                            负责：{formatProvinceScopeSummary(row.managedProvinces)}
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td>
                      {row.role === 'admin' ? (
                        <span className="scope-text muted">全部部门</span>
                      ) : isRootAdmin ? (
                        <button
                          type="button"
                          className="scope-pill-btn"
                          title={`点击调整部门：${scopeTitle(row)}`}
                          onClick={() => openScope(row)}
                        >
                          <span className="scope-text">{scopeText(row)}</span>
                        </button>
                      ) : (
                        <span className="scope-text" title={scopeTitle(row)}>
                          {departmentText(row)}
                        </span>
                      )}
                    </td>

                    <td>
                      {row.role === 'staff' && manageable ? (
                        <button
                          type="button"
                          className={`scope-pill-btn${taskInfo.empty ? ' is-empty-warn' : ''}`}
                          title={`点击按具体任务分配权限 · ${taskInfo.title}`}
                          onClick={() => openTaskModal(row)}
                        >
                          <span className="scope-text">{taskInfo.label}</span>
                        </button>
                      ) : (
                        <span className="scope-text muted" title={taskInfo.title}>
                          {taskInfo.label}
                        </span>
                      )}
                    </td>

                    <td>
                      {row.role === 'admin' ? (
                        <span className="scope-text muted">全部开通</span>
                      ) : manageable ? (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            className={`scope-pill-btn ${row.modules.includes('training') ? 'is-module-on' : 'is-module-off'}`}
                            onClick={() => toggleModuleAccess(row, 'training')}
                            title="点击切换「加盟商管理」模块权限"
                          >
                            <span className="scope-text">
                              {row.modules.includes('training') ? '✓ 加盟商' : '+ 加盟商'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={`scope-pill-btn ${row.modules.includes('course_manage') ? 'is-module-on' : 'is-module-off'}`}
                            onClick={() => toggleModuleAccess(row, 'course_manage')}
                            title="点击切换「阿蛮学院后台」模块权限"
                          >
                            <span className="scope-text">
                              {row.modules.includes('course_manage') ? '✓ 阿蛮学院后台' : '+ 阿蛮学院后台'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={`scope-pill-btn ${row.modules.includes('patrol') ? 'is-module-on' : 'is-module-off'}`}
                            onClick={() => toggleModuleAccess(row, 'patrol')}
                            title="点击切换「巡检设置」模块权限"
                          >
                            <span className="scope-text">
                              {row.modules.includes('patrol') ? '✓ 巡检设置' : '+ 巡检设置'}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <span className="scope-text muted">
                          {row.modules.length > 0
                            ? row.modules
                                .map((m) =>
                                  m === 'training' ? '加盟商' : m === 'patrol' ? '巡检设置' : '阿蛮学院后台'
                                )
                                .join(' / ')
                            : '未开通'}
                        </span>
                      )}
                    </td>

                    <td>
                      <Badge variant={statusVariant(row.permission)}>
                        {statusText(row.permission)}
                      </Badge>
                    </td>

                    <td className="right">
                      {row.role === 'admin' ? (
                        <div className="perm-actions">
                          {row.username === session?.username ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingInfoUser(row)}
                            >
                              编辑
                            </Button>
                          ) : (
                            <span className="muted">原始管理员</span>
                          )}
                        </div>
                      ) : !manageable ? (
                        <span className="muted">
                          {row.username === session?.username ? '当前登录管理员' : '同级部门管理'}
                        </span>
                      ) : (
                        <div className="perm-actions">
                          {row.permission === 'pending' ? (
                            <Button size="sm" onClick={() => togglePermission(row)}>
                              开通
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingInfoUser(row)}
                          >
                            编辑
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="perm-no-match">
                    没有匹配的人员记录
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---------------- 弹窗 1：设置可查看 / 分管部门 ---------------- */}
      {scopeUser
        ? createPortal(
            <div
              className="scope-mask"
              onClick={(e) => {
                if (e.target === e.currentTarget) closeScope()
              }}
            >
              <div
                className="scope-modal"
                role="dialog"
                aria-modal="true"
                aria-label="设置部门范围"
              >
                <div className="scope-modal-head">
                  <div>
                    <h2>
                      {scopeUser.role === 'dept_admin' ? '设置分管部门范围' : '设置所属可见部门'}
                    </h2>
                    <p>
                      {scopeUser.displayName} · {scopeUser.phone ?? scopeUser.username}（不同部门严格隔离，仅可见所选部门）
                    </p>
                  </div>
                  <button
                    type="button"
                    className="scope-close"
                    aria-label="关闭"
                    onClick={closeScope}
                  >
                    ×
                  </button>
                </div>

                <div className="scope-toolbar">
                  <button
                    type="button"
                    onClick={() => setScopeDraft(availableDepartments.map((d) => d.key))}
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setScopeDraft((prev) =>
                        availableDepartments
                          .filter((d) => !prev.includes(d.key))
                          .map((d) => d.key)
                      )
                    }
                  >
                    反选
                  </button>
                  <button type="button" onClick={() => setScopeDraft([])}>
                    清空
                  </button>
                  <span>
                    已选 <b>{scopeDraft.length}</b> / {availableDepartments.length} 个部门
                  </span>
                </div>

                <div className="scope-grid">
                  {availableDepartments.map((d) => {
                    const checked = scopeDraft.includes(d.key)
                    return (
                      <label key={d.key} className={`scope-item${checked ? ' on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScope(d.key)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={`grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] transition ${
                            checked
                              ? 'bg-white/22 text-white'
                              : 'bg-[var(--neutral-3)] ring-1 ring-[var(--neutral-7)]'
                          }`}
                        >
                          {checked ? <Ico name="check" size={10} /> : null}
                        </span>
                        <Ico name={d.icon} size={14} className="scope-item-ico" />
                        <span>{d.name}</span>
                      </label>
                    )
                  })}
                </div>

                {scopeDraft.length === 0 ? (
                  <p className="scope-error">请至少选择一个部门</p>
                ) : null}

                <div className="scope-foot">
                  <Button variant="outline" size="sm" onClick={closeScope}>
                    取消
                  </Button>
                  <Button size="sm" disabled={scopeDraft.length === 0} onClick={saveScope}>
                    保存部门范围
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* ---------------- 弹窗 2：配置任务操作权限 ---------------- */}
      {taskUser
        ? createPortal(
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/32 p-4 backdrop-blur-[8px]"
              onClick={(e) => {
                if (e.target === e.currentTarget) closeTaskModal()
              }}
            >
              <div
                className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[22px] bg-white/82 p-6 ring-1 ring-inset ring-white/75 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_28px_64px_-16px_rgba(15,23,42,0.24)] dark:bg-[#16161a]/86 dark:ring-white/10 dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.78)]"
                role="dialog"
                aria-modal="true"
                aria-label="配置任务操作权限"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--neutral-12)]">
                      配置任务操作权限
                    </h2>
                    <p className="mt-1 font-mono text-[12px] text-[var(--neutral-11)]">
                      {taskUser.displayName} · {taskUser.phone ?? taskUser.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[9px] bg-black/[0.04] text-[15px] text-[var(--neutral-11)] transition-colors hover:bg-black/[0.08] hover:text-[var(--neutral-12)] active:scale-[0.96] dark:bg-white/[0.06] dark:hover:bg-white/[0.12]"
                    aria-label="关闭"
                    onClick={closeTaskModal}
                  >
                    ×
                  </button>
                </div>

                {taskUserEditableDepts.length > 1 ? (
                  <div
                    className="mt-4 flex flex-wrap items-center gap-1.5"
                    role="tablist"
                    aria-label="切换授权部门"
                  >
                    {taskUserEditableDepts.map((dKey) => {
                      const deptObj = departmentByKey[dKey]
                      const deptAll = tasksOfDepartment(dKey)
                      const deptChecked = deptAll.filter((t) => taskDraft.includes(t.id)).length
                      const active = taskModalDept === dKey
                      return (
                        <button
                          key={dKey}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTaskModalDept(dKey)}
                          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-medium transition-colors active:scale-[0.985] ${
                            active
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-black/[0.045] text-[var(--neutral-11)] hover:text-[var(--neutral-12)] dark:bg-white/[0.06]'
                          }`}
                        >
                          <Ico name={deptObj.icon} size={13} />
                          <span>{deptObj.name}</span>
                          <span className="font-mono text-[11px] tabular-nums opacity-80">
                            {deptChecked}/{deptAll.length}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={selectAllCurrentDeptTasks}
                      className="inline-flex h-8 cursor-pointer items-center rounded-[9px] bg-black/[0.045] px-2.5 text-[12px] font-medium text-[var(--neutral-12)] transition-colors hover:bg-black/[0.08] active:scale-[0.985] dark:bg-white/[0.07] dark:hover:bg-white/[0.12]"
                    >
                      全选本部门
                    </button>
                    <button
                      type="button"
                      onClick={invertCurrentDeptTasks}
                      className="inline-flex h-8 cursor-pointer items-center rounded-[9px] bg-black/[0.045] px-2.5 text-[12px] font-medium text-[var(--neutral-12)] transition-colors hover:bg-black/[0.08] active:scale-[0.985] dark:bg-white/[0.07] dark:hover:bg-white/[0.12]"
                    >
                      反选
                    </button>
                    <button
                      type="button"
                      onClick={clearCurrentDeptTasks}
                      className="inline-flex h-8 cursor-pointer items-center rounded-[9px] bg-black/[0.045] px-2.5 text-[12px] font-medium text-[var(--neutral-11)] transition-colors hover:bg-black/[0.08] hover:text-[var(--neutral-12)] active:scale-[0.985] dark:bg-white/[0.07] dark:hover:bg-white/[0.12]"
                    >
                      清空
                    </button>
                  </div>

                  <div className="flex flex-1 items-center justify-end gap-3 sm:flex-initial">
                    <div className="relative flex-1 sm:w-[210px] sm:flex-initial">
                      <Ico
                        name="search"
                        size={13}
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--neutral-11)]"
                      />
                      <input
                        type="text"
                        value={taskSearch}
                        onChange={(e) => setTaskSearch(e.target.value)}
                        placeholder="搜索任务名称…"
                        className="h-8.5 w-full rounded-[10px] border border-black/[0.08] bg-white/75 pr-7 pl-8 text-[12.5px] text-[var(--neutral-12)] outline-none transition placeholder:text-[var(--neutral-11)]/55 focus:border-[var(--primary)] focus:bg-white focus:ring-2 focus:ring-[var(--primary)]/15 dark:border-white/10 dark:bg-white/[0.05] dark:focus:bg-white/[0.08]"
                      />
                      {taskSearch ? (
                        <button
                          type="button"
                          onClick={() => setTaskSearch('')}
                          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[13px] text-[var(--neutral-11)] hover:text-[var(--neutral-12)]"
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[12px] tabular-nums text-[var(--neutral-11)]">
                      已选{' '}
                      <b className="font-semibold text-[var(--neutral-12)]">
                        {checkedInCurrentDeptCount}
                      </b>{' '}
                      / {currentModalDeptTasks.length}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-0.5">
                  {modalStageGroups.length === 0 ? (
                    <div className="rounded-[14px] bg-black/[0.03] py-10 text-center text-[13px] text-[var(--neutral-11)] dark:bg-white/[0.04]">
                      当前筛选无匹配的任务
                    </div>
                  ) : (
                    modalStageGroups.map(({ stage, groups, flatIds }) => {
                      const stageCheckedCount = flatIds.filter((id) =>
                        taskDraft.includes(id)
                      ).length
                      const stageAllOn =
                        flatIds.length > 0 && stageCheckedCount === flatIds.length
                      return (
                        <section
                          key={stage.key}
                          className="rounded-[14px] bg-black/[0.03] p-3.5 dark:bg-white/[0.04]"
                        >
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[13.5px] font-semibold text-[var(--neutral-12)]">
                                {stage.name}
                              </span>
                              <span className="text-[11.5px] tabular-nums text-[var(--neutral-11)]">
                                {stageCheckedCount}/{flatIds.length}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleStageAll(flatIds)}
                              className="cursor-pointer rounded-[8px] bg-white/80 px-2.5 py-1 text-[11.5px] font-medium text-[var(--neutral-11)] transition-colors hover:text-[var(--neutral-12)] active:scale-[0.985] dark:bg-white/[0.07]"
                            >
                              {stageAllOn ? '取消本阶段' : '全选本阶段'}
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {groups.map(({ parent, children }) => {
                              const parentAdminOnly = isAdminOnlyTask(parent.id)
                              const parentChecked = !parentAdminOnly && taskDraft.includes(parent.id)
                              const hasChildren = children.length > 0
                              const allGroupChecked =
                                (parentAdminOnly || parentChecked) &&
                                children.every(
                                  (c) => isAdminOnlyTask(c.id) || taskDraft.includes(c.id)
                                )
                              return (
                                <div key={parent.id} className="space-y-1.5">
                                  <div
                                    className={`flex items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 transition-colors ${
                                      parentChecked
                                        ? 'bg-white shadow-xs dark:bg-white/[0.09]'
                                        : 'bg-white/60 hover:bg-white/85 dark:bg-white/[0.04] dark:hover:bg-white/[0.07]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      disabled={parentAdminOnly}
                                      onClick={() => toggleTaskId(parent.id)}
                                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left disabled:cursor-not-allowed disabled:opacity-55"
                                    >
                                      <span
                                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] transition-colors ${
                                          parentChecked
                                            ? 'bg-[var(--primary)] text-white'
                                            : 'border border-black/20 bg-white dark:border-white/25 dark:bg-transparent'
                                        }`}
                                      >
                                        {parentChecked ? <Ico name="check" size={11} /> : null}
                                      </span>
                                      <span className="truncate text-[13px] font-medium text-[var(--neutral-12)]">
                                        {parent.name}
                                      </span>
                                      {parentAdminOnly ? (
                                        <span className="shrink-0 rounded-md bg-black/[0.06] px-1.5 py-0.5 text-[10.5px] text-[var(--neutral-11)] dark:bg-white/[0.08]">
                                          仅管理员
                                        </span>
                                      ) : null}
                                    </button>
                                    {hasChildren ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleTaskGroupWithChildren(parent, children)
                                        }
                                        className="shrink-0 cursor-pointer text-[11.5px] font-medium text-[var(--primary)] hover:opacity-80"
                                      >
                                        {allGroupChecked ? '取消含子项' : '连同子项全选'}
                                      </button>
                                    ) : null}
                                  </div>

                                  {hasChildren ? (
                                    <div className="grid grid-cols-1 gap-1.5 pl-6 sm:grid-cols-2">
                                      {children.map((child) => {
                                        const cChecked = taskDraft.includes(child.id)
                                        return (
                                          <button
                                            key={child.id}
                                            type="button"
                                            onClick={() => toggleTaskId(child.id)}
                                            className={`flex cursor-pointer items-center gap-2 rounded-[9px] px-2.5 py-2 text-left transition-colors ${
                                              cChecked
                                                ? 'bg-white shadow-xs dark:bg-white/[0.09]'
                                                : 'bg-white/55 hover:bg-white/80 dark:bg-white/[0.04] dark:hover:bg-white/[0.07]'
                                            }`}
                                          >
                                            <span
                                              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[4px] transition-colors ${
                                                cChecked
                                                  ? 'bg-[var(--primary)] text-white'
                                                  : 'border border-black/20 bg-white dark:border-white/25 dark:bg-transparent'
                                              }`}
                                            >
                                              {cChecked ? <Ico name="check" size={10} /> : null}
                                            </span>
                                            <span className="truncate text-[12px] text-[var(--neutral-12)]">
                                              {child.name}
                                            </span>
                                          </button>
                                        )
                                      })}
                                    </div>
                                  ) : null}
                                </div>
                              )
                            })}
                          </div>
                        </section>
                      )
                    })
                  )}
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={closeTaskModal}
                    className="inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] bg-black/[0.05] px-5 text-[13px] font-medium text-[var(--neutral-12)] transition-colors hover:bg-black/[0.09] active:scale-[0.985] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={saveTaskPermissions}
                    className="inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--primary)] px-6 text-[13px] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-92 active:scale-[0.985]"
                  >
                    保存权限
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* ---------------- 弹窗 3：快速新增部门成员 / 管理员 ---------------- */}
      {createOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/32 p-4 backdrop-blur-[8px]"
              onClick={(e) => {
                if (e.target === e.currentTarget) setCreateOpen(false)
              }}
            >
              <form
                className="w-full max-w-[540px] max-h-[90vh] overflow-y-auto rounded-[22px] bg-white/82 p-6 ring-1 ring-inset ring-white/75 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_28px_64px_-16px_rgba(15,23,42,0.24)] dark:bg-[#16161a]/86 dark:ring-white/10 dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.78)]"
                role="dialog"
                aria-modal="true"
                aria-label="新增成员账号"
                onSubmit={(e) => void handleCreateMember(e)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--neutral-12)]">
                      新增人员账号
                    </h2>
                    <p className="mt-1 text-[12px] text-[var(--neutral-11)]">
                      开通部门账号，手机号即为登录账号
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[9px] bg-[var(--primary)]/10 px-3 text-[12px] font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/16 active:scale-[0.985]"
                      onClick={() => {
                        const names = ['周维', '林晨', '陈思远', '沈若曦', '许嘉豪', '赵知遥', '宋清欢', '陆明轩']
                        const prefixes = ['138', '139', '158', '186', '177']
                        const name = names[Math.floor(Math.random() * names.length)] ?? '周维'
                        const prefix = prefixes[Math.floor(Math.random() * prefixes.length)] ?? '138'
                        const tail = String(10000000 + Math.floor(Math.random() * 90000000))
                        const deptPool = availableDepartments.length > 0 ? availableDepartments : departments
                        const pickedDept = deptPool[Math.floor(Math.random() * deptPool.length)]?.key ?? departments[0].key
                        setNewName(name)
                        setNewPhone(`${prefix}${tail}`)
                        setNewPassword(DEMO_MEMBER_PASSWORD)
                        setNewDept(pickedDept)
                        setNewGender(Math.random() > 0.5 ? 'male' : 'female')
                        setNewRole('staff')
                        setNewManagerUsername(
                          newDept === 'quyu'
                            ? session?.role === 'region_admin'
                              ? session.username
                              : (quyuManagers[0]?.username ?? '')
                            : ''
                        )
                        setNewManagedProvinces([])
                        toast('已一键填写测试人员信息，可直接创建', 'success')
                      }}
                    >
                      <span>✨ 一键填写</span>
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[9px] bg-black/[0.04] text-[15px] text-[var(--neutral-11)] transition-colors hover:bg-black/[0.08] hover:text-[var(--neutral-12)] active:scale-[0.96] dark:bg-white/[0.06] dark:hover:bg-white/[0.12]"
                      aria-label="关闭"
                      onClick={() => setCreateOpen(false)}
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-x-3.5 gap-y-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                      姓名 *
                    </span>
                    <input
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="例如：周维"
                      className="h-10 w-full rounded-[11px] border border-black/[0.08] bg-white/75 px-3.5 text-[13px] text-[var(--neutral-12)] outline-none transition placeholder:text-[var(--neutral-11)]/55 focus:border-[var(--primary)] focus:bg-white focus:ring-2 focus:ring-[var(--primary)]/15 dark:border-white/10 dark:bg-white/[0.05] dark:focus:bg-white/[0.08]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                      手机号（登录账号）*
                    </span>
                    <input
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="11 位大陆手机号"
                      className="h-10 w-full rounded-[11px] border border-black/[0.08] bg-white/75 px-3.5 text-[13px] tabular-nums text-[var(--neutral-12)] outline-none transition placeholder:text-[var(--neutral-11)]/55 focus:border-[var(--primary)] focus:bg-white focus:ring-2 focus:ring-[var(--primary)]/15 dark:border-white/10 dark:bg-white/[0.05] dark:focus:bg-white/[0.08]"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                      初始密码 *
                    </span>
                    <input
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="至少 6 位"
                      className="h-10 w-full rounded-[11px] border border-black/[0.08] bg-white/75 px-3.5 text-[13px] tabular-nums text-[var(--neutral-12)] outline-none transition placeholder:text-[var(--neutral-11)]/55 focus:border-[var(--primary)] focus:bg-white focus:ring-2 focus:ring-[var(--primary)]/15 dark:border-white/10 dark:bg-white/[0.05] dark:focus:bg-white/[0.08]"
                    />
                  </label>

                  <div className="block space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                      所属部门 *
                    </span>
                    <HandoverSelect
                      value={newDept}
                      options={availableDepartments.map((d) => ({ value: d.key, label: d.name }))}
                      onChange={(val) => {
                        const nextDept = val as DepartmentKey
                        setNewDept(nextDept)
                        if (nextDept !== 'quyu' && newRole === 'region_admin') {
                          setNewRole('staff')
                        }
                      }}
                    />
                  </div>

                  <div className="block space-y-1.5">
                    <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                      性别
                    </span>
                    <div className="grid h-10 grid-cols-2 gap-1 rounded-[11px] bg-black/[0.045] p-1 dark:bg-white/[0.06]">
                      {(
                        [
                          { value: 'male', label: '男' },
                          { value: 'female', label: '女' }
                        ] as const
                      ).map((opt) => {
                        const active = newGender === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setNewGender(opt.value)}
                            className={`cursor-pointer rounded-[8px] text-[12.5px] font-medium transition-all active:scale-[0.985] ${
                              active
                                ? 'bg-white text-[var(--neutral-12)] shadow-xs dark:bg-[#26262b]'
                                : 'text-[var(--neutral-11)] hover:text-[var(--neutral-12)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {isRootAdmin || (session?.role === 'dept_admin' && newDept === 'quyu') ? (
                    <div className="block space-y-1.5">
                      <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                        角色身份
                      </span>
                      <HandoverSelect
                        value={newRole}
                        options={[
                          {
                            value: 'staff',
                            label: newDept === 'quyu' ? '区域督导' : '部门成员'
                          },
                          ...(newDept === 'quyu'
                            ? [
                                {
                                  value: 'region_admin',
                                  label: '区域管理'
                                }
                              ]
                            : []),
                          ...(isRootAdmin
                            ? [
                                {
                                  value: 'dept_admin',
                                  label: '部门管理'
                                }
                              ]
                            : [])
                        ]}
                        onChange={(val) =>
                          setNewRole(val as 'staff' | 'region_admin' | 'dept_admin')
                        }
                      />
                    </div>
                  ) : null}

                  {newDept === 'quyu' && newRole === 'staff' && quyuManagers.length > 0 ? (
                    <div className="block space-y-1.5 sm:col-span-2">
                      <span className="block text-[12px] font-medium text-[var(--neutral-11)]">
                        直属区域管理
                      </span>
                      <HandoverSelect
                        value={newManagerUsername}
                        options={quyuManagers.map((m) => ({
                          value: m.username,
                          label: m.displayName
                        }))}
                        onChange={(val) => setNewManagerUsername(val)}
                      />
                    </div>
                  ) : null}
                </div>

                {newDept === 'quyu' && (newRole === 'staff' || newRole === 'region_admin') ? (
                  <div className="mt-4">
                    <ProvinceScopePicker
                      value={newManagedProvinces}
                      onChange={setNewManagedProvinces}
                      label={
                        newRole === 'region_admin'
                          ? '分管区域 / 省份'
                          : '负责区域 / 省份'
                      }
                    />
                  </div>
                ) : null}

                {newRole === 'staff' ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={openTasksAfterCreate}
                    onClick={() => setOpenTasksAfterCreate((v) => !v)}
                    className="mt-4 flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] bg-black/[0.035] px-3.5 py-2.5 text-left transition-colors hover:bg-black/[0.055] dark:bg-white/[0.05] dark:hover:bg-white/[0.08]"
                  >
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] transition-colors ${
                        openTasksAfterCreate
                          ? 'bg-[var(--primary)] text-white'
                          : 'border border-black/20 bg-white/80 dark:border-white/25 dark:bg-transparent'
                      }`}
                    >
                      {openTasksAfterCreate ? <Ico name="check" size={11} /> : null}
                    </span>
                    <span className="text-[12.5px] text-[var(--neutral-12)]">
                      创建完成后立即配置「任务操作权限」
                    </span>
                  </button>
                ) : null}

                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] bg-black/[0.05] px-5 text-[13px] font-medium text-[var(--neutral-12)] transition-colors hover:bg-black/[0.09] active:scale-[0.985] dark:bg-white/[0.08] dark:hover:bg-white/[0.14]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--primary)] px-6 text-[13px] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-92 active:scale-[0.985] disabled:opacity-50"
                  >
                    {creating ? '创建中…' : '确认创建'}
                  </button>
                </div>
              </form>
            </div>,
            document.body
          )
        : null}
      {/* ---------------- 弹窗 4：运营部角色身份与归属配置 ---------------- */}
      {quyuEditUser
        ? createPortal(
            <div
              className="scope-mask"
              onClick={(e) => {
                if (e.target === e.currentTarget) setQuyuEditUser(null)
              }}
            >
              <div
                className="scope-modal"
                role="dialog"
                aria-modal="true"
                aria-label="设置运营部角色与归属"
              >
                <div className="scope-modal-head">
                  <div>
                    <strong>运营部角色与归属设置</strong>
                    <span>
                      {quyuEditUser.displayName}（{quyuEditUser.username}）
                    </span>
                  </div>
                  <button
                    type="button"
                    className="scope-close"
                    onClick={() => setQuyuEditUser(null)}
                    aria-label="关闭"
                  >
                    ×
                  </button>
                </div>

                <div className="space-y-3 py-3">
                  <div className="perm-field">
                    <span>角色身份</span>
                    <HandoverSelect
                      value={quyuRoleDraft}
                      options={[
                        ...(isRootAdmin
                          ? [{ value: 'dept_admin', label: '部门管理' }]
                          : []),
                        ...(isRootAdmin || session?.role === 'dept_admin'
                          ? [{ value: 'region_admin', label: '区域管理' }]
                          : []),
                        { value: 'staff', label: '区域督导' }
                      ]}
                      onChange={(val) =>
                        setQuyuRoleDraft(val as 'dept_admin' | 'region_admin' | 'staff')
                      }
                    />
                  </div>

                  {quyuRoleDraft === 'staff' ? (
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
                </div>

                <div className="scope-foot">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setQuyuEditUser(null)}
                  >
                    取消
                  </Button>
                  <Button type="button" size="sm" onClick={saveQuyuProfile}>
                    保存设置
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      <MemberManageModal
        account={editingInfoUser}
        sessionRole={session?.role}
        isRootAdmin={isRootAdmin}
        isQuyu={editingInfoUser ? isQuyuAccount(editingInfoUser) : false}
        quyuManagers={quyuManagers}
        taskSummaryLabel={editingInfoUser ? taskSummaryInfo(editingInfoUser).label : ''}
        onClose={() => setEditingInfoUser(null)}
        onOpenTaskModal={(target) => openTaskModal(target)}
        onRequestDelete={(target) => handleDeleteAccount(target)}
        onChanged={(updated) => {
          refresh()
          if (updated) setEditingInfoUser(updated)
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteAccount)}
        title="确认删除人员"
        description={
          pendingDeleteAccount ? (
            <>
              确定删除人员「
              <span className="font-semibold text-[var(--ink)]">
                {pendingDeleteAccount.displayName}（{pendingDeleteAccount.username}）
              </span>
              」吗？删除后不可恢复。
            </>
          ) : null
        }
        confirmText="确认删除"
        cancelText="取消"
        tone="danger"
        onConfirm={confirmDeleteAccount}
        onCancel={() => setPendingDeleteAccount(null)}
      />
    </div>
  )
}

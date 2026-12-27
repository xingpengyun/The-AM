import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { flushCloudSyncNow } from '@/api/cloud-sync'
import { HandoverDatePicker, HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  COMPANY_STAFF_STORE_ID,
  assignTrainingTask,
  completeCourseChapter,
  deleteStoreStaffAccount,
  getDefaultStaffPassword,
  openStoreStaffAccount,
  setStoreStaffRole,
  setStoreStaffSopAccess,
  setStoreStaffStatus,
  submitCourseExam,
  trainingCourses,
  useInspectionTrainingStore
} from '@/data/inspection-training'
import { departmentName } from '@/data/org'
import { useStoresStore } from '@/data/stores'
import { toast } from '@/lib/toast'
import {
  PHONE_RE,
  getSession,
  isAnyAdmin,
  listAccounts,
  roleLabel,
  subscribeAccountsChanged,
  type AccountSummary
} from '@/utils/auth'
import type { StoreStaffAccount, TrainingAssignment } from '@/types/domain'

type MainSection = 'roles' | 'training'
type TrainingTab = 'courses' | 'tasks' | 'learn'
type TrainingMode = 'hq' | 'learner'
type StaffFilterStatus = 'all' | StoreStaffAccount['status']

function taskStatusBadge(status: TrainingAssignment['status']): {
  label: string
  variant: 'default' | 'sky' | 'mint' | 'sakura'
} {
  if (status === 'passed') return { label: '已考核认证', variant: 'mint' }
  if (status === 'learning') return { label: '学习中', variant: 'sky' }
  if (status === 'failed') return { label: '未及格待补考', variant: 'sakura' }
  return { label: '未开始', variant: 'default' }
}

function staffStatusBadge(status: StoreStaffAccount['status']): {
  label: string
  variant: 'mint' | 'lemon' | 'sakura'
} {
  if (status === 'active') return { label: '已开通', variant: 'mint' }
  if (status === 'pending') return { label: '待总部开通', variant: 'lemon' }
  return { label: '已停用', variant: 'sakura' }
}

export default function TrainingView() {
  const session = getSession()
  const canHqManage = isAnyAdmin(session)
  const operatorName = session?.displayName ? `${session.displayName}（总部管理员）` : '总部管理员'

  const { assignments, staffAccounts } = useInspectionTrainingStore()
  const stores = useStoresStore()

  const [section, setSection] = useState<MainSection>('roles')

  /* ---------------- 角色维护状态 ---------------- */
  const [staffKeyword, setStaffKeyword] = useState('')
  const [staffStatusFilter, setStaffStatusFilter] = useState<StaffFilterStatus>('all')
  const [staffStoreFilter, setStaffStoreFilter] = useState<string>('all')
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null)

  const [formStoreId, setFormStoreId] = useState('')
  const [formCompanyUsername, setFormCompanyUsername] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formName, setFormName] = useState('')
  const [formRole, setFormRole] = useState<StoreStaffAccount['role']>('店员')
  const [formCanViewSop, setFormCanViewSop] = useState(true)
  const [companyAccounts, setCompanyAccounts] = useState<AccountSummary[]>(() => listAccounts())

  useEffect(() => {
    const sync = () => setCompanyAccounts(listAccounts())
    sync()
    return subscribeAccountsChanged(sync)
  }, [])

  /* ---------------- 加盟商培训状态 ---------------- */
  const [tab, setTab] = useState<TrainingTab>('courses')
  const [mode, setMode] = useState<TrainingMode>('hq')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'plan' | 'inspection_retrain'>('all')
  const [selectedStaffId, setSelectedStaffId] = useState<string>(staffAccounts[0]?.id ?? '')

  const [newStoreId, setNewStoreId] = useState('')
  const [newTrainee, setNewTrainee] = useState('')
  const [newRole, setNewRole] = useState<TrainingAssignment['traineeRole']>('店员')
  const [newCourseId, setNewCourseId] = useState(trainingCourses[0]?.id ?? 'crs-food-safety')
  const [newDueDate, setNewDueDate] = useState('2026-12-10')

  const [activeTaskId, setActiveTaskId] = useState<string>(assignments[0]?.id ?? '')
  const [activeChapterId, setActiveChapterId] = useState<string>('')
  const [quizOpen, setQuizOpen] = useState(false)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [lastExamResult, setLastExamResult] = useState<{
    taskId: string
    score: number
    passed: boolean
  } | null>(null)

  const roleStats = useMemo(() => {
    const active = staffAccounts.filter((a) => a.status === 'active').length
    const sopEnabled = staffAccounts.filter((a) => a.status === 'active' && a.canViewSop).length
    const pending = staffAccounts.filter((a) => a.status === 'pending').length
    return {
      total: staffAccounts.length,
      active,
      sopEnabled,
      pending
    }
  }, [staffAccounts])

  const filteredStaff = useMemo(() => {
    const kw = staffKeyword.trim().toLowerCase()
    return staffAccounts.filter((item) => {
      if (staffStatusFilter !== 'all' && item.status !== staffStatusFilter) return false
      if (staffStoreFilter !== 'all' && item.storeId !== staffStoreFilter) return false
      if (!kw) return true
      return (
        item.name.toLowerCase().includes(kw) ||
        item.phone.includes(kw) ||
        item.storeName.toLowerCase().includes(kw) ||
        item.region.toLowerCase().includes(kw)
      )
    })
  }, [staffAccounts, staffKeyword, staffStatusFilter, staffStoreFilter])

  const selectedStaff = useMemo(
    () => staffAccounts.find((a) => a.id === selectedStaffId) ?? staffAccounts[0] ?? null,
    [staffAccounts, selectedStaffId]
  )

  const learnerHasSopAccess =
    mode === 'hq' || Boolean(selectedStaff && selectedStaff.status === 'active' && selectedStaff.canViewSop)

  const activeTask = useMemo(
    () => assignments.find((a) => a.id === activeTaskId) ?? assignments[0],
    [assignments, activeTaskId]
  )

  const activeCourse = useMemo(
    () => trainingCourses.find((c) => c.id === activeTask?.courseId) ?? trainingCourses[0],
    [activeTask]
  )

  const currentChapter = useMemo(() => {
    if (!activeCourse) return null
    return (
      activeCourse.chapters.find((c) => c.id === activeChapterId) ?? activeCourse.chapters[0] ?? null
    )
  }, [activeCourse, activeChapterId])

  const filteredAssignments = useMemo(() => {
    if (sourceFilter === 'all') return assignments
    return assignments.filter((a) => a.source === sourceFilter)
  }, [assignments, sourceFilter])

  const trainingStats = useMemo(() => {
    const passed = assignments.filter((a) => a.status === 'passed').length
    const retrain = assignments.filter((a) => a.source === 'inspection_retrain').length
    const pending = assignments.filter((a) => a.status !== 'passed').length
    const passRate = assignments.length > 0 ? Math.round((passed / assignments.length) * 100) : 0
    return {
      totalTasks: assignments.length,
      passed,
      retrain,
      pending,
      passRate,
      courseCount: trainingCourses.length
    }
  }, [assignments])

  const effectiveFormStoreId =
    formStoreId === COMPANY_STAFF_STORE_ID
      ? COMPANY_STAFF_STORE_ID
      : stores.some((s) => s.id === formStoreId)
        ? formStoreId
        : (stores[0]?.id ?? COMPANY_STAFF_STORE_ID)
  const isCompanyForm = effectiveFormStoreId === COMPANY_STAFF_STORE_ID
  const selectedCompanyAccount = useMemo(
    () => companyAccounts.find((a) => a.username === formCompanyUsername) ?? null,
    [companyAccounts, formCompanyUsername]
  )
  const effectiveNewStoreId = stores.some((s) => s.id === newStoreId)
    ? newStoreId
    : (stores[0]?.id ?? '')

  function getAccountDeptText(account: AccountSummary): string {
    if (account.department) return departmentName(account.department)
    if (account.departments && account.departments.length > 0) {
      return account.departments.map((d) => departmentName(d)).join(' / ')
    }
    return account.role === 'admin' ? '总部管理' : '公司总部'
  }

  function handleFormStoreChange(nextStoreId: string): void {
    setFormStoreId(nextStoreId)
    if (nextStoreId === COMPANY_STAFF_STORE_ID) {
      setFormRole('公司员工')
      if (!formCompanyUsername && companyAccounts.length > 0) {
        handleSelectCompanyAccount(companyAccounts[0].username)
      }
    } else {
      setFormCompanyUsername('')
      if (formRole === '公司员工') {
        setFormRole('店员')
      }
    }
  }

  function handleSelectCompanyAccount(username: string): void {
    setFormCompanyUsername(username)
    const target = companyAccounts.find((a) => a.username === username)
    if (!target) return
    setFormName(target.displayName)
    const candidatePhone = target.phone?.trim() || target.username.trim()
    setFormPhone(PHONE_RE.test(candidatePhone) ? candidatePhone : '')
    setFormRole('公司员工')
  }

  function handleOpenStaffAccount(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault()
    if (!canHqManage) {
      toast('仅总部管理员可开通员工账号', 'warning')
      return
    }
    if (!effectiveFormStoreId) {
      toast('请先选择所属门店或公司员工', 'warning')
      return
    }
    try {
      const deptText = selectedCompanyAccount ? getAccountDeptText(selectedCompanyAccount) : undefined
      const { account, updated } = openStoreStaffAccount({
        storeId: effectiveFormStoreId,
        name: formName,
        phone: formPhone,
        role: isCompanyForm ? '公司员工' : formRole,
        canViewSop: formCanViewSop,
        createdBy: operatorName,
        department: isCompanyForm ? deptText : undefined,
        companyUsername: isCompanyForm ? selectedCompanyAccount?.username : undefined
      })
      void flushCloudSyncNow()
      const defaultPwd = getDefaultStaffPassword(account.phone)
      toast(
        updated
          ? `已为「${account.storeName} · ${account.name}（${account.phone}）」开通权限${
              account.canViewSop ? '并授权查看 SOP' : ''
            }`
          : `已开通员工账号「${account.name}（${account.phone}）」，默认密码为手机号后 4 位（${defaultPwd}）`,
        'success'
      )
      setFormPhone('')
      setFormName('')
      if (isCompanyForm) {
        setFormCompanyUsername('')
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : '开通失败', 'warning')
    }
  }

  function handleActivateStaff(staff: StoreStaffAccount): void {
    if (!canHqManage) {
      toast('仅总部管理员可操作开通权限', 'warning')
      return
    }
    setStoreStaffStatus(staff.id, 'active', operatorName)
    toast(`已开通「${staff.storeName} · ${staff.name}（${staff.phone}）」账号及 SOP 查看权限`, 'success')
  }

  function handleToggleStaffStatus(staff: StoreStaffAccount): void {
    if (!canHqManage) {
      toast('仅总部管理员可变更账号状态', 'warning')
      return
    }
    const nextStatus = staff.status === 'active' ? 'disabled' : 'active'
    setStoreStaffStatus(staff.id, nextStatus, operatorName)
    toast(
      nextStatus === 'active'
        ? `已恢复「${staff.name}」的账号与 SOP 查看权限`
        : `已停用「${staff.name}」的账号`,
      nextStatus === 'active' ? 'success' : 'info'
    )
  }

  function handleToggleSopAccess(staff: StoreStaffAccount): void {
    if (!canHqManage) {
      toast('仅总部管理员可调整 SOP 权限', 'warning')
      return
    }
    const next = !staff.canViewSop
    setStoreStaffSopAccess(staff.id, next)
    toast(
      next
        ? `已为「${staff.name}」开通 SOP 查看权限`
        : `已关闭「${staff.name}」的 SOP 查看权限`,
      'info'
    )
  }

  function handleConfirmDeleteStaff(staff: StoreStaffAccount): void {
    if (!canHqManage) {
      toast('仅总部管理员可删除门店员工账号', 'warning')
      return
    }
    if (deleteStoreStaffAccount(staff.id)) {
      setConfirmDeleteStaffId(null)
      if (selectedStaffId === staff.id) {
        setSelectedStaffId('')
      }
      toast(`已删除门店员工账号「${staff.name}」`, 'info')
    }
  }

  function goToTrainingForStaff(staff: StoreStaffAccount): void {
    setSelectedStaffId(staff.id)
    setNewStoreId(staff.storeId)
    setNewTrainee(staff.name)
    setNewRole(staff.role)
    setSection('training')
    setTab('courses')
  }

  function handleAssignTask(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault()
    if (!effectiveNewStoreId) {
      toast('请先在「全门店管理」新增门店', 'warning')
      return
    }
    try {
      const created = assignTrainingTask({
        storeId: effectiveNewStoreId,
        traineeName: newTrainee,
        traineeRole: newRole,
        courseId: newCourseId,
        dueDate: newDueDate
      })
      toast(`已下发培训任务给「${created.storeName} · ${created.traineeName}」`, 'success')
      setNewTrainee('')
    } catch (err) {
      toast(err instanceof Error ? err.message : '任务下发失败', 'warning')
    }
  }

  function openTaskInLearner(task: TrainingAssignment): void {
    const course = trainingCourses.find((c) => c.id === task.courseId)
    setActiveTaskId(task.id)
    setActiveChapterId(course?.chapters[0]?.id ?? '')
    setQuizOpen(false)
    setAnswers({})
    setLastExamResult(null)
    setTab('learn')
  }

  function handleCompleteChapter(): void {
    if (!activeTask || !currentChapter) return
    completeCourseChapter(activeTask.id, currentChapter.id)
    toast(`已完成「${currentChapter.title}」学习打卡`, 'success')
  }

  function handleSubmitQuiz(): void {
    if (!activeTask || !activeCourse) return
    const unanswered = activeCourse.questions.some((q) => answers[q.id] === undefined)
    if (unanswered) {
      toast('请先完成全部题目再交卷', 'warning')
      return
    }
    const result = submitCourseExam(activeTask.id, answers)
    setLastExamResult({ taskId: activeTask.id, ...result })
    toast(
      result.passed
        ? `恭喜通过认证！得分 ${result.score} 分`
        : `本次得分 ${result.score} 分（未达 ${activeCourse.passScore} 分），请复习后补考`,
      result.passed ? 'success' : 'warning'
    )
  }

  return (
    <div className="space-y-5">
      {/* 页头：与导航栏统一命名「加盟商管理」，并划分两大业务板块 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            加盟商管理
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--min-pod-soft)] p-1">
            <button
              type="button"
              onClick={() => setSection('roles')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-all ${
                section === 'roles'
                  ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              <Ico name="shield" size={13} />
              角色维护
              {roleStats.pending > 0 ? (
                <span className="rounded-full bg-[var(--min-coral-soft)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[var(--min-coral-ink)]">
                  {roleStats.pending}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setSection('training')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-semibold transition-all ${
                section === 'training'
                  ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              <Ico name="book" size={13} />
              加盟商培训
            </button>
          </div>
        </div>
      </header>

      {/* ==================== 板块一：角色维护 ==================== */}
      {section === 'roles' ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                全门店员工账号
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {roleStats.total}
                </b>
                <span className="text-[12px] text-[var(--min-ink-3)]">
                  {stores.length} 家门店
                </span>
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                已开通账号
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {roleStats.active}
                </b>
                {roleStats.total > 0 ? (
                  <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                    {Math.round((roleStats.active / roleStats.total) * 100)}%
                  </span>
                ) : null}
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                已授权查看 SOP
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {roleStats.sopEnabled}
                </b>
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                待总部管理员开通
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {roleStats.pending}
                </b>
                {roleStats.pending > 0 ? (
                  <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-coral-ink)]">
                    待处理
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* 左侧：全门店员工账号与 SOP 权限列表 */}
            <section className="min-frosted-card p-6 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">
                  全门店员工账号与 SOP 权限名录
                </h2>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--min-ink-3)]">
                    <Ico name="search" size={14} />
                  </span>
                  <input
                    type="text"
                    value={staffKeyword}
                    onChange={(e) => setStaffKeyword(e.target.value)}
                    placeholder="搜索姓名、手机号、门店或省市地区…"
                    className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] py-2 pl-8 pr-3 text-[12.5px] text-[var(--min-ink)]"
                  />
                </div>

                <HandoverSelect
                  size="sm"
                  className="min-w-[180px]"
                  ariaLabel="按门店筛选"
                  value={staffStoreFilter}
                  options={[
                    { value: 'all', label: '全部门店与公司员工' },
                    { value: COMPANY_STAFF_STORE_ID, label: '公司员工（总部）' },
                    ...stores.map((s) => ({ value: s.id, label: `${s.name}（${s.city}）` }))
                  ]}
                  onChange={setStaffStoreFilter}
                />

                <div className="inline-flex items-center gap-0.5 rounded-full bg-[var(--min-pod-soft)] p-1">
                  {(
                    [
                      { key: 'all', label: '全部' },
                      { key: 'pending', label: '待开通' },
                      { key: 'active', label: '已开通' },
                      { key: 'disabled', label: '已停用' }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setStaffStatusFilter(f.key)}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all ${
                        staffStatusFilter === f.key
                          ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {filteredStaff.length === 0 ? (
                  <div className="min-pod p-6 text-center text-[12.5px] text-[var(--min-ink-3)]">
                    暂无匹配的门店员工记录，可在右侧录入手机号直接开通
                  </div>
                ) : (
                  filteredStaff.map((staff) => {
                    const stBadge = staffStatusBadge(staff.status)
                    return (
                      <div key={staff.id} className="min-pod p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-bold text-[var(--min-ink)]">
                                {staff.name}
                              </span>
                              <Badge variant="default">{staff.role}</Badge>
                              <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                              {staff.status === 'active' && staff.canViewSop ? (
                                <Badge variant="sky">可查看 SOP</Badge>
                              ) : (
                                <Badge variant="default">未授权 SOP</Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--min-ink-2)]">
                              <span className="inline-flex items-center gap-1 font-medium tabular-nums text-[var(--min-ink)]">
                                <Ico name="phone" size={12} />
                                {staff.phone}
                              </span>
                              <span>
                                {staff.storeId === COMPANY_STAFF_STORE_ID ? '归属：' : '门店：'}
                                {staff.storeName}
                              </span>
                              <span>地区：{staff.region}</span>
                            </div>

                            <div className="text-[11px] text-[var(--min-ink-3)]">
                              经办/来源：{staff.createdBy} · 更新时间：{staff.createdAt}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {staff.storeId !== COMPANY_STAFF_STORE_ID ? (
                              <div className="w-[96px]">
                                <HandoverSelect
                                  size="sm"
                                  ariaLabel={`调整${staff.name}职位`}
                                  disabled={!canHqManage}
                                  value={staff.role}
                                  options={[
                                    { value: '店员', label: '店员' },
                                    { value: '店长', label: '店长' },
                                    { value: '加盟商', label: '加盟商' }
                                  ]}
                                  onChange={(val) => {
                                    if (!canHqManage) {
                                      toast('仅总部管理员可调整门店员工职位', 'warning')
                                      return
                                    }
                                    const nextRole = val as StoreStaffAccount['role']
                                    if (nextRole === staff.role) return
                                    setStoreStaffRole(staff.id, nextRole, operatorName)
                                    void flushCloudSyncNow()
                                    toast(
                                      `已将「${staff.name}」职位调整为「${nextRole}」`,
                                      'success'
                                    )
                                  }}
                                />
                              </div>
                            ) : null}

                            {staff.status !== 'active' ? (
                              <Button
                                size="sm"
                                disabled={!canHqManage}
                                onClick={() => handleActivateStaff(staff)}
                              >
                                <Ico name="check" size={13} />
                                总部开通并授权 SOP
                              </Button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={!canHqManage}
                                  className="min-pill-btn"
                                  onClick={() => handleToggleSopAccess(staff)}
                                >
                                  {staff.canViewSop ? '关闭 SOP 权限' : '开通 SOP 权限'}
                                </button>
                                <button
                                  type="button"
                                  className="min-pill-btn inline-flex items-center gap-1"
                                  onClick={() => goToTrainingForStaff(staff)}
                                >
                                  <Ico name="book" size={12} />
                                  去加盟商培训
                                </button>
                                <button
                                  type="button"
                                  disabled={!canHqManage}
                                  className="min-pill-btn text-[var(--min-coral-ink)]"
                                  onClick={() => handleToggleStaffStatus(staff)}
                                >
                                  停用
                                </button>
                              </>
                            )}

                            {confirmDeleteStaffId === staff.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canHqManage}
                                  className="min-pill-btn bg-[var(--min-coral-soft)] font-semibold text-[var(--min-coral-ink)]"
                                  onClick={() => handleConfirmDeleteStaff(staff)}
                                >
                                  确认删除
                                </button>
                                <button
                                  type="button"
                                  className="min-pill-btn"
                                  onClick={() => setConfirmDeleteStaffId(null)}
                                >
                                  取消
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!canHqManage}
                                className="min-pill-btn inline-flex items-center gap-1 text-[var(--min-coral-ink)]"
                                onClick={() => setConfirmDeleteStaffId(staff.id)}
                              >
                                <Ico name="trash" size={12} />
                                删除
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </section>

            {/* 右侧：总部管理员按手机号开通门店员工权限 */}
            <section className="min-frosted-card p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ico name="user-plus" size={16} />
                  <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">
                    总部开通员工账号
                  </h2>
                </div>
                {canHqManage ? (
                  <button
                    type="button"
                    className="min-pill-btn border-blue-500/30 bg-blue-500/10 text-blue-600 hover:bg-blue-500/15 dark:text-blue-300"
                    onClick={() => {
                      const prefixes = ['138', '139', '158', '186', '177']
                      const names = ['王小美', '陈思远', '林嘉豪', '周雨晴', '赵明轩', '杨清欢', '李诗涵']
                      const roles: StoreStaffAccount['role'][] = ['店员', '店长', '加盟商']
                      const prefix = prefixes[Math.floor(Math.random() * prefixes.length)] ?? '138'
                      const tail = String(10000000 + Math.floor(Math.random() * 90000000))
                      const name = names[Math.floor(Math.random() * names.length)] ?? '王小美'
                      if (!isCompanyForm && stores.length > 0 && !effectiveFormStoreId) {
                        handleFormStoreChange(stores[0].id)
                      }
                      setFormPhone(`${prefix}${tail}`)
                      setFormName(name)
                      if (!isCompanyForm) {
                        setFormRole(roles[Math.floor(Math.random() * roles.length)] ?? '店员')
                      }
                      setFormCanViewSop(true)
                      toast('已一键填写测试员工信息，可直接确认开通', 'success')
                    }}
                  >
                    ✨ 一键填写
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-[11.5px] text-[var(--min-ink-3)]">
                支持为门店员工或公司内部员工直接开通账号与 SOP 查看权限，默认密码为手机号后 4 位
              </p>

              {!canHqManage ? (
                <div className="mt-4 rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] p-3 text-[12px] text-[var(--min-coral-ink)]">
                  当前账号非总部管理员，仅可查看名录；如需开通新手机号请联系总部管理员操作。
                </div>
              ) : null}

              <form onSubmit={handleOpenStaffAccount} className="mt-4 space-y-3 text-[13px]">
                {/* 账号类型切换：门店员工 / 公司员工 */}
                <div className="block space-y-1">
                  <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                    员工类型
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
                    <button
                      type="button"
                      onClick={() => handleFormStoreChange(stores[0]?.id ?? '')}
                      className={`rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-all ${
                        !isCompanyForm
                          ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      门店员工
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFormStoreChange(COMPANY_STAFF_STORE_ID)}
                      className={`rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-all ${
                        isCompanyForm
                          ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      公司员工
                    </button>
                  </div>
                </div>

                {!isCompanyForm ? (
                  <div className="block space-y-1">
                    <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                      所属门店（含其他地区门店）
                    </span>
                    <HandoverSelect
                      value={effectiveFormStoreId}
                      options={
                        stores.length > 0
                          ? [
                              ...stores.map((s) => ({
                                value: s.id,
                                label: `${s.name}（${[s.province, s.city].filter(Boolean).join(' · ') || '未填地区'}）`
                              })),
                              { value: COMPANY_STAFF_STORE_ID, label: '公司员工（总部 / 各部门内部员工）' }
                            ]
                          : [{ value: COMPANY_STAFF_STORE_ID, label: '公司员工（总部 / 各部门内部员工）' }]
                      }
                      onChange={handleFormStoreChange}
                    />
                  </div>
                ) : (
                  <div className="block space-y-1">
                    <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                      选择公司员工
                    </span>
                    <HandoverSelect
                      value={formCompanyUsername}
                      options={
                        companyAccounts.length > 0
                          ? [
                              { value: '', label: '请选择公司员工（或下方手动填写）' },
                              ...companyAccounts.map((acc) => {
                                const phoneHint =
                                  acc.phone && PHONE_RE.test(acc.phone)
                                    ? acc.phone
                                    : PHONE_RE.test(acc.username)
                                      ? acc.username
                                      : '未绑手机号'
                                return {
                                  value: acc.username,
                                  label: `${acc.displayName}（${getAccountDeptText(acc)} · ${roleLabel(acc.role)} · ${phoneHint}）`
                                }
                              })
                            ]
                          : [{ value: '', label: '暂无已录入公司员工，请下方手动填写' }]
                      }
                      onChange={handleSelectCompanyAccount}
                    />
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                    {isCompanyForm ? '公司员工手机号（登录账号）' : '门店员工手机号（登录账号）'}
                  </span>
                  <input
                    type="tel"
                    maxLength={11}
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder={isCompanyForm ? '输入或核对员工 11 位手机号' : '输入门店提供的 11 位手机号'}
                    className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] tabular-nums text-[var(--min-ink)]"
                  />
                  <span className="block text-[11px] text-[var(--min-ink-3)]">
                    {PHONE_RE.test(formPhone.trim())
                      ? `初始登录密码默认为手机号后 4 位（${getDefaultStaffPassword(formPhone)}），员工可在「我的」中自行修改`
                      : '初始登录密码默认为手机号后 4 位，员工登录后可在「我的」中自行修改'}
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">员工姓名</span>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="如：王小美"
                      className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                    />
                  </label>
                  <div className="block space-y-1">
                    <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">岗位角色</span>
                    <HandoverSelect
                      value={isCompanyForm ? '公司员工' : formRole}
                      options={isCompanyForm ? ['公司员工'] : ['店员', '店长', '加盟商']}
                      onChange={(val) => setFormRole(val as StoreStaffAccount['role'])}
                    />
                  </div>
                </div>

                <label className="min-pod flex cursor-pointer items-center gap-2.5 p-3 text-[12px] text-[var(--min-ink)]">
                  <input
                    type="checkbox"
                    checked={formCanViewSop}
                    onChange={(e) => setFormCanViewSop(e.target.checked)}
                  />
                  <span>开通后立即授权查看「加盟商培训」SOP 内容</span>
                </label>

                <Button type="submit" className="w-full" disabled={!canHqManage}>
                  总部管理员确认开通
                </Button>
              </form>
            </section>
          </div>
        </>
      ) : (
        /* ==================== 板块二：加盟商培训（SOP 主阵地） ==================== */
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1 rounded-full bg-[var(--min-pod-soft)] p-1">
                <button
                  type="button"
                  onClick={() => setMode('hq')}
                  className={`rounded-full px-4 py-1.5 text-[12px] font-semibold transition-all ${
                    mode === 'hq'
                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  总部培训管理视角
                </button>
                <button
                  type="button"
                  onClick={() => setMode('learner')}
                  className={`rounded-full px-4 py-1.5 text-[12px] font-semibold transition-all ${
                    mode === 'learner'
                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  门店员工 / 加盟商视角
                </button>
              </div>

              {mode === 'learner' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <HandoverSelect
                    size="sm"
                    className="min-w-[210px]"
                    ariaLabel="切换学员视角"
                    value={selectedStaff?.id ?? ''}
                    options={staffAccounts.map((s) => ({
                      value: s.id,
                      label: `${s.storeName} · ${s.name}（${s.phone}）`
                    }))}
                    onChange={setSelectedStaffId}
                  />
                  {learnerHasSopAccess ? (
                    <Badge variant="mint">已开通 SOP</Badge>
                  ) : (
                    <Badge variant="sakura">未开通 SOP</Badge>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                标准 SOP 课程库
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.courseCount}
                </b>
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                累计培训任务
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.totalTasks}
                </b>
              </div>
            </div>

            <div className="min-pod p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                  已考核拿证
                </span>
                <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                  {trainingStats.passRate}%
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.passed}
                </b>
                <span className="text-[12px] tabular-nums text-[var(--min-ink-3)]">/ {trainingStats.totalTasks} 人次</span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
                <div
                  className="h-full rounded-full bg-[var(--min-mint)] transition-all duration-300"
                  style={{ width: `${trainingStats.passRate}%` }}
                />
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                巡店触发补训
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.retrain}
                </b>
                {trainingStats.retrain > 0 ? (
                  <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-coral-ink)]">
                    需跟进
                  </span>
                ) : null}
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {(
              [
                { key: 'courses', label: `SOP 课程与题库 (${trainingStats.courseCount})`, icon: 'book' },
                { key: 'tasks', label: `培训任务与认证 (${trainingStats.pending})`, icon: 'users' },
                { key: 'learn', label: '在线学习与考试', icon: 'play' }
              ] as const
            ).map((item) => {
              const active = tab === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold transition-all ${
                    active
                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] shadow-[var(--min-shadow-pod)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  <Ico name={item.icon} size={14} />
                  {item.label}
                </button>
              )
            })}
          </div>

          {/* 门店员工视角未开通 SOP 权限时的拦截提示 */}
          {!learnerHasSopAccess ? (
            <section className="min-frosted-card flex flex-col items-center justify-center p-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--min-pod)] text-[var(--min-ink)]">
                <Ico name="lock" size={20} />
              </div>
              <h2 className="mt-3 text-[16px] font-bold text-[var(--min-ink)]">
                暂无 SOP 查看权限
              </h2>
              <p className="mt-1.5 max-w-md text-[12.5px] text-[var(--min-ink-2)]">
                当前门店员工「{selectedStaff?.name ?? '未选择'}（{selectedStaff?.phone ?? '-'}）」尚未在「角色维护」中由总部管理员开通账号或 SOP 查看权限，开通后即可查看全部 SOP 课程与参加考核。
              </p>
              <div className="mt-4 flex gap-2">
                <Button onClick={() => setSection('roles')}>
                  前往「角色维护」开通权限
                </Button>
                <Button variant="outline" onClick={() => setMode('hq')}>
                  切换回总部视角
                </Button>
              </div>
            </section>
          ) : (
            <>
              {/* Tab 1: SOP 课程与题库目录 */}
              {tab === 'courses' ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {trainingCourses.map((course) => (
                    <section key={course.id} className="min-frosted-card flex flex-col justify-between p-6">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="sky">{course.category}</Badge>
                            <Badge variant="default">{course.stageTag} 阶段</Badge>
                            <Badge variant={course.format === 'video' ? 'lavender' : 'mint'}>
                              {course.format === 'video' ? '视频课' : '图文 SOP'}
                            </Badge>
                          </div>
                          <span className="text-[11.5px] text-[var(--min-ink-3)]">{course.durationMin} 分钟</span>
                        </div>

                        <h3 className="mt-3 text-[15.5px] font-bold text-[var(--min-ink)]">{course.title}</h3>
                        <p className="mt-1 text-[12px] text-[var(--min-ink-2)]">{course.summary}</p>

                        <div className="min-pod mt-3.5 space-y-1.5 p-3.5 text-[12px]">
                          <div className="font-semibold text-[var(--min-ink)]">
                            SOP 章节（{course.chapters.length} 节）：
                          </div>
                          {course.chapters.map((ch) => (
                            <div
                              key={ch.id}
                              className="flex items-center justify-between text-[11.5px] text-[var(--min-ink-2)]"
                            >
                              <span>{ch.title}</span>
                              <span className="tabular-nums text-[var(--min-ink-3)]">{ch.durationMin} min</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-[var(--min-frosted-border)] pt-3.5 text-[12px]">
                        <span className="text-[var(--min-ink-3)]">
                          配套考题 {course.questions.length} 道 · 及格线 {course.passScore} 分
                        </span>
                        <button
                          type="button"
                          className="min-pill-btn"
                          onClick={() => {
                            const matched = assignments.find((a) => a.courseId === course.id)
                            if (matched) {
                              openTaskInLearner(matched)
                            } else {
                              setNewCourseId(course.id)
                              setTab('tasks')
                              toast('请在右侧表单选择门店后下发该课程', 'info')
                            }
                          }}
                        >
                          查看 SOP / 指派
                        </button>
                      </div>
                    </section>
                  ))}
                </div>
              ) : null}

              {/* Tab 2: 培训任务与认证追踪 */}
              {tab === 'tasks' ? (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                  <section className="min-frosted-card p-6 xl:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">门店学习与认证进度</h2>
                        <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                          点击右侧「进入学习 / 考试」可直接以学员身份体验 SOP 打卡与答题
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
                        {(
                          [
                            { key: 'all', label: '全部任务' },
                            { key: 'plan', label: '常规培训' },
                            { key: 'inspection_retrain', label: '巡店补训' }
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => setSourceFilter(f.key)}
                            className={`rounded-[6px] px-3 py-1 text-[11.5px] font-semibold transition-all ${
                              sourceFilter === f.key
                                ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                                : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      {filteredAssignments.map((task) => {
                        const stBadge = taskStatusBadge(task.status)
                        return (
                          <div key={task.id} className="min-pod p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                                  {task.source === 'inspection_retrain' ? (
                                    <Badge variant="lemon">巡店联动补训</Badge>
                                  ) : (
                                    <Badge variant="default">计划指派</Badge>
                                  )}
                                  <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                                    {task.courseTitle}
                                  </span>
                                </div>
                                <div className="text-[11.5px] text-[var(--min-ink-2)]">
                                  门店：{task.storeName} · 学员：{task.traineeName}（{task.traineeRole}） ·
                                  截止：{task.dueDate}
                                </div>
                              </div>

                              <button
                                type="button"
                                className="min-pill-btn inline-flex items-center gap-1.5"
                                onClick={() => openTaskInLearner(task)}
                              >
                                <Ico name="play" size={12} />
                                进入学习 / 考试
                              </button>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11.5px]">
                              <div className="flex flex-1 items-center gap-2">
                                <span className="text-[var(--min-ink-3)]">学习进度</span>
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
                                  <div
                                    className="h-full rounded-full bg-[var(--min-black)] transition-all"
                                    style={{ width: `${task.progressPct}%` }}
                                  />
                                </div>
                                <span className="font-semibold tabular-nums text-[var(--min-ink)]">
                                  {task.progressPct}%
                                </span>
                              </div>
                              {task.examScore !== undefined ? (
                                <span className="font-semibold text-[var(--min-ink)]">
                                  考核成绩：{task.examScore} 分
                                  {task.certifiedAt ? `（${task.certifiedAt} 取证）` : ''}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>

                  <section className="min-frosted-card p-6">
                    <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">下发新培训任务</h2>
                    <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                      为指定门店店长、店员或加盟商指派 SOP 课程与考核期限
                    </p>
                    <form onSubmit={handleAssignTask} className="mt-4 space-y-3 text-[13px]">
                      <div className="block space-y-1">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">目标门店</span>
                        <HandoverSelect
                          value={effectiveNewStoreId}
                          options={
                            stores.length > 0
                              ? stores.map((s) => ({
                                  value: s.id,
                                  label: `${s.name}（${s.franchiseeName ? `加盟商：${s.franchiseeName}` : s.city || '门店'}）`
                                }))
                              : [{ value: '', label: '请先在全门店管理新增门店' }]
                          }
                          onChange={setNewStoreId}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">学员姓名</span>
                          <input
                            type="text"
                            value={newTrainee}
                            onChange={(e) => setNewTrainee(e.target.value)}
                            placeholder="默认门店店长"
                            className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                          />
                        </label>
                        <div className="block space-y-1">
                          <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">岗位角色</span>
                          <HandoverSelect
                            value={newRole}
                            options={['店长', '店员', '加盟商']}
                            onChange={(val) =>
                              setNewRole(val as TrainingAssignment['traineeRole'])
                            }
                          />
                        </div>
                      </div>

                      <div className="block space-y-1">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">指派课程</span>
                        <HandoverSelect
                          value={newCourseId}
                          options={trainingCourses.map((c) => ({
                            value: c.id,
                            label: `[${c.stageTag}] ${c.title}`
                          }))}
                          onChange={setNewCourseId}
                        />
                      </div>

                      <div className="block space-y-1">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">要求完成日期</span>
                        <HandoverDatePicker
                          format="iso"
                          placeholder="选择要求完成日期"
                          value={newDueDate}
                          onChange={setNewDueDate}
                        />
                      </div>

                      <Button type="submit" className="w-full">
                        确认下发培训任务
                      </Button>
                    </form>
                  </section>
                </div>
              ) : null}

              {/* Tab 3: 在线学习与考试端 */}
              {tab === 'learn' ? (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                  <section className="min-frosted-card p-6">
                    <div className="space-y-2.5">
                      <div className="block space-y-1">
                        <span className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">当前学习任务</span>
                        <HandoverSelect
                          value={activeTask?.id ?? ''}
                          options={assignments.map((a) => ({
                            value: a.id,
                            label: `${a.storeName} · ${a.traineeName} - ${a.courseTitle}`
                          }))}
                          onChange={(val) => {
                            const found = assignments.find((a) => a.id === val)
                            if (found) openTaskInLearner(found)
                          }}
                        />
                      </div>

                      {activeTask ? (
                        <div className="min-pod p-3 text-[12px]">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[var(--min-ink)]">
                              完成度：{activeTask.progressPct}%
                            </span>
                            <Badge variant={taskStatusBadge(activeTask.status).variant}>
                              {taskStatusBadge(activeTask.status).label}
                            </Badge>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">SOP 章节目录</div>
                      {activeCourse?.chapters.map((ch) => {
                        const done = activeTask?.completedChapterIds.includes(ch.id)
                        const isCurrent = !quizOpen && currentChapter?.id === ch.id
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              setQuizOpen(false)
                              setActiveChapterId(ch.id)
                            }}
                            className={`min-pod flex w-full items-center justify-between p-3 text-left text-[12px] transition-all ${
                              isCurrent ? 'font-semibold ring-2 ring-[var(--min-black)]' : 'hover:opacity-90'
                            }`}
                          >
                            <span className="pr-2 text-[var(--min-ink)]">{ch.title}</span>
                            {done ? (
                              <Badge variant="mint">已打卡</Badge>
                            ) : (
                              <span className="shrink-0 text-[var(--min-ink-3)]">{ch.durationMin}m</span>
                            )}
                          </button>
                        )
                      })}

                      <Button
                        className="mt-3 w-full"
                        variant={quizOpen ? 'default' : 'outline'}
                        onClick={() => setQuizOpen(true)}
                      >
                        <Ico name="trophy" size={14} />
                        进入在线认证考试（{activeCourse?.questions.length ?? 0} 题）
                      </Button>
                    </div>
                  </section>

                  <section className="min-frosted-card p-6 lg:col-span-2">
                    {!quizOpen && currentChapter && activeCourse ? (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--min-frosted-border)] pb-3">
                          <div>
                            <div className="text-[11.5px] text-[var(--min-ink-3)]">{activeCourse.title}</div>
                            <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{currentChapter.title}</h2>
                          </div>
                          <Badge variant={activeCourse.format === 'video' ? 'lavender' : 'mint'}>
                            {activeCourse.format === 'video' ? '视频实操课' : '标准图文 SOP'}
                          </Badge>
                        </div>

                        {activeCourse.format === 'video' ? (
                          <div className="min-pod flex h-48 flex-col items-center justify-center text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--min-black)] text-[var(--min-black-ink)]">
                              <Ico name="play" size={20} />
                            </div>
                            <div className="mt-2.5 text-[13.5px] font-semibold text-[var(--min-ink)]">
                              {currentChapter.title}
                            </div>
                            <div className="mt-1 text-[11.5px] text-[var(--min-ink-3)]">
                              标准实操演示视频播放器占位（{currentChapter.durationMin} 分钟）
                            </div>
                          </div>
                        ) : null}

                        <div className="min-pod p-4 text-[13.5px] leading-relaxed text-[var(--min-ink)]">
                          {currentChapter.content}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--min-frosted-border)] pt-4">
                          <span className="text-[11.5px] text-[var(--min-ink-3)]">
                            学习完毕请点击右侧打卡，全部章节完成后即可参加认证考试
                          </span>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" onClick={handleCompleteChapter}>
                              <Ico name="check" size={14} />
                              打卡完成本节
                            </Button>
                            <Button size="sm" onClick={() => setQuizOpen(true)}>
                              立即参加考试
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : activeCourse ? (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--min-frosted-border)] pb-3">
                          <div>
                            <div className="text-[11.5px] text-[var(--min-ink-3)]">在线认证考核</div>
                            <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{activeCourse.title}</h2>
                          </div>
                          <Badge variant="sky">及格线：{activeCourse.passScore} 分</Badge>
                        </div>

                        {lastExamResult && lastExamResult.taskId === activeTask?.id ? (
                          <div className="min-pod p-4">
                            <div className="flex items-center justify-between">
                              <span className="text-[15px] font-bold text-[var(--min-ink)]">
                                本次考试得分：{lastExamResult.score} 分
                              </span>
                              <Badge variant={lastExamResult.passed ? 'mint' : 'sakura'}>
                                {lastExamResult.passed ? '认证通过' : '未达及格线'}
                              </Badge>
                            </div>
                          </div>
                        ) : null}

                        <div className="space-y-3">
                          {activeCourse.questions.map((q, qIdx) => {
                            const picked = answers[q.id]
                            const showExplain =
                              lastExamResult && lastExamResult.taskId === activeTask?.id
                            return (
                              <div key={q.id} className="min-pod p-4">
                                <div className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                                  {qIdx + 1}. {q.prompt}
                                </div>
                                <div className="mt-3 space-y-2">
                                  {q.options.map((opt, optIdx) => {
                                    const selected = picked === optIdx
                                    return (
                                      <label
                                        key={opt}
                                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-[12px] transition-colors ${
                                          selected
                                            ? 'border-[var(--min-black)] bg-[var(--min-pod-soft)] font-semibold text-[var(--min-ink)]'
                                            : 'border-[var(--line)] text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]'
                                        }`}
                                      >
                                        <input
                                          type="radio"
                                          name={q.id}
                                          checked={selected}
                                          onChange={() =>
                                            setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                          }
                                        />
                                        <span>{opt}</span>
                                      </label>
                                    )
                                  })}
                                </div>
                                {showExplain ? (
                                  <div className="mt-2.5 text-[11.5px] text-[var(--min-ink-2)]">
                                    解析：{q.explanation}
                                  </div>
                                ) : null}
                              </div>
                            )
                          })}
                        </div>

                        <div className="flex justify-end gap-2 border-t border-[var(--min-frosted-border)] pt-4">
                          <Button variant="outline" onClick={() => setQuizOpen(false)}>
                            返回 SOP 学习
                          </Button>
                          <Button onClick={handleSubmitQuiz}>提交答卷并判分</Button>
                        </div>
                      </div>
                    ) : null}
                  </section>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  )
}

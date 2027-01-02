import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { flushCloudSyncNow } from '@/api/cloud-sync'
import { HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { StaffEditModal } from '@/components/StaffEditModal'
import ExamBankManagePanel from '@/components/training/ExamBankManagePanel'
import { StaffCardComplianceFooter } from '@/components/training/StaffCardComplianceFooter'
import VideoQuizEditorModal from '@/components/training/VideoQuizEditorModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useCourseManageStore } from '@/data/course-manage'
import { formatDateISO, usePeixunGanttStore } from '@/data/peixun-gantt'
import { getVideoQuizQuestions, useTrainingExamStore } from '@/data/training-exam'
import {
  COMPANY_STAFF_STORE_ID,
  deleteStoreStaffAccount,
  getDefaultStaffPassword,
  openStoreStaffAccount,
  setStoreStaffRole,
  setStoreStaffSopAccess,
  setStoreStaffStatus,
  useInspectionTrainingStore
} from '@/data/inspection-training'
import {
  canReviewHealthCert,
  resolveStaffResignReport,
  useStaffHealthCompliance
} from '@/data/staff-health-cert'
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
import type { StoreStaffAccount } from '@/types/domain'

type MainSection = 'roles' | 'training'
type TrainingTab = 'courses' | 'exam'
type StaffFilterStatus = 'all' | StoreStaffAccount['status']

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

  const { staffAccounts } = useInspectionTrainingStore()
  const healthState = useStaffHealthCompliance()
  const canReviewCert = canReviewHealthCert(session)
  const reviewerShortName = session?.displayName || session?.username || '总部人员'
  const stores = useStoresStore()
  const ganttItems = usePeixunGanttStore()

  const [section, setSection] = useState<MainSection>('roles')

  /* ---------------- 角色维护状态 ---------------- */
  const [staffKeyword, setStaffKeyword] = useState('')
  const [staffStatusFilter, setStaffStatusFilter] = useState<StaffFilterStatus>('all')
  const [staffStoreFilter, setStaffStoreFilter] = useState<string>('all')
  const [staffVisibleCount, setStaffVisibleCount] = useState(30)
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null)
  const editingStaff = useMemo(
    () => (editingStaffId ? staffAccounts.find((s) => s.id === editingStaffId) ?? null : null),
    [editingStaffId, staffAccounts]
  )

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

  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const lastDayStoreCount = useMemo(() => {
    const names = new Set<string>()
    for (const item of ganttItems) {
      if (!item.completed && item.endDate === todayIso && item.storeName.trim()) {
        names.add(item.storeName.trim())
      }
    }
    return names.size
  }, [ganttItems, todayIso])

  const newTierCourses = useCourseManageStore('new_tier')
  const oldTierCourses = useCourseManageStore('old_tier')
  const examStore = useTrainingExamStore()
  const [editingVideoQuiz, setEditingVideoQuiz] = useState<{
    itemId: string
    title: string
  } | null>(null)

  const videoGroups = useMemo(() => {
    const collect = (
      editionLabel: string,
      courses: typeof newTierCourses.courses
    ) =>
      courses.flatMap((course) => {
        if (course.attachments && course.attachments.length > 0) {
          return course.attachments
            .filter((att) => att.type === 'video' || Boolean(att.videoName || att.videoUrl))
            .map((att) => {
              const isBoundDoc = att.type !== 'video'
              const videoTitle = isBoundDoc ? att.videoName || att.name : att.name
              return {
                id: att.id,
                editionLabel,
                courseTitle: course.title,
                videoTitle,
                docName: isBoundDoc ? att.name : undefined,
                durationLabel: att.videoDuration || att.durationOrPages || att.sizeLabel,
                hasCustomQuiz: Boolean(examStore.videoQuizMap[att.id]?.length),
                questions: getVideoQuizQuestions(att.id, videoTitle)
              }
            })
        }
        if (course.type === 'video' && course.fileSizeLabel !== '待上传') {
          return [
            {
              id: course.id,
              editionLabel,
              courseTitle: course.title,
              videoTitle: course.fileName || course.title,
              docName: undefined,
              durationLabel: course.durationOrPages || course.fileSizeLabel,
              hasCustomQuiz: Boolean(examStore.videoQuizMap[course.id]?.length),
              questions: getVideoQuizQuestions(course.id, course.fileName || course.title)
            }
          ]
        }
        return []
      })

    return [
      ...collect('新版菜单组', newTierCourses.courses),
      ...collect('旧版菜单组', oldTierCourses.courses)
    ]
  }, [newTierCourses.courses, oldTierCourses.courses, examStore.videoQuizMap])

  const trainingStats = useMemo(() => {
    const totalVideos = videoGroups.length
    const courseCount = new Set(videoGroups.map((v) => v.courseTitle)).size
    const passedSubs = examStore.submissions.filter((s) => s.passed).length
    const cheatedSubs = examStore.submissions.filter((s) => s.status === 'cheated').length
    return {
      courseCount,
      totalVideos,
      questionCount: examStore.questions.length,
      examCount: examStore.assignments.length,
      totalSubs: examStore.submissions.length,
      passedSubs,
      cheatedSubs,
      lastDayStoreCount
    }
  }, [videoGroups, examStore.questions.length, examStore.assignments.length, examStore.submissions, lastDayStoreCount])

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
      setEditingStaffId(null)
      toast(`已删除门店员工账号「${staff.name}」`, 'info')
    }
  }

  function handleChangeStaffRole(
    staff: StoreStaffAccount,
    nextRole: StoreStaffAccount['role']
  ): void {
    if (!canHqManage) {
      toast('仅总部管理员可调整门店员工职位', 'warning')
      return
    }
    if (nextRole === staff.role) return
    setStoreStaffRole(staff.id, nextRole, operatorName)
    void flushCloudSyncNow()
    toast(`已将「${staff.name}」职位调整为「${nextRole}」`, 'success')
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

              <div className="mt-4 space-y-2.5">
                {filteredStaff.length === 0 ? (
                  <div className="min-pod p-6 text-center text-[12.5px] text-[var(--min-ink-3)]">
                    暂无匹配的门店员工记录，可在右侧录入手机号直接开通
                  </div>
                ) : (
                  <>
                    {filteredStaff.slice(0, staffVisibleCount).map((staff) => {
                      const stBadge = staffStatusBadge(staff.status)
                      return (
                        <div key={staff.id} className="min-pod px-4 py-3">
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

                          <div className="flex shrink-0 items-center">
                            <button
                              type="button"
                              className="min-pill-btn inline-flex items-center gap-1.5"
                              onClick={() => setEditingStaffId(staff.id)}
                            >
                              <Ico name="sliders" size={12} />
                              编辑
                            </button>
                          </div>
                        </div>

                        {staff.storeId !== COMPANY_STAFF_STORE_ID ? (
                          <StaffCardComplianceFooter
                            staff={staff}
                            healthState={healthState}
                            canReview={canReviewCert}
                            reviewerName={reviewerShortName}
                            onDisableStaff={(target, resignReportId) => {
                              setStoreStaffStatus(target.id, 'disabled')
                              resolveStaffResignReport({
                                reportId: resignReportId,
                                resolution: 'disabled',
                                handledBy: reviewerShortName
                              })
                              void flushCloudSyncNow()
                              toast(`已关闭「${target.name}」账号权限`, 'success')
                            }}
                            onDeleteStaff={(target, resignReportId) => {
                              deleteStoreStaffAccount(target.id)
                              resolveStaffResignReport({
                                reportId: resignReportId,
                                resolution: 'deleted',
                                handledBy: reviewerShortName
                              })
                              void flushCloudSyncNow()
                              toast(`已删除离职员工「${target.name}」账号`, 'success')
                            }}
                          />
                        ) : null}
                        </div>
                      )
                    })}
                    {filteredStaff.length > staffVisibleCount ? (
                      <button
                        type="button"
                        onClick={() => setStaffVisibleCount((n) => n + 30)}
                        className="w-full cursor-pointer rounded-xl bg-[var(--neutral-3)]/65 py-2.5 text-[12.5px] font-semibold text-[var(--min-ink-2)] transition hover:text-[var(--min-ink)] active:scale-[0.99]"
                      >
                        加载更多账号（剩余 {filteredStaff.length - staffVisibleCount} 人）
                      </button>
                    ) : null}
                  </>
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

                <label className="min-pod flex cursor-pointer select-none items-center gap-2.5 p-3 text-[12px] text-[var(--min-ink)]">
                  <input
                    type="checkbox"
                    checked={formCanViewSop}
                    onChange={(e) => setFormCanViewSop(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] transition ${
                      formCanViewSop
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--neutral-3)] ring-1 ring-[var(--neutral-7)]'
                    }`}
                  >
                    {formCanViewSop ? <Ico name="check" size={11} /> : null}
                  </span>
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
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                随堂测验视频课
              </span>
              <div className="mt-2.5 flex items-baseline gap-2">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.totalVideos}
                </b>
                <span className="text-[12px] tabular-nums text-[var(--min-ink-3)]">
                  节 · {trainingStats.courseCount} 组课程
                </span>
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                今日培训最后一天
              </span>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.lastDayStoreCount}
                </b>
                <span className="text-[12px] text-[var(--min-ink-3)]">家门店待考</span>
              </div>
            </div>

            <div className="min-pod p-5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                公共题库题目
              </span>
              <div className="mt-2.5 flex items-baseline gap-2">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.questionCount}
                </b>
                <span className="text-[12px] text-[var(--min-ink-3)]">道日常/考试题</span>
              </div>
            </div>

            <div className="min-pod p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--min-ink-3)]">
                  已下发结业考试
                </span>
                {trainingStats.cheatedSubs > 0 ? (
                  <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                    切屏失败 {trainingStats.cheatedSubs}
                  </span>
                ) : null}
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <b className="text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--min-ink)]">
                  {trainingStats.examCount}
                </b>
                <span className="text-[12px] tabular-nums text-[var(--min-ink-3)]">
                  场 · 通过 {trainingStats.passedSubs}/{trainingStats.totalSubs}
                </span>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {(
              [
                { key: 'courses', label: `视频随堂 5 题 (${trainingStats.totalVideos})`, icon: 'book' },
                { key: 'exam', label: `下发结业考试与题库 (${trainingStats.examCount})`, icon: 'shield' }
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

            <>
              {/* Tab 1: 按每组真实视频同步展示的随堂 5 题配置 */}
              {tab === 'courses' ? (
                videoGroups.length === 0 ? (
                  <section className="min-frosted-card p-10 text-center">
                    <p className="text-[14px] font-semibold text-[var(--min-ink)]">
                      暂未检测到已上传的视频组
                    </p>
                    <p className="mt-1.5 text-[12px] text-[var(--min-ink-3)]">
                      请先在「课程设置」中上传视频或为文档绑定视频，系统会自动同步到此处配置 5 道随堂题
                    </p>
                  </section>
                ) : (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {videoGroups.map((group) => (
                      <section
                        key={group.id}
                        className="min-frosted-card flex flex-col justify-between p-6"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="sky">{group.editionLabel}</Badge>
                              <Badge variant="default">{group.courseTitle}</Badge>
                              <Badge variant={group.hasCustomQuiz ? 'mint' : 'lavender'}>
                                {group.hasCustomQuiz ? '已自定义 5 题' : '默认 5 题'}
                              </Badge>
                            </div>
                            <span className="text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                              {group.durationLabel}
                            </span>
                          </div>

                          <h3 className="mt-3 text-[15.5px] font-bold text-[var(--min-ink)]">
                            {group.videoTitle}
                          </h3>
                          {group.docName ? (
                            <p className="mt-1 text-[12px] text-[var(--min-ink-2)]">
                              配套文档：{group.docName}
                            </p>
                          ) : null}

                          <div className="min-pod mt-3.5 space-y-1.5 p-3.5 text-[12px]">
                            <div className="font-semibold text-[var(--min-ink)]">
                              视频结束后强制弹出（{group.questions.length} 道对错题）：
                            </div>
                            {group.questions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="flex items-start justify-between gap-2 text-[11.5px] text-[var(--min-ink-2)]"
                              >
                                <span className="line-clamp-1">
                                  {qIdx + 1}. {q.prompt}
                                </span>
                                <span className="shrink-0 font-semibold text-[var(--primary)]">
                                  {q.options[q.correctIndex]}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[var(--min-frosted-border)] pt-3.5 text-[12px]">
                          <span className="text-[var(--min-ink-3)]">
                            首次播完必答 · 答完通关后可看其他内容
                          </span>
                          <button
                            type="button"
                            className="min-pill-btn"
                            onClick={() =>
                              setEditingVideoQuiz({
                                itemId: group.id,
                                title: group.videoTitle
                              })
                            }
                          >
                            设置 5 道题
                          </button>
                        </div>
                      </section>
                    ))}
                  </div>
                )
              ) : null}

              {/* Tab 2: 结业考试下发与题库管理 */}
              {tab === 'exam' ? (
                <section className="min-frosted-card p-6">
                  <ExamBankManagePanel />
                </section>
              ) : null}

            </>
        </>
      )}

      <StaffEditModal
        staff={editingStaff}
        canHqManage={canHqManage}
        onClose={() => setEditingStaffId(null)}
        onChangeRole={handleChangeStaffRole}
        onActivate={handleActivateStaff}
        onToggleSop={handleToggleSopAccess}
        onToggleStatus={handleToggleStaffStatus}
        onDelete={handleConfirmDeleteStaff}
      />

      {editingVideoQuiz ? (
        <VideoQuizEditorModal
          key={editingVideoQuiz.itemId}
          open
          itemId={editingVideoQuiz.itemId}
          videoTitle={editingVideoQuiz.title}
          onClose={() => setEditingVideoQuiz(null)}
        />
      ) : null}
    </div>
  )
}

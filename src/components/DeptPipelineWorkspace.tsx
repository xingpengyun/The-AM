import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import AmapLocationPicker, { type PickedLocation } from '@/components/AmapLocationPicker'
import CustomerDetailModal from '@/components/CustomerDetailModal'
import LocationReviewModal from '@/components/LocationReviewModal'
import StoreImportModal from '@/components/StoreImportModal'
import {
  HandoverDatePicker,
  HandoverDateRangePicker,
  HandoverRegionPicker,
  HandoverSelect
} from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import LeadAssignModal from '@/components/LeadAssignModal'
import TaskLockedNotice from '@/components/TaskLockedNotice'
import { Tooltip } from '@/components/ui/tooltip'
import { toast } from '@/lib/toast'
import type { CustomerCase, CustomerStepData } from '@/data/customer-pipeline'
import {
  createEmptyHandoverValues,
  formatHandoverValue,
  L9A_HANDOVER_SECTIONS
} from '@/data/handover-form'
import { openOrDownloadDrawingFile, saveDrawingFile } from '@/data/drawing-files'
import {
  addLocationReview,
  removeLocationReview,
  useLocationReviews
} from '@/data/location-reviews'
import { pushLeadAssignNotification } from '@/data/notifications'
import { displayStageOf, formatStageLabel } from '@/data/org'
import { staffRoster } from '@/data/staff'
import { useStoresStore } from '@/data/stores'
import { canAccessTask, getSession, isAdminOnlyTask, isAnyAdmin, listAccounts } from '@/utils/auth'
import type { StandardTask } from '@/types/domain'

const inputCls =
  'h-9 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 text-[13px] text-[var(--min-ink)] outline-none transition placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)]'

const areaCls =
  'min-h-[82px] w-full resize-y rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 py-2 text-[13px] leading-relaxed text-[var(--min-ink)] outline-none transition placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)]'

function fieldPlaceholders(task: StandardTask): { a: string; b: string; c: string } {
  if (task.code === 'L1') {
    return {
      a: '字段 A（例如：客户姓名 / 线索标识）',
      b: '字段 B（例如：联系方式 / 渠道来源）',
      c: '字段 C（例如：意向城市 / 预算概况）'
    }
  }
  if (task.code === 'L2') {
    return {
      a: '字段 A（例如：二次通话沟通要点）',
      b: '字段 B（例如：需求澄清内容）',
      c: '字段 C（例如：初步意向结论）'
    }
  }
  if (task.code === 'L3') {
    return {
      a: '字段 A（例如：意向评级 A / B / C）',
      b: '字段 B（例如：评级依据说明）',
      c: '字段 C（例如：后续跟进计划）'
    }
  }
  return {
    a: `字段 A（${task.code} 关键信息）`,
    b: `字段 B（${task.code} 核对内容）`,
    c: `字段 C（${task.code} 结论摘要）`
  }
}

export interface DeptPipelineFormProps {
  tasks: StandardTask[]
  allDeptTasks?: StandardTask[]
  activeTask: StandardTask
  activeCase: CustomerCase | null
  headerRight?: ReactNode
  onSelectTask: (taskId: string) => void
  onClearActiveCase?: () => void
  onSaveStep: (data: CustomerStepData, advanceToNext: boolean) => void
}

export function DeptPipelineForm({
  tasks,
  allDeptTasks,
  activeTask,
  activeCase,
  headerRight,
  onSelectTask,
  onClearActiveCase,
  onSaveStep
}: DeptPipelineFormProps) {
  const [fieldA, setFieldA] = useState('')
  const [fieldB, setFieldB] = useState('')
  const [fieldC, setFieldC] = useState('')
  const [fieldNote, setFieldNote] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const currentFillerName = (getSession()?.displayName || getSession()?.username || '').trim()
  const [handoverValues, setHandoverValues] = useState<Record<string, string>>(() =>
    createEmptyHandoverValues(currentFillerName)
  )
  const [drawingValues, setDrawingValues] = useState({
    storeName: '',
    constructionFile: '',
    floorplanFile: '',
    renderingFile: '',
    renderingLink: '',
    drawingDate: ''
  })

  const isLeadRegistration = activeTask.dept === 'zhaoshang' && activeTask.code === 'L1'
  const isLocationRecommend = activeTask.id === 'zhaoshang:s3:L10'
  const isHandover = activeTask.id === 'zhaoshang:s4:L9a'
  const isDrawingHandoff = activeTask.id === 'yingjian:s5:4'

  const [pickedLocation, setPickedLocation] = useState<PickedLocation | null>(null)
  const [locationSupervisor, setLocationSupervisor] = useState('')
  const [locationRemark, setLocationRemark] = useState('')
  const activeTaskAllowed = canAccessTask(activeTask.id, activeTask.dept)
  const activeTaskIndex = tasks.findIndex((t) => t.id === activeTask.id)
  const nextTask =
    activeTaskIndex >= 0 && activeTaskIndex < tasks.length - 1 ? tasks[activeTaskIndex + 1] : null
  const nextTaskAllowed = nextTask ? canAccessTask(nextTask.id, nextTask.dept) : false

  const authorizedDeptTasks = useMemo(() => {
    const source = allDeptTasks ?? tasks
    return source.filter((t) => canAccessTask(t.id, t.dept))
  }, [allDeptTasks, tasks])

  const allStores = useStoresStore()
  const preparingStoreNames = useMemo(() => {
    const names = new Set<string>()
    for (const s of allStores) {
      if (s.status === '筹备中' && s.name.trim()) {
        names.add(s.name.trim())
      }
    }
    return Array.from(names)
  }, [allStores])

  const supervisorOptions = useMemo(() => {
    const names = new Set<string>()
    for (const st of staffRoster) {
      if (
        st.dept === 'quyu' &&
        (st.position.includes('主管') || st.position.includes('区域管理')) &&
        st.name.trim()
      ) {
        names.add(st.name.trim())
      }
    }
    try {
      for (const acc of listAccounts()) {
        if (acc.permission !== 'active') continue
        const isQuyuMember = acc.department === 'quyu' || acc.departments?.includes('quyu')
        const isRegionalManager =
          acc.role === 'region_admin' || acc.quyuRole === 'regional_manager'
        if (isQuyuMember && isRegionalManager) {
          const name = (acc.displayName || acc.username).trim()
          if (name) names.add(name)
        }
      }
    } catch {
      /* 忽略读取异常 */
    }
    return Array.from(names)
  }, [activeTask.id])

  const designerOptions = useMemo(() => {
    try {
      const names = new Set<string>()
      for (const acc of listAccounts()) {
        if (acc.permission !== 'active') continue
        if (acc.department === 'yingjian' || acc.departments?.includes('yingjian')) {
          const name = (acc.displayName || acc.username).trim()
          if (name) names.add(name)
        }
      }
      return Array.from(names)
    } catch {
      return []
    }
  }, [activeTask.id])

  useEffect(() => {
    setPhoneError('')
    setAssignModalOpen(false)
    /* L1 为初始新建登记入口，始终保持空白，不回填已有客户 */
    if (!activeTaskAllowed || isLeadRegistration) {
      setFieldA('')
      setFieldB('')
      setFieldC('')
      setFieldNote('')
      setHandoverValues(createEmptyHandoverValues(currentFillerName))
      setDrawingValues({
        storeName: '',
        constructionFile: '',
        floorplanFile: '',
        renderingFile: '',
        renderingLink: '',
        drawingDate: ''
      })
      return
    }
    const existing = activeCase?.steps[activeTask.id]
    setFieldA(existing?.a ?? '')
    setFieldB(existing?.b ?? '')
    setFieldC(existing?.c ?? '')
    setFieldNote(existing?.note ?? '')
    const existingExtra = existing?.extra ?? {}
    const mergedRemark = [existingExtra.remark, existingExtra.specialNotes]
      .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
      .join('；')
    setHandoverValues({
      ...createEmptyHandoverValues(currentFillerName),
      ...existingExtra,
      remark: mergedRemark || existingExtra.remark || '',
      bizManager: existingExtra.bizManager || currentFillerName
    })
    const l9aExtra = activeCase?.steps['zhaoshang:s4:L9a']?.extra
    setDrawingValues({
      storeName:
        existing?.extra?.storeName ??
        l9aExtra?.signMall ??
        l9aExtra?.customerName ??
        activeCase?.title ??
        '',
      constructionFile: existing?.extra?.constructionFile ?? '',
      floorplanFile: existing?.extra?.floorplanFile ?? '',
      renderingFile: existing?.extra?.renderingFile ?? '',
      renderingLink: existing?.extra?.renderingLink ?? '',
      drawingDate: existing?.extra?.drawingDate ?? ''
    })
  }, [activeCase?.id, activeTask.id, activeCase?.updatedAt, activeTaskAllowed, isLeadRegistration])

  function validateLeadPhone(rawPhone: string): boolean {
    const trimmed = rawPhone.trim()
    if (!trimmed) {
      setPhoneError('请输入联系电话')
      toast('请先填写电话登记', 'warning')
      return false
    }
    if (!/^1[3-9]\d{9}$/.test(trimmed) && !/^0\d{2,3}-?\d{7,8}$/.test(trimmed)) {
      setPhoneError('请输入有效的 11 位手机号或固话')
      toast('请输入有效的手机号或固话', 'warning')
      return false
    }
    setPhoneError('')
    return true
  }

  function handleConfirmLeadAssign(assignee: string): void {
    const phone = fieldA.trim()
    const note = fieldNote.trim()
    setAssignModalOpen(false)
    setFieldA('')
    setFieldNote('')
    onSaveStep(
      {
        a: phone,
        b: '',
        c: '',
        note,
        assignee,
        updatedAt: new Date().toISOString()
      },
      true
    )
  }

  function submitStep(advanceToNext: boolean): void {
    if (!activeTaskAllowed) {
      toast('当前账号无该任务节点操作权限', 'warning')
      return
    }
    if (isLocationRecommend) {
      const mallName = (pickedLocation?.mallName ?? '').trim()
      const address = (pickedLocation?.address ?? '').trim()
      const supervisor = locationSupervisor.trim()
      if (!mallName) {
        toast('请先在地图搜索定位或填写商场名称', 'warning')
        return
      }
      if (!supervisor) {
        toast('请选择或填写要提交的区域主管', 'warning')
        return
      }
      const created = addLocationReview({
        mallName,
        address: address || mallName,
        province: pickedLocation?.province ?? '',
        city: pickedLocation?.city ?? '',
        lng: pickedLocation?.lng ?? 102.712251,
        lat: pickedLocation?.lat ?? 25.040609,
        submitter: currentFillerName || '招商专员',
        supervisor,
        remark: locationRemark.trim() || undefined
      })
      pushLeadAssignNotification({
        recipientName: supervisor,
        kind: 'lead_assign',
        targetPath: `/dept/quyu?locationId=${encodeURIComponent(created.id)}`,
        caseId: created.id,
        customerTitle: mallName,
        note: `${currentFillerName || '招商中心'}推荐点位「${mallName}」，请查看位置并留言`,
        assignedBy: currentFillerName || '招商中心',
        dept: 'quyu'
      })
      setPickedLocation(null)
      setLocationRemark('')
      toast(`已将「${mallName}」提交给区域主管 ${supervisor}`, 'success')
      return
    }
    if (isLeadRegistration) {
      if (!validateLeadPhone(fieldA)) return
      setAssignModalOpen(true)
      return
    }
    if (isHandover) {
      const cleaned: Record<string, string> = {}
      for (const [k, v] of Object.entries(handoverValues)) {
        const trimmed = v.trim()
        if (trimmed) cleaned[k] = trimmed
      }
      const customerName = cleaned.customerName ?? ''
      const contact = cleaned.contact ?? ''
      if (!customerName || !contact) {
        toast('请先填写客户姓名与联系方式', 'warning')
        return
      }
      const summaryB = [cleaned.signLevel, cleaned.signRegion, cleaned.signMall]
        .filter(Boolean)
        .join(' · ')
      const summaryC = [
        cleaned.contractAmount ? `签约 ${formatHandoverValue('contractAmount', cleaned.contractAmount)}` : '',
        cleaned.deposit ? `保证金 ${formatHandoverValue('deposit', cleaned.deposit)}` : ''
      ]
        .filter(Boolean)
        .join(' / ')
      if (cleaned.signLevel !== '代理') {
        delete cleaned.rebate
        delete cleaned.quota
      }
      if (currentFillerName) {
        cleaned.bizManager = currentFillerName
      }
      onSaveStep(
        {
          a: customerName,
          b: summaryB || contact,
          c: summaryC,
          note: cleaned.remark || cleaned.specialNotes || '',
          extra: cleaned,
          updatedAt: new Date().toISOString()
        },
        advanceToNext
      )
      setHandoverValues(createEmptyHandoverValues(currentFillerName))
      return
    }
    if (isDrawingHandoff) {
      const cleaned: Record<string, string> = {}
      for (const [k, v] of Object.entries(drawingValues)) {
        const trimmed = v.trim()
        if (trimmed) cleaned[k] = trimmed
      }
      if (
        !cleaned.constructionFile &&
        !cleaned.floorplanFile &&
        !cleaned.renderingFile &&
        !cleaned.renderingLink &&
        !cleaned.drawingDate
      ) {
        toast('请至少上传一份图纸或填写效果图链接 / 出图时间', 'warning')
        return
      }
      const filesSummary = [
        cleaned.constructionFile ? `施工图:${cleaned.constructionFile}` : '',
        cleaned.floorplanFile ? `平面图:${cleaned.floorplanFile}` : '',
        cleaned.renderingFile ? `效果图:${cleaned.renderingFile}` : ''
      ]
        .filter(Boolean)
        .join(' · ')
      const titleText =
        cleaned.storeName ||
        (cleaned.drawingDate ? `图纸抄送 (${cleaned.drawingDate})` : '图纸抄送')
      onSaveStep(
        {
          a: titleText,
          b: filesSummary || '未上传文件',
          c: [cleaned.drawingDate ? `出图:${cleaned.drawingDate}` : '', cleaned.renderingLink]
            .filter(Boolean)
            .join(' · '),
          note: cleaned.renderingLink ?? '',
          extra: cleaned,
          updatedAt: new Date().toISOString()
        },
        advanceToNext
      )
      setDrawingValues({
        storeName: '',
        constructionFile: '',
        floorplanFile: '',
        renderingFile: '',
        renderingLink: '',
        drawingDate: ''
      })
      return
    }
    const a = fieldA.trim()
    const b = fieldB.trim()
    const c = fieldC.trim()
    const note = fieldNote.trim()
    if (!a && !b && !c && !note) {
      toast('请至少填写一项内容（字段 A / B / C 或备注）', 'warning')
      return
    }
    onSaveStep({ a, b, c, note, updatedAt: new Date().toISOString() }, advanceToNext)
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault()
    submitStep(isLeadRegistration)
  }

  function handleClearForm(): void {
    setFieldA('')
    setFieldB('')
    setFieldC('')
    setFieldNote('')
    setPhoneError('')
    setHandoverValues(createEmptyHandoverValues(currentFillerName))
    setDrawingValues({
      storeName: '',
      constructionFile: '',
      floorplanFile: '',
      renderingFile: '',
      renderingLink: '',
      drawingDate: ''
    })
    setPickedLocation(null)
    setLocationSupervisor('')
    setLocationRemark('')
    onClearActiveCase?.()
    toast('已清空当前编辑内容', 'info')
  }

  const placeholders = fieldPlaceholders(activeTask)
  const st = displayStageOf(activeTask.dept, activeTask.stage)

  return (
    <div className="flex flex-1 flex-col">
      {/* 顶部星点连线进度条：仅多节点阶段显示，无权限节点呈灰色圆点 */}
      {tasks.length > 1 ? (
        <div className="dept-star-track" aria-label="阶段流转进度">
          {tasks.map((t, idx) => {
            const allowed = canAccessTask(t.id, t.dept)
            const isViewing = t.id === activeTask.id
            const hasFilled = allowed && Boolean(activeCase?.steps[t.id])
            const isCaseHere = allowed && activeCase?.currentTaskId === t.id
            const isLit = isViewing || isCaseHere
            const prevPassed = idx > 0 && idx <= activeTaskIndex && allowed
            return (
              <div
                key={t.id}
                className={`dept-star-seg${idx === 0 ? ' is-first' : ''}`}
              >
                {idx > 0 ? (
                  <span
                    className={`dept-star-line${prevPassed ? ' is-lit' : ''}`}
                    aria-hidden="true"
                  />
                ) : null}
                <Tooltip
                  content={
                    allowed
                      ? `${t.code} ${t.name}`
                      : isAdminOnlyTask(t.id)
                        ? `${t.code} ${t.name}（仅管理员可操作）`
                        : `${t.code} ${t.name}（无权限 · 已置灰）`
                  }
                  side="top"
                  delay={80}
                >
                  <button
                    type="button"
                    disabled={!allowed}
                    aria-label={`${t.code} ${t.name}`}
                    className={`dept-star-dot${!allowed ? ' is-locked' : ''}${
                      isLit ? ' is-lit' : hasFilled ? ' is-done' : ''
                    }${isViewing ? ' is-viewing' : ''}`}
                    onClick={() => {
                      if (!allowed) return
                      onSelectTask(t.id)
                    }}
                  />
                </Tooltip>
              </div>
            )
          })}
        </div>
      ) : null}

      {!activeTaskAllowed ? (
        <div
          key={`locked-${activeTask.id}`}
          className="dept-form-stage-enter flex flex-1 flex-col"
        >
          <TaskLockedNotice
            task={activeTask}
            authorizedTasks={authorizedDeptTasks}
            onSelectTask={(target) => onSelectTask(target.id)}
          />
        </div>
      ) : (
        <div
          key={`${activeTask.id}-${activeCase?.id ?? 'new'}`}
          className="dept-form-stage-enter flex flex-1 flex-col"
        >
          <div className="min-bento-head sticky top-0 z-20 flex !flex-col !items-stretch bg-[var(--min-flow-surface,var(--surface))] pt-2 pb-2.5">
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {tasks.length > 1 ? (
                  <span className="min-bento-code font-mono">
                    {activeTask.code}
                  </span>
                ) : null}
                <h2>{activeTask.name}</h2>
                {!isLeadRegistration && activeCase ? (
                  <span className="min-bento-case">
                    <span>当前客户：{activeCase.title}</span>
                    {onClearActiveCase ? (
                      <button
                        type="button"
                        className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full opacity-70 transition hover:bg-black/10 hover:opacity-100"
                        title="退出编辑，切换为新增记录"
                        aria-label="退出编辑，切换为新增记录"
                        onClick={() => {
                          onClearActiveCase()
                          handleClearForm()
                        }}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {isHandover ? (
                  <button
                    type="button"
                    onClick={() => {
                      const samples = [
                        { name: '周明远', region: '云南省 / 昆明市', mall: '南亚风情第壹城', addr: '西山区滇池路569号一楼中庭旁' },
                        { name: '苏晚晴', region: '四川省 / 成都市', mall: '成都万象城', addr: '成华区双庆路8号B1层连廊口' },
                        { name: '陆景行', region: '河南省 / 安阳市', mall: '安阳吾悦广场', addr: '文峰区中华路与海河大道交叉口一楼' },
                        { name: '许嘉禾', region: '湖北省 / 武汉市', mall: '武汉国金天地', addr: '江汉区解放大道690号负一楼' },
                        { name: '顾星辰', region: '浙江省 / 杭州市', mall: '龙湖滨江天街', addr: '滨江区江汉路1515号一楼东侧' }
                      ]
                      const pick = samples[Math.floor(Math.random() * samples.length)]
                      const rand4 = String(Math.floor(1000 + Math.random() * 9000))
                      const today = new Date()
                      const pad = (n: number) => String(n).padStart(2, '0')
                      const signDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
                      const endDate = `${today.getFullYear() + 3}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
                      setHandoverValues((prev) => ({
                        ...prev,
                        customerName: `${pick.name}${rand4.slice(-2)}`,
                        signDate,
                        contact: `138${rand4}${rand4}`,
                        signLevel: '单店',
                        signRegion: pick.region,
                        signMall: pick.mall,
                        email: `test${rand4}@bonbon.cn`,
                        coopTerm: `${signDate} ~ ${endDate}`,
                        managementFee: '30',
                        contractAmount: '5',
                        deposit: '1',
                        trainingDeposit: '0.5',
                        hasIntendedStore: '有',
                        designBy: '公司设计',
                        storeAddress: pick.addr,
                        storeArea: String(65 + (Number(rand4) % 45)),
                        rent: '1.2',
                        bizCircleLevel: 'A级',
                        bizCircleType: '商场店',
                        promoWillingness: '配合',
                        experience: '有',
                        budget: '50万',
                        partnerContact: '无',
                        storeManager: pick.name,
                        customerAge: '32',
                        customerConcerns: '希望尽快出图并安排首批发货',
                        remark: '测试一键生成签约移交单',
                        deliveryInfo: `${pick.region} ${pick.addr}`
                      }))
                      toast('已一键生成测试签约数据（可直接提交测试）', 'success')
                    }}
                    className="rounded-full border border-[var(--min-blue)] bg-[var(--min-blue-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--min-blue-ink)] transition-opacity hover:opacity-85"
                  >
                    ✨ 一键生成测试数据
                  </button>
                ) : null}
                {activeTask.partner && activeTask.partner !== '—' ? (
                  <span className="min-bento-sub m-0 shrink-0 whitespace-nowrap">
                    协同 {activeTask.partner}
                  </span>
                ) : null}
                {headerRight}
              </div>
            </div>
            {(() => {
              const stageLabel = formatStageLabel(st).trim()
              if (!stageLabel || stageLabel === activeTask.name.trim()) return null
              return <p className="min-bento-sub mt-1 mb-0 w-full truncate">{stageLabel}</p>
            })()}
          </div>

          <form className="flex flex-col space-y-4" onSubmit={handleSubmit}>
            {isLocationRecommend ? (
              <div className="space-y-3.5">
                <AmapLocationPicker
                  value={pickedLocation}
                  heightClass="h-[230px]"
                  onChange={(next) => setPickedLocation(next)}
                />

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--min-ink-2)]">
                      商场 / 点位名称 <span className="text-[var(--min-coral-ink)]">*</span>
                    </label>
                    <input
                      type="text"
                      className={inputCls}
                      value={pickedLocation?.mallName ?? ''}
                      placeholder="地图选点自动带出，也可手动输入"
                      onChange={(e) => {
                        const val = e.target.value
                        setPickedLocation((prev) => ({
                          mallName: val,
                          address: prev?.address ?? '',
                          province: prev?.province ?? '',
                          city: prev?.city ?? '',
                          lng: prev?.lng ?? 102.712251,
                          lat: prev?.lat ?? 25.040609
                        }))
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11.5px] font-medium text-[var(--min-ink-2)]">
                      详细地址
                    </label>
                    <input
                      type="text"
                      className={inputCls}
                      value={pickedLocation?.address ?? ''}
                      placeholder="地图定位自动获取地址"
                      onChange={(e) => {
                        const val = e.target.value
                        setPickedLocation((prev) => ({
                          mallName: prev?.mallName ?? '',
                          address: val,
                          province: prev?.province ?? '',
                          city: prev?.city ?? '',
                          lng: prev?.lng ?? 102.712251,
                          lat: prev?.lat ?? 25.040609
                        }))
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[var(--min-ink-2)]">
                    提交给区域主管 <span className="text-[var(--min-coral-ink)]">*</span>
                  </label>
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      className={inputCls}
                      value={locationSupervisor}
                      placeholder="选择或输入区域主管姓名"
                      onChange={(e) => setLocationSupervisor(e.target.value)}
                    />
                    {supervisorOptions.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[var(--min-ink-3)]">区域主管：</span>
                        {supervisorOptions.map((name) => {
                          const active = locationSupervisor === name
                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => setLocationSupervisor(active ? '' : name)}
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                active
                                  ? 'bg-[var(--min-blue)] text-white'
                                  : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-2)] hover:bg-[var(--min-pod)]'
                              }`}
                            >
                              {name}
                            </button>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[var(--min-ink-2)]">
                    补充说明
                  </label>
                  <textarea
                    className={`${areaCls} min-h-[64px]`}
                    value={locationRemark}
                    placeholder="选填，如：商场一楼中庭旁，预计面积 90㎡，月租 1.2 万"
                    onChange={(e) => setLocationRemark(e.target.value)}
                  />
                </div>
              </div>
            ) : isLeadRegistration ? (
              <div className="grid gap-3.5">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    电话登记 <span className="text-[var(--min-coral-ink)]">*</span>
                  </label>
                  <input
                    type="tel"
                    className={inputCls}
                    value={fieldA}
                    placeholder="请输入联系电话（手机号 / 固话）"
                    onChange={(e) => {
                      setFieldA(e.target.value)
                      if (phoneError) setPhoneError('')
                    }}
                  />
                  {phoneError ? (
                    <div className="mt-1 text-[11px] font-medium text-[var(--min-coral-ink)]">
                      {phoneError}
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    线索卡（备注）
                  </label>
                  <textarea
                    className={areaCls}
                    value={fieldNote}
                    placeholder="填写线索卡备注信息（客户诉求、意向城市、来源等）"
                    onChange={(e) => setFieldNote(e.target.value)}
                  />
                </div>
              </div>
            ) : isHandover ? (
              <div className="space-y-4">
                {L9A_HANDOVER_SECTIONS.map((section) => (
                  <div
                    key={section.title}
                    className="rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod-soft)] p-3"
                  >
                    <div className="mb-2.5 text-[11.5px] font-bold tracking-wide text-[var(--min-ink)]">
                      {section.title}
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {section.fields
                        .filter(
                          (field) =>
                            !field.visibleWhen ||
                            handoverValues[field.visibleWhen.key] === field.visibleWhen.equals
                        )
                        .map((field) => {
                          const val = handoverValues[field.key] ?? ''
                          const updateVal = (next: string) => {
                            setHandoverValues((prev) => {
                              const nextState = { ...prev, [field.key]: next }
                              if (field.key === 'signLevel' && next !== '代理') {
                                nextState.rebate = ''
                                nextState.quota = ''
                              }
                              return nextState
                            })
                          }
                          return (
                            <div key={field.key} className={field.span2 ? 'sm:col-span-2' : undefined}>
                              <label className="mb-1 block text-[11.5px] font-medium text-[var(--min-ink-2)]">
                                {field.label}
                                {field.required ? (
                                  <span className="ml-0.5 text-[var(--min-coral-ink)]">*</span>
                                ) : null}
                              </label>
                              {field.kind === 'select' ? (
                                <HandoverSelect
                                  value={val}
                                  options={field.options ?? []}
                                  placeholder="请选择"
                                  onChange={updateVal}
                                />
                              ) : field.kind === 'date' ? (
                                <HandoverDatePicker
                                  value={val}
                                  placeholder={field.placeholder ?? '选择签约日期'}
                                  onChange={updateVal}
                                />
                              ) : field.kind === 'daterange' ? (
                                <HandoverDateRangePicker
                                  value={val}
                                  placeholder={field.placeholder ?? '选择合作起止日期范围'}
                                  onChange={updateVal}
                                />
                              ) : field.kind === 'region' ? (
                                <HandoverRegionPicker
                                  value={val}
                                  placeholder={field.placeholder ?? '请选择签约省市地区'}
                                  onChange={updateVal}
                                />
                              ) : field.kind === 'designer' ? (
                                <div className="space-y-1.5">
                                  <input
                                    type="text"
                                    className={inputCls}
                                    value={val}
                                    placeholder={field.placeholder}
                                    onChange={(e) => updateVal(e.target.value)}
                                  />
                                  {designerOptions.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] text-[var(--min-ink-3)]">
                                        营建空间设计部：
                                      </span>
                                      {designerOptions.map((name) => {
                                        const active = val === name
                                        return (
                                          <button
                                            key={name}
                                            type="button"
                                            onClick={() => updateVal(active ? '' : name)}
                                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                              active
                                                ? 'bg-[var(--min-blue)] text-white'
                                                : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]'
                                            }`}
                                          >
                                            {name}
                                          </button>
                                        )
                                      })}
                                    </div>
                                  ) : null}
                                </div>
                              ) : field.kind === 'textarea' ? (
                              <textarea
                                className={`${areaCls} min-h-[62px]`}
                                value={val}
                                placeholder={field.placeholder}
                                onChange={(e) => updateVal(e.target.value)}
                              />
                            ) : field.unit ? (
                              <div className="flex h-9 w-full items-center overflow-hidden rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] transition focus-within:border-[var(--min-ink)] focus-within:shadow-[0_0_0_3px_var(--min-neutral-soft)]">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)]"
                                  value={val}
                                  placeholder={field.placeholder}
                                  onChange={(e) => {
                                    const numeric = e.target.value
                                      .replace(/[^\d.]/g, '')
                                      .replace(/(\..*)\./g, '$1')
                                    updateVal(numeric)
                                  }}
                                />
                                <span className="flex h-full shrink-0 items-center border-l border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-2.5 text-[11.5px] font-medium text-[var(--min-ink-2)] select-none">
                                  {field.unit}
                                </span>
                              </div>
                            ) : (
                              <input
                                type="text"
                                readOnly={field.readOnly}
                                className={
                                  field.readOnly
                                    ? `${inputCls} cursor-default bg-[var(--min-pod-soft)] text-[var(--min-ink-2)]`
                                    : inputCls
                                }
                                value={val}
                                placeholder={field.placeholder}
                                onChange={(e) => {
                                  if (!field.readOnly) updateVal(e.target.value)
                                }}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : isDrawingHandoff ? (
              <div className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    筹备中门店
                  </label>
                  <HandoverSelect
                    value={drawingValues.storeName}
                    options={preparingStoreNames}
                    placeholder={
                      preparingStoreNames.length > 0
                        ? '请选择全门店管理中“筹备中”的门店'
                        : '全门店管理暂无“筹备中”门店'
                    }
                    onChange={(next) =>
                      setDrawingValues((prev) => ({ ...prev, storeName: next }))
                    }
                  />
                  {preparingStoreNames.length === 0 ? (
                    <p className="mt-1 text-[11px] text-[var(--min-ink-3)]">
                      请先在「全门店管理」中录入或将门店状态设为“筹备中”
                    </p>
                  ) : null}
                </div>

                {(
                  [
                    { key: 'constructionFile', label: '上传施工图' },
                    { key: 'floorplanFile', label: '上传平面图' },
                    { key: 'renderingFile', label: '上传效果图' }
                  ] as const
                ).map((item) => {
                  const fileVal = drawingValues[item.key]
                  return (
                    <div key={item.key}>
                      <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                        {item.label}
                      </label>
                      <div className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--min-pod-soft)] px-3 py-2">
                        <label className="min-pill-btn cursor-pointer px-3 py-1 text-[11.5px]">
                          <Ico name="download" size={12} />
                          <span>{fileVal ? '重新选择' : '选择文件'}</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (!file) return
                              void saveDrawingFile(file)
                              setDrawingValues((prev) => ({
                                ...prev,
                                [item.key]: file.name
                              }))
                              e.target.value = ''
                            }}
                          />
                        </label>
                        <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--min-ink-2)]">
                          {fileVal || `暂未选择${item.label.replace('上传', '')}文件`}
                        </span>
                        {fileVal ? (
                          <>
                            <button
                              type="button"
                              className="shrink-0 rounded-md bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)] transition hover:opacity-85"
                              onClick={async () => {
                                const ok = await openOrDownloadDrawingFile(fileVal)
                                if (!ok) {
                                  toast('该图纸为升级前仅记录文件名的旧数据，请点击「重新选择」上传一次即可打开', 'warning')
                                }
                              }}
                            >
                              打开
                            </button>
                            <button
                              type="button"
                              className="text-[12px] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
                              aria-label={`清除${item.label}`}
                              onClick={() =>
                                setDrawingValues((prev) => ({ ...prev, [item.key]: '' }))
                              }
                            >
                              ×
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  )
                })}

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    效果图链接
                  </label>
                  <textarea
                    className={`${areaCls} min-h-[72px]`}
                    value={drawingValues.renderingLink}
                    placeholder="请粘贴效果图网盘链接或在线预览地址"
                    onChange={(e) =>
                      setDrawingValues((prev) => ({ ...prev, renderingLink: e.target.value }))
                    }
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    出图时间
                  </label>
                  <HandoverDatePicker
                    value={drawingValues.drawingDate}
                    placeholder="选择出图日期"
                    onChange={(next) =>
                      setDrawingValues((prev) => ({ ...prev, drawingDate: next }))
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    字段 A
                  </label>
                  <input
                    className={inputCls}
                    value={fieldA}
                    placeholder={placeholders.a}
                    onChange={(e) => setFieldA(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    字段 B
                  </label>
                  <input
                    className={inputCls}
                    value={fieldB}
                    placeholder={placeholders.b}
                    onChange={(e) => setFieldB(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    字段 C
                  </label>
                  <input
                    className={inputCls}
                    value={fieldC}
                    placeholder={placeholders.c}
                    onChange={(e) => setFieldC(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-[12px] font-semibold text-[var(--min-ink-2)]">
                    沟通 / 补充备注
                  </label>
                  <textarea
                    className={areaCls}
                    value={fieldNote}
                    placeholder="记录沟通要点、待确认事项或跟进备注（选填）"
                    onChange={(e) => setFieldNote(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--min-frosted-border)] pt-4">
              {isLocationRecommend ? (
                <button type="submit" className="min-pill-btn is-primary">
                  <Ico name="check" size={14} />
                  <span>提交给区域主管</span>
                </button>
              ) : isLeadRegistration ? (
                <button type="submit" className="min-pill-btn is-primary">
                  <Ico name="check" size={14} />
                  <span>提交</span>
                </button>
              ) : (
                <>
                  <button type="submit" className="min-pill-btn is-primary">
                    {activeCase ? '保存修改' : '保存记录'}
                  </button>
                  {nextTask ? (
                    <button
                      type="button"
                      className="min-pill-btn"
                      onClick={() => submitStep(true)}
                    >
                      {nextTaskAllowed
                        ? `保存并去往 ${nextTask.code} →`
                        : `保存并移交 ${nextTask.code} →`}
                    </button>
                  ) : null}
                </>
              )}
              <button
                type="button"
                className="min-pill-btn ml-auto"
                onClick={handleClearForm}
              >
                <Ico name="refresh" size={13} />
                <span>一键清空</span>
              </button>
            </div>
          </form>

          {isLeadRegistration ? (
            <LeadAssignModal
              open={assignModalOpen}
              phone={fieldA.trim()}
              cardNote={fieldNote.trim()}
              onClose={() => setAssignModalOpen(false)}
              onConfirm={handleConfirmLeadAssign}
            />
          ) : null}
        </div>
      )}
    </div>
  )
}

export interface DeptPipelineRecordsProps {
  tasks: StandardTask[]
  allDeptTasks?: StandardTask[]
  activeTask: StandardTask
  cases: CustomerCase[]
  activeCaseId: string | null
  highlightedCaseId?: string | null
  onReturnCurrentStage: (item: CustomerCase) => void
  onAdvanceCase: (item: CustomerCase) => void
  onDeleteCase: (item: CustomerCase) => void
  onSubmitForReview?: (item: CustomerCase) => void
  onHandoverToKefu?: (item: CustomerCase) => void
  onRejectHandover?: (item: CustomerCase, reason: string) => void
  onPushDrawingToKefu?: (item: CustomerCase) => void
}

export function DeptPipelineRecords({
  tasks,
  allDeptTasks,
  activeTask,
  cases,
  activeCaseId,
  highlightedCaseId,
  onReturnCurrentStage,
  onAdvanceCase,
  onDeleteCase,
  onSubmitForReview,
  onHandoverToKefu,
  onRejectHandover,
  onPushDrawingToKefu
}: DeptPipelineRecordsProps) {
  const session = getSession()
  const isLeader = isAnyAdmin(session)
  const stores = useStoresStore()
  const locationReviews = useLocationReviews()
  const [showAll, setShowAll] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [detailCaseId, setDetailCaseId] = useState<string | null>(null)
  const [importCaseId, setImportCaseId] = useState<string | null>(null)
  const [detailLocationId, setDetailLocationId] = useState<string | null>(null)
  const [readDrawingIds, setReadDrawingIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('bonbon:kefu-drawing-read-ids')
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? (parsed as string[]) : []
    } catch {
      return []
    }
  })
  const isKefuPushPanel = activeTask.dept === 'kefu' && activeTask.stage === 's5'
  const markDrawingRead = (caseId: string, title: string) => {
    setReadDrawingIds((prev) => {
      if (prev.includes(caseId)) return prev
      const next = [...prev, caseId]
      try {
        window.localStorage.setItem('bonbon:kefu-drawing-read-ids', JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
    toast(`已确认收到「${title}」的设计图纸`, 'success')
  }
  const recordsWrapRef = useRef<HTMLElement | null>(null)

  const detailLocation = useMemo(
    () => (detailLocationId ? locationReviews.find((l) => l.id === detailLocationId) ?? null : null),
    [locationReviews, detailLocationId]
  )
  const showLocationSection =
    activeTask.id === 'zhaoshang:s3:L10' ||
    (activeTask.dept === 'quyu' && locationReviews.length > 0)

  useEffect(() => {
    if (!highlightedCaseId) return
    const timer = window.setTimeout(() => {
      const target = recordsWrapRef.current?.querySelector<HTMLElement>(
        `[data-case-id="${highlightedCaseId}"]`
      )
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } else {
        recordsWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 80)
    return () => window.clearTimeout(timer)
  }, [highlightedCaseId, activeTask.id])

  const detailCase = useMemo(
    () => (detailCaseId ? cases.find((c) => c.id === detailCaseId) ?? null : null),
    [cases, detailCaseId]
  )
  const importCase = useMemo(
    () => (importCaseId ? cases.find((c) => c.id === importCaseId) ?? null : null),
    [cases, importCaseId]
  )

  useEffect(() => {
    setShowAll(false)
  }, [activeTask.id])

  const activeTaskAllowed = canAccessTask(activeTask.id, activeTask.dept)

  const taskById = useMemo(() => {
    const map = new Map<string, StandardTask>()
    tasks.forEach((t) => map.set(t.id, t))
    return map
  }, [tasks])

  const currentCount = cases.filter((c) => c.currentTaskId === activeTask.id).length
  const normalizedQuery = keyword.trim().toLowerCase()
  const visibleCases = useMemo(() => {
    if (!activeTaskAllowed) return []
    const base = isKefuPushPanel || showAll ? cases : cases.filter((c) => c.currentTaskId === activeTask.id)
    if (!normalizedQuery) return base
    return base.filter((item) => {
      if (item.title.toLowerCase().includes(normalizedQuery)) return true
      const curTask = taskById.get(item.currentTaskId)
      if (
        curTask &&
        (`${curTask.code} ${curTask.name}`).toLowerCase().includes(normalizedQuery)
      ) {
        return true
      }
      return Object.values(item.steps).some((step) =>
        `${step.a} ${step.b} ${step.c} ${step.note} ${step.assignee ?? ''}`
          .toLowerCase()
          .includes(normalizedQuery)
      )
    })
  }, [cases, showAll, activeTask.id, normalizedQuery, taskById, activeTaskAllowed])

  if (!activeTaskAllowed) {
    return (
      <aside className="dept-node-info is-locked-side" aria-label="记录已锁定">
        <div className="task-locked-emblem" aria-hidden="true">
          <Ico name="lock" size={18} />
        </div>
        <b className="text-[13.5px] font-bold">客户流转记录已锁定</b>
        <p className="mt-1.5 max-w-[240px] text-[12px] leading-relaxed opacity-85">
          您暂无「{activeTask.code} {activeTask.name}」权限，该节点的客户档案不予展示。
        </p>
      </aside>
    )
  }

  const pendingLeaderCases = isLeader
    ? visibleCases.filter(
        (c) =>
          c.currentTaskId === 'zhaoshang:s4:L9a' &&
          c.handoffStatus === 'pending_leader_review'
      )
    : []
  const focusedPendingCase =
    (highlightedCaseId
      ? pendingLeaderCases.find((c) => c.id === highlightedCaseId)
      : undefined) ?? pendingLeaderCases[0]

  return (
    <aside
      ref={recordsWrapRef}
      className="dept-node-info"
      aria-label={isKefuPushPanel ? '推送展示' : '已记录信息'}
    >
      <div className="dept-rec-head">
        <div>
          <span className="dept-info-kicker">{isKefuPushPanel ? '推送展示' : '已记录信息'}</span>
          <div className="dept-rec-sub">
            {isKefuPushPanel
              ? normalizedQuery
                ? `匹配 ${visibleCases.length} / ${cases.length} 条推送`
                : `招商建店推送 · 设计图纸抄送（共 ${cases.length} 条）`
              : normalizedQuery
                ? `匹配 ${visibleCases.length} / ${showAll ? cases.length : currentCount} 位客户`
                : showAll
                  ? `全部阶段 · 共 ${cases.length} 位客户`
                  : `当前 ${tasks.length === 1 ? activeTask.name : activeTask.code} · ${currentCount} 位客户`}
          </div>
        </div>
        <div className="dept-rec-tabs">
          <button
            type="button"
            className={showAll ? 'is-on' : ''}
            aria-pressed={showAll}
            onClick={() => setShowAll((prev) => !prev)}
          >
            全部 {cases.length}
          </button>
        </div>
      </div>

      <div className="dept-rec-search">
        <Ico name="search" size={13} />
        <input
          type="search"
          value={keyword}
          placeholder="搜索姓名 / 手机号 / 微信 / 备注…"
          aria-label="搜索已记录客户"
          onChange={(e) => setKeyword(e.target.value)}
        />
        {keyword ? (
          <button
            type="button"
            className="dept-rec-search-clear"
            aria-label="清空搜索"
            onClick={() => setKeyword('')}
          >
            ×
          </button>
        ) : null}
      </div>

      <div className="dept-rec-list">
        {showLocationSection ? (
          <div className="mb-3 space-y-2">
            <div className="flex items-center justify-between px-1 text-[11.5px] font-semibold text-[var(--min-ink-2)]">
              <span>点位审核推荐（{locationReviews.length}）</span>
              <span className="text-[11px] font-normal text-[var(--min-ink-3)]">
                点击「查看位置 & 留言」可打开高德地图定位
              </span>
            </div>
            {locationReviews.length === 0 ? (
              <div className="dept-rec-empty">
                <p>暂无已提交的点位推荐</p>
                <span>请在上方高德地图搜索定位商场并提交给区域主管</span>
              </div>
            ) : (
              locationReviews.map((loc) => (
                <div key={loc.id} className="dept-rec-card is-tone-sky">
                  <div className="dept-rec-card-top">
                    <div className="dept-rec-card-title">
                      <button
                        type="button"
                        className="truncate text-left font-bold text-[var(--min-ink)] transition hover:underline"
                        onClick={() => setDetailLocationId(loc.id)}
                      >
                        {loc.mallName}
                      </button>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          loc.status === 'reviewed'
                            ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                            : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                        }`}
                      >
                        {loc.status === 'reviewed'
                          ? `主管已留言 (${loc.comments.length})`
                          : '待主管查看'}
                      </span>
                    </div>
                  </div>
                  <div
                    className="dept-rec-steps cursor-pointer"
                    onClick={() => setDetailLocationId(loc.id)}
                  >
                    <div className="dept-rec-step flex-wrap">
                      <span className="dept-rec-step-code">点位</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {loc.city ? (
                          <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--min-mint-ink)]">
                            {[loc.province, loc.city].filter(Boolean).join(' · ')}
                          </span>
                        ) : null}
                        <span className="rounded-full bg-[var(--min-pod-soft)] px-2 py-0.5 text-[11px] text-[var(--min-ink-2)]">
                          {loc.address}
                        </span>
                        <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--min-blue-ink)]">
                          主管：{loc.supervisor}
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="dept-rec-actions">
                    <button
                      type="button"
                      className="dept-rec-btn is-next"
                      onClick={() => setDetailLocationId(loc.id)}
                    >
                      查看位置 & 留言
                    </button>
                    {activeTask.dept === 'zhaoshang' || isLeader ? (
                      <button
                        type="button"
                        className="dept-rec-del"
                        title="删除点位记录"
                        onClick={() => removeLocationReview(loc.id)}
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {activeTask.id === 'zhaoshang:s3:L10' ? null : visibleCases.length === 0 ? (
          <div className="dept-rec-empty">
            <b>{normalizedQuery ? '未找到匹配客户' : '暂无已记录客户'}</b>
            <span>
              {normalizedQuery
                ? `没有包含「${keyword.trim()}」的姓名、手机号、微信或记录内容`
                : '在中间表单填写 A / B / C 并保存，可连续登记多位客户并逐阶段推进。'}
            </span>
          </div>
        ) : (
          <>
            {pendingLeaderCases.length > 0 ? (
              <div
                role="status"
                className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-0 bg-[var(--min-amber-soft)] px-3.5 py-2.5 text-[12px] text-[var(--min-amber-ink)]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Ico name="bell" size={14} className="shrink-0" />
                  <span className="leading-snug">
                    <strong className="font-semibold">待领导审核提示：</strong>
                    当前有 {pendingLeaderCases.length} 位签约客户待您审核，请先点击「查看详情」或「审核/驳回」核对交接资料，确认无误后再点击「移交客服 →」
                  </span>
                </div>
                {focusedPendingCase ? (
                  <button
                    type="button"
                    onClick={() => setDetailCaseId(focusedPendingCase.id)}
                    className="shrink-0 rounded-full bg-[var(--min-flow-surface,var(--surface))] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-amber-ink)] shadow-[0_2px_6px_-2px_rgba(15,23,42,0.12)] transition hover:opacity-90"
                  >
                    立即核对
                  </button>
                ) : null}
              </div>
            ) : null}
            {visibleCases.map((item) => {
            const curIdx = tasks.findIndex((t) => t.id === item.currentTaskId)
            const curTask = taskById.get(item.currentTaskId)
            const nextTask = curIdx >= 0 && curIdx < tasks.length - 1 ? tasks[curIdx + 1] : null
            const curAllowed = curTask ? canAccessTask(curTask.id, curTask.dept) : false
            const isSelected = item.id === activeCaseId
            const isHighlighted = item.id === highlightedCaseId
            const recTone =
              curIdx <= 0
                ? 'sky'
                : curIdx === tasks.length - 1
                  ? 'emerald'
                  : 'violet'

            const pool = allDeptTasks && allDeptTasks.length > 0 ? allDeptTasks : tasks
            const filledEntries = pool
              .map((t) => ({ task: t, data: item.steps[t.id] }))
              .filter(
                (entry): entry is { task: StandardTask; data: CustomerStepData } =>
                  Boolean(entry.data)
              )
            const previewEntries = filledEntries.slice(-2)
            const hiddenCount = Math.max(0, filledEntries.length - previewEntries.length)

            return (
              <div
                key={item.id}
                data-case-id={item.id}
                className={`dept-rec-card is-tone-${recTone}${isSelected ? ' is-selected' : ''}${
                  isHighlighted ? ' ring-2 ring-[var(--min-blue)] ring-offset-2' : ''
                }`}
              >
                <div className="dept-rec-card-top">
                  <div className="dept-rec-card-title">
                    <button
                      type="button"
                      className="truncate text-left font-bold text-[var(--min-ink)] transition hover:underline"
                      title="点击查看客户完整详情"
                      onClick={() => setDetailCaseId(item.id)}
                    >
                      {item.title}
                    </button>
                    <span className="dept-rec-stage-tag">
                      {curTask
                        ? tasks.length === 1 || curTask.id === 'zhaoshang:s4:L9a'
                          ? curTask.name
                          : `${curTask.code} ${curTask.name}`
                        : '待定'}
                    </span>
                    {item.currentTaskId === 'zhaoshang:s4:L9a' ? (
                      <>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            item.handoffStatus === 'handed_over_kefu'
                              ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                              : item.handoffStatus === 'pending_leader_review'
                                ? 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                                : item.handoffStatus === 'rejected'
                                  ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                  : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-3)]'
                          }`}
                        >
                          {item.handoffStatus === 'handed_over_kefu'
                            ? '已移交客服'
                            : item.handoffStatus === 'pending_leader_review'
                              ? '待领导审核'
                              : item.handoffStatus === 'rejected'
                                ? '已驳回（待修改）'
                                : '待提交审核'}
                        </span>
                        {isHighlighted &&
                        isLeader &&
                        item.handoffStatus === 'pending_leader_review' ? (
                          <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                            当前定位 · 请审核
                          </span>
                        ) : null}
                      </>
                    ) : item.currentTaskId === 'yingjian:s5:4' ? (
                      <>
                        {item.handoffFrom === 'zhaoshang' ? (
                          <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                            招商移交
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            item.handoffStatus === 'handed_over_kefu'
                              ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                              : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-3)]'
                          }`}
                        >
                          {item.handoffStatus === 'handed_over_kefu'
                            ? '已推送客服'
                            : item.steps['yingjian:s5:4']
                              ? '待推送客服'
                              : '待上传图纸'}
                        </span>
                      </>
                    ) : item.handoffFrom === 'zhaoshang' ? (
                      <>
                        <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                          招商移交
                        </span>
                        {stores.some((s) => s.sourceCaseId === item.id) ? (
                          <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)]">
                            已入门店台账
                          </span>
                        ) : null}
                      </>
                    ) : item.handoffFrom === 'yingjian' ? (
                      <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)]">
                        营建图纸
                      </span>
                    ) : null}
                  </div>
                </div>

                <div
                  className="dept-rec-steps cursor-pointer"
                  title="点击查看客户完整详情"
                  onClick={() => setDetailCaseId(item.id)}
                >
                  {previewEntries.length > 0
                    ? previewEntries.map(({ task: stTask, data }) => {
                        const isL1 = stTask.dept === 'zhaoshang' && stTask.code === 'L1'
                        const isZhaoshangHandover = stTask.id === 'zhaoshang:s4:L9a'
                        if (isZhaoshangHandover && data.extra) {
                          const extra = data.extra
                          const nameVal = (extra.customerName || data.a || '').trim()
                          const phoneVal = (extra.contact || '').trim()
                          const regionRaw = (extra.signRegion || '').trim()
                          const mallRaw = (extra.signMall || '').trim()
                          const cityVal = [regionRaw, mallRaw].filter(Boolean).join(' · ')
                          const levelVal = (extra.signLevel || '').trim()
                          const isAgent = levelVal === '代理'
                          return (
                            <div key={stTask.id} className="dept-rec-step flex-wrap">
                              <span className="dept-rec-step-code">
                                {displayStageOf(stTask.dept, stTask.stage).name}
                              </span>
                              <span className="flex flex-wrap items-center gap-1.5">
                                {nameVal ? (
                                  <span className="rounded-full bg-[var(--min-pod-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-ink)]">
                                    {nameVal}
                                  </span>
                                ) : null}
                                {phoneVal ? (
                                  <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--min-blue-ink)]">
                                    {phoneVal}
                                  </span>
                                ) : null}
                                {cityVal ? (
                                  <span className="rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--min-mint-ink)]">
                                    {cityVal}
                                  </span>
                                ) : null}
                                {levelVal ? (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      isAgent
                                        ? 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                                        : 'bg-[var(--min-pod)] text-[var(--min-ink-2)]'
                                    }`}
                                  >
                                    {levelVal}
                                  </span>
                                ) : null}
                              </span>
                            </div>
                          )
                        }
                        const text = isL1
                          ? [
                              data.a ? `电话:${data.a}` : '',
                              data.note ? `线索卡:${data.note}` : '',
                              data.assignee ? `分配:${data.assignee}` : ''
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : isZhaoshangHandover || stTask.dept === 'yingjian'
                            ? [data.a, data.b, data.c].filter(Boolean).join(' · ') || data.note
                            : [
                                data.a ? `A:${data.a}` : '',
                                data.b ? `B:${data.b}` : '',
                                data.c ? `C:${data.c}` : ''
                              ]
                                .filter(Boolean)
                                .join(' · ') || data.note
                        return (
                          <div key={stTask.id} className="dept-rec-step">
                            <span className="dept-rec-step-code">
                              {stTask.dept === 'zhaoshang' || stTask.dept === 'yingjian'
                                ? displayStageOf(stTask.dept, stTask.stage).name
                                : stTask.code}
                            </span>
                            <span className="dept-rec-step-vals">{text}</span>
                          </div>
                        )
                      })
                    : item.steps['zhaoshang:s4:L9a']
                      ? (() => {
                          const l9a = item.steps['zhaoshang:s4:L9a']
                          const text = [l9a.a, l9a.b, l9a.c].filter(Boolean).join(' · ')
                          return (
                            <div className="dept-rec-step">
                              <span className="dept-rec-step-code">移交</span>
                              <span className="dept-rec-step-vals">{text}</span>
                            </div>
                          )
                        })()
                      : item.steps['yingjian:s5:4']
                        ? (() => {
                            const dr = item.steps['yingjian:s5:4']
                            const text = [dr.b, dr.c].filter(Boolean).join(' · ')
                            return (
                              <div className="dept-rec-step">
                                <span className="dept-rec-step-code">S5</span>
                                <span className="dept-rec-step-vals">{text}</span>
                              </div>
                            )
                          })()
                        : null}
                  {item.handoffStatus === 'rejected' && item.rejectReason ? (
                    <div className="mt-1 text-[11px] font-medium text-[var(--min-coral-ink)]">
                      驳回原因：{item.rejectReason}
                    </div>
                  ) : null}
                  {hiddenCount > 0 ? (
                    <span className="rounded-full bg-[var(--min-pod-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-3)]">
                      +{hiddenCount} 项前序记录
                    </span>
                  ) : null}
                </div>

                <div className="dept-rec-actions">
                  <button
                    type="button"
                    className="dept-rec-btn"
                    onClick={() => setDetailCaseId(item.id)}
                  >
                    查看详情
                  </button>
                  {item.currentTaskId === 'zhaoshang:s4:L9a' ? (
                    <>
                      {(!item.handoffStatus || item.handoffStatus === 'draft') && onSubmitForReview ? (
                        <button
                          type="button"
                          className="dept-rec-btn is-next"
                          onClick={() => onSubmitForReview(item)}
                        >
                          交由领导审核
                        </button>
                      ) : null}
                      {item.handoffStatus === 'rejected' ? (
                        <>
                          <button
                            type="button"
                            className="dept-rec-btn"
                            onClick={() => onReturnCurrentStage(item)}
                          >
                            去修改
                          </button>
                          {onSubmitForReview ? (
                            <button
                              type="button"
                              className="dept-rec-btn is-next"
                              onClick={() => onSubmitForReview(item)}
                            >
                              再次提交审核
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {isLeader && item.handoffStatus === 'pending_leader_review' ? (
                        <>
                          {onRejectHandover ? (
                            <button
                              type="button"
                              className="dept-rec-btn"
                              onClick={() => setDetailCaseId(item.id)}
                            >
                              审核/驳回
                            </button>
                          ) : null}
                          {onHandoverToKefu ? (
                            <button
                              type="button"
                              className="dept-rec-btn is-next"
                              onClick={() => onHandoverToKefu(item)}
                            >
                              移交客服 →
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {!isLeader && item.handoffStatus === 'pending_leader_review' ? (
                        <button type="button" className="dept-rec-btn" disabled>
                          待领导审核
                        </button>
                      ) : null}
                      {item.handoffStatus === 'handed_over_kefu' ? (
                        <button type="button" className="dept-rec-btn" disabled>
                          已移交客服
                        </button>
                      ) : null}
                    </>
                  ) : item.currentTaskId === 'yingjian:s5:4' ? (
                    <>
                      <button
                        type="button"
                        className={`dept-rec-btn${!item.steps['yingjian:s5:4'] ? ' is-next' : ''}`}
                        onClick={() => onReturnCurrentStage(item)}
                      >
                        {item.steps['yingjian:s5:4'] ? '修改图纸' : '上传图纸'}
                      </button>
                      {item.handoffStatus === 'handed_over_kefu' ? (
                        <button type="button" className="dept-rec-btn" disabled>
                          已推送客服
                        </button>
                      ) : item.steps['yingjian:s5:4'] && onPushDrawingToKefu ? (
                        <button
                          type="button"
                          className="dept-rec-btn is-next"
                          onClick={() => onPushDrawingToKefu(item)}
                        >
                          推送客服部 →
                        </button>
                      ) : null}
                    </>
                  ) : isKefuPushPanel ? (
                    <>
                      {item.handoffFrom === 'zhaoshang' || Boolean(item.steps['zhaoshang:s4:L9a']) ? (
                        stores.some((s) => s.sourceCaseId === item.id) ? (
                          <button type="button" className="dept-rec-btn" disabled>
                            ✓ 已入门店台账
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="dept-rec-btn is-next"
                            onClick={() => setImportCaseId(item.id)}
                          >
                            + 一键新增门店
                          </button>
                        )
                      ) : null}
                      {item.handoffFrom === 'yingjian' || Boolean(item.steps['yingjian:s5:4']) ? (
                        readDrawingIds.includes(item.id) ? (
                          <button type="button" className="dept-rec-btn" disabled>
                            ✓ 已确认已读
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="dept-rec-btn is-next"
                            onClick={() => markDrawingRead(item.id, item.title)}
                          >
                            确认已读
                          </button>
                        )
                      ) : null}
                    </>
                  ) : (
                    <>
                      {item.dept === 'kefu' &&
                      (item.handoffFrom === 'zhaoshang' || Boolean(item.steps['zhaoshang:s4:L9a'])) ? (
                        stores.some((s) => s.sourceCaseId === item.id) ? (
                          <button type="button" className="dept-rec-btn" disabled>
                            ✓ 已入门店台账
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="dept-rec-btn is-next"
                            onClick={() => setImportCaseId(item.id)}
                          >
                            + 一键新增门店
                          </button>
                        )
                      ) : null}
                      <button
                        type="button"
                        className="dept-rec-btn"
                        disabled={!curAllowed}
                        title={!curAllowed ? '当前节点无操作权限' : undefined}
                        onClick={() => onReturnCurrentStage(item)}
                      >
                        {curAllowed ? '返回当前阶段' : '无权限'}
                      </button>
                      <button
                        type="button"
                        className="dept-rec-btn is-next"
                        disabled={!nextTask || !curAllowed}
                        title={!curAllowed ? '当前节点不属于您的权限范围，不可代为推进' : undefined}
                        onClick={() => onAdvanceCase(item)}
                      >
                        {nextTask ? `去往 ${nextTask.code} →` : '已是末节点'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="dept-rec-del"
                    title="删除记录"
                    onClick={() => onDeleteCase(item)}
                  >
                    ×
                  </button>
                </div>
              </div>
            )
          })}
          </>
        )}
      </div>

      <CustomerDetailModal
        customerCase={detailCase}
        allTasks={allDeptTasks ?? tasks}
        onClose={() => setDetailCaseId(null)}
        onReturnCurrentStage={onReturnCurrentStage}
        onHandoverToKefu={onHandoverToKefu}
        onRejectHandover={onRejectHandover}
      />

      <StoreImportModal
        customerCase={importCase}
        onClose={() => setImportCaseId(null)}
      />

      <LocationReviewModal
        item={detailLocation}
        onClose={() => setDetailLocationId(null)}
      />
    </aside>
  )
}

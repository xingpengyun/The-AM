import { useState, type FormEvent, type ReactNode } from 'react'
import Ico from '@/components/Ico'
import LeadAssignModal from '@/components/LeadAssignModal'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from '@/lib/toast'
import { appendCommunication, getTaskRecord, saveTaskRecord, type TaskRecord } from '@/data/task-records'
import { appendStoreCommunication, saveStoreTaskRecord, useStoreTaskRecord } from '@/services'
import { getSession } from '@/utils/auth'
import DistanceMap from '@/components/DistanceMap'
import { statusOfResult, taskResultOptions, taskStatusLabels } from '@/data/tasks'
import type { Department, Stage, StandardTask, TaskResult } from '@/types/domain'

const resultDesc: Record<TaskResult, string> = {
  pass: '达成标准，流转下一节点',
  conditional: '需补充条件或待审批确认',
  rework: '未达标，需修改后重提',
  reject: '不通过，终止或退回'
}

const fieldControl =
  'h-10 w-full rounded-2xl border border-transparent bg-[var(--min-pod-soft)] px-3.5 text-[13px] text-[var(--min-ink)] outline-none transition placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-black)] focus:bg-[var(--min-pod)]'
const areaControl =
  'min-h-[82px] w-full resize-y rounded-2xl border border-transparent bg-[var(--min-pod-soft)] px-3.5 py-2.5 text-[13px] text-[var(--min-ink)] outline-none transition placeholder:text-[var(--min-ink-3)] focus:border-[var(--min-black)] focus:bg-[var(--min-pod)]'

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

function leadNo(): string {
  const date = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `LX-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-001`
}

function Field({
  label,
  required,
  error,
  className,
  children
}: {
  label: string
  required?: boolean
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center gap-1 text-[11.5px] font-semibold text-[var(--min-ink-2)]">
        <span>{label}</span>
        {required ? <span className="text-[var(--min-coral-ink)]">*</span> : null}
      </div>
      {children}
      {error ? (
        <div className="mt-1 text-[11px] font-medium text-[var(--min-coral-ink)]">{error}</div>
      ) : null}
    </div>
  )
}

function SopBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[var(--min-pod)] p-3.5 shadow-[var(--min-shadow-pod)]">
      <div className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">{label}</div>
      <div className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[var(--min-ink)]">
        {value}
      </div>
    </div>
  )
}

export interface TaskFormContentProps {
  /* 传入门店时，记录按门店独立保存；不传则保持原有任务级记录 */
  storeId?: string
  task: StandardTask
  stage: Stage
  dept: Department
  compact?: boolean
  /* 直接嵌入页面卡片时使用：单列排布，不吸附侧栏 */
  embedded?: boolean
  onSubmitted?: (record: TaskRecord) => void
}

export default function TaskFormContent({
  storeId,
  task,
  stage: _stage,
  dept: _dept,
  compact = false,
  embedded = false,
  onSubmitted
}: TaskFormContentProps) {
  const isLead = task.dept === 'zhaoshang' && task.code === 'L1'
  const isParley = task.dept === 'zhaoshang' && task.code === 'L2'
  const isLocation = task.dept === 'zhaoshang' && task.code === 'L2a'
  const isReport = task.dept === 'zhaoshang' && task.code === 'L2b'
  const isSurvey = task.dept === 'zhaoshang' && task.code === 'L2c'
  const storeRecord = useStoreTaskRecord(storeId, task.id)
  const record = storeId ? storeRecord : getTaskRecord(task.id)
  const hasPartner = Boolean(task.partner && task.partner !== '—')

  async function persistRecord(draft: TaskRecord): Promise<boolean> {
    if (!storeId) {
      saveTaskRecord(draft)
      return true
    }
    const response = await saveStoreTaskRecord({ storeId, record: draft })
    if (!response.ok) {
      toast(response.message, 'error')
      return false
    }
    return true
  }

  const [leadCardNo] = useState(() => record?.leadData?.leadCardNo || leadNo())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [commChannel, setCommChannel] = useState<'phone' | 'wechat' | ''>('')
  const [commSummary, setCommSummary] = useState('')
  const [commError, setCommError] = useState('')

  const [locCity, setLocCity] = useState(record?.locationData?.city ?? '')
  const [locDistrict, setLocDistrict] = useState(record?.locationData?.district ?? '')
  const [locAddress, setLocAddress] = useState(record?.locationData?.address ?? '')
  const [locArea, setLocArea] = useState(record?.locationData?.area ?? '')
  const [locRent, setLocRent] = useState(record?.locationData?.rent ?? '')
  const [locContact, setLocContact] = useState(record?.locationData?.contact ?? '')

  const [bizType, setBizType] = useState(record?.surveyData?.businessType ?? '')
  const [footfall, setFootfall] = useState(record?.surveyData?.footfall ?? '')
  const [competitors, setCompetitors] = useState(record?.surveyData?.competitors ?? '')
  const [consumption, setConsumption] = useState(record?.surveyData?.consumption ?? '')
  const [visibility, setVisibility] = useState(record?.surveyData?.visibility ?? '')

  const [phone, setPhone] = useState(record?.leadData?.phone ?? '')
  const [assignee, setAssignee] = useState(record?.leadData?.assignee ?? '')
  const [assignNote, setAssignNote] = useState(record?.leadData?.brief ?? record?.note ?? '')
  const [assignModalOpen, setAssignModalOpen] = useState(false)

  const [result, setResult] = useState<TaskResult | ''>(record?.result ?? '')
  const [executor, setExecutor] = useState(record?.executor ?? '')
  const [completedAt, setCompletedAt] = useState(record?.completedAt || today())
  const [partnerConfirm, setPartnerConfirm] = useState(record?.partnerConfirm || '待确认')
  const [note, setNote] = useState(record?.note ?? '')
  const [attachments, setAttachments] = useState<string[]>(record?.attachments ?? [])
  const [checked, setChecked] = useState(record?.checked ?? false)

  function validate(): boolean {
    const next: Record<string, string> = {}
    if (isLead) {
      if (!phone.trim()) next.phone = '请输入联系电话'
      else if (
        !/^1[3-9]\d{9}$/.test(phone.trim()) &&
        !/^0\d{2,3}-?\d{7,8}$/.test(phone.trim())
      ) {
        next.phone = '请输入有效的手机号或固话'
      }
    } else {
      if (!result) next.result = '请选择执行结果'
      if (!executor.trim()) next.executor = '请输入执行人'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) {
      toast('请先完整填写必填项', 'warning')
      return false
    }
    return true
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()

    /* L2：只记录本次沟通方式，每次提交追加一条沟通记录 */
    /* L2a：意向位置登记，六项字段提交后进入记录区 */
    if (isLocation) {
      const next: Record<string, string> = {}
      if (!locCity.trim()) next.city = '请输入城市'
      if (!locDistrict.trim()) next.district = '请输入商圈'
      if (!locAddress.trim()) next.address = '请输入详细地址'
      if (!locArea.trim()) next.area = '请输入面积'
      if (!locRent.trim()) next.rent = '请输入租金'
      if (!locContact.trim()) next.contact = '请填写意向人'
      setErrors(next)
      if (Object.keys(next).length > 0) {
        toast('请先完整填写必填项', 'warning')
        return
      }
      const now = new Date().toISOString()
      const saved: TaskRecord = {
        id: task.id,
        result: 'pass',
        status: 'done',
        executor: locContact.trim(),
        completedAt: today(),
        partnerConfirm: '',
        note: '',
        checked: true,
        attachments: [],
        summary: `${locCity.trim()} · ${locDistrict.trim()} · ${locAddress.trim()} · ${locArea.trim()} · 租金 ${locRent.trim()} · 意向人 ${locContact.trim()}`,
        locationData: {
          city: locCity.trim(),
          district: locDistrict.trim(),
          address: locAddress.trim(),
          area: locArea.trim(),
          rent: locRent.trim(),
          contact: locContact.trim()
        },
        submittedAt: now
      }
      if (!(await persistRecord(saved))) return
      toast('位置登记已提交并同步至记录区', 'success')
      onSubmitted?.(saved)
      return
    }

    /* L2c：三方商圈基础评估，五项提交后进入记录区 */
    if (isSurvey) {
      const next: Record<string, string> = {}
      if (!bizType) next.bizType = '请选择商圈类型'
      if (!footfall) next.footfall = '请选择人流情况'
      if (!competitors.trim()) next.competitors = '请填写竞品情况'
      if (!consumption) next.consumption = '请选择消费水平'
      if (!visibility) next.visibility = '请选择可见性'
      setErrors(next)
      if (Object.keys(next).length > 0) {
        toast('请先完整填写五项评估', 'warning')
        return
      }
      const now = new Date().toISOString()
      const saved: TaskRecord = {
        id: task.id,
        result: 'pass',
        status: 'done',
        executor: getSession()?.displayName ?? '',
        completedAt: today(),
        partnerConfirm: '',
        note: '',
        checked: true,
        attachments: [],
        summary: `${bizType} · 人流${footfall} · 竞品 ${competitors.trim()} · 消费${consumption} · 可见性${visibility}`,
        surveyData: {
          businessType: bizType,
          footfall,
          competitors: competitors.trim(),
          consumption,
          visibility
        },
        submittedAt: now
      }
      if (!(await persistRecord(saved))) return
      toast('商圈评估已提交并同步至记录区', 'success')
      onSubmitted?.(saved)
      return
    }

    if (isParley) {
      if (!commChannel) {
        setCommError('请选择本次沟通方式')
        return
      }
      if (!commSummary.trim()) {
        setCommError('请填写沟通内容摘要')
        return
      }
      let saved: TaskRecord
      if (storeId) {
        const response = await appendStoreCommunication({
          storeId,
          taskId: task.id,
          channel: commChannel,
          executor: getSession()?.displayName ?? '',
          summary: commSummary
        })
        if (!response.ok) {
          toast(response.message, 'error')
          return
        }
        saved = response.data
      } else {
        saved = appendCommunication(
          task.id,
          commChannel,
          getSession()?.displayName ?? '',
          commSummary
        )
      }
      toast(`已记录本次${commChannel === 'phone' ? '电话' : '微信'}沟通`, 'success')
      setCommSummary('')
      setCommError('')
      onSubmitted?.(saved)
      return
    }

    if (!validate()) return

    if (isLead) {
      setAssignModalOpen(true)
      return
    }

    const picked = result as TaskResult
    const status = statusOfResult(picked)
    const resultLabel = taskResultOptions.find((o) => o.value === picked)?.label ?? ''
    const summaryParts = [
      resultLabel,
      `执行人 ${executor.trim()}`,
      completedAt ? completedAt : '',
      note.trim() ? note.trim() : ''
    ].filter(Boolean)

    const saved: TaskRecord = {
      id: task.id,
      result: picked,
      status,
      executor: executor.trim(),
      completedAt,
      partnerConfirm: hasPartner ? partnerConfirm : '',
      note,
      checked,
      attachments,
      summary: summaryParts.join(' · '),
      submittedAt: new Date().toISOString()
    }
    if (!(await persistRecord(saved))) return
    toast(`表单已提交 · ${taskStatusLabels[status]}`, 'success')
    onSubmitted?.(saved)
  }

  async function confirmLeadAssign(pickedAssignee: string): Promise<void> {
    setAssignee(pickedAssignee)
    setAssignModalOpen(false)
    const saved: TaskRecord = {
      id: task.id,
      result: 'pass',
      status: 'done',
      executor: pickedAssignee,
      completedAt: today(),
      partnerConfirm: '',
      note: assignNote,
      checked: true,
      attachments: [],
      summary: `${phone.trim()} · ${assignNote.trim() || '无备注'} · 分配 ${pickedAssignee}`,
      leadData: {
        channel: '',
        customer: '',
        phone: phone.trim(),
        city: '',
        format: '',
        level: '',
        assignee: pickedAssignee,
        brief: assignNote,
        leadCardNo
      },
      submittedAt: new Date().toISOString()
    }
    if (!(await persistRecord(saved))) return
    toast(`已分配给 ${pickedAssignee}，进入 L2 意向沟通`, 'success')
    onSubmitted?.(saved)
  }

  return (
    <div className={isLead || isParley || isLocation || isSurvey ? 'grid items-start gap-4' : embedded ? 'grid items-start gap-4' : compact ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_290px]' : 'grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_340px]'}>
      <div className="space-y-4">
        {record && !isLead && !isParley && !isLocation && !isSurvey ? (
          <section className="min-frosted-card flex flex-wrap items-center gap-3 px-4 py-3 text-[12px]">
            <span className="rounded-full bg-[var(--min-mint-soft)] px-2.5 py-0.5 font-semibold text-[var(--min-mint-ink)]">
              已填写
            </span>
            <span className="font-semibold text-[var(--min-ink)]">
              执行人：{record.executor || '—'}
            </span>
            <span className="text-[var(--min-ink-2)]">日期：{record.completedAt || '—'}</span>
            <span className="ml-auto text-[11px] tabular-nums text-[var(--min-ink-3)]">
              {new Date(record.submittedAt).toLocaleString('zh-CN')}
            </span>
            {record.summary ? (
              <div className="w-full rounded-2xl bg-[var(--min-pod)] px-3.5 py-2 text-[11.5px] text-[var(--min-ink-2)]">
                {record.summary}
              </div>
            ) : null}
          </section>
        ) : null}

        <section className={compact ? 'min-pod p-5' : 'min-pod p-6'}>
          {!isLead && !isParley && !isLocation && !isSurvey ? (
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-[var(--min-ink)]">执行结果填报</h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  填写关键字段后提交，系统自动保存填报记录
                </p>
              </div>
            </div>
          ) : null}

          {isReport ? (
            <div className="mb-4">
              <DistanceMap />
            </div>
          ) : null}

          <form className="space-y-4" onSubmit={submit}>
            {isSurvey ? (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="商圈类型" required error={errors.bizType}>
                  <select
                    className={fieldControl}
                    value={bizType}
                    onChange={(e) => {
                      setBizType(e.target.value)
                      setErrors((prev) => ({ ...prev, bizType: '' }))
                    }}
                  >
                    <option value="">请选择</option>
                    <option>社区商业</option>
                    <option>城市核心商圈</option>
                    <option>区域商圈</option>
                    <option>交通枢纽</option>
                    <option>文旅景区</option>
                    <option>办公园区</option>
                  </select>
                </Field>
                <Field label="人流" required error={errors.footfall}>
                  <select
                    className={fieldControl}
                    value={footfall}
                    onChange={(e) => {
                      setFootfall(e.target.value)
                      setErrors((prev) => ({ ...prev, footfall: '' }))
                    }}
                  >
                    <option value="">请选择</option>
                    <option>较少</option>
                    <option>一般</option>
                    <option>较多</option>
                    <option>密集</option>
                  </select>
                </Field>
                <Field label="消费" required error={errors.consumption}>
                  <select
                    className={fieldControl}
                    value={consumption}
                    onChange={(e) => {
                      setConsumption(e.target.value)
                      setErrors((prev) => ({ ...prev, consumption: '' }))
                    }}
                  >
                    <option value="">请选择</option>
                    <option>偏低</option>
                    <option>中等</option>
                    <option>偏高</option>
                  </select>
                </Field>
                <Field label="可见性" required error={errors.visibility}>
                  <select
                    className={fieldControl}
                    value={visibility}
                    onChange={(e) => {
                      setVisibility(e.target.value)
                      setErrors((prev) => ({ ...prev, visibility: '' }))
                    }}
                  >
                    <option value="">请选择</option>
                    <option>较差</option>
                    <option>一般</option>
                    <option>良好</option>
                    <option>优越</option>
                  </select>
                </Field>
                <Field label="竞品" required error={errors.competitors} className="sm:col-span-2">
                  <input
                    className={fieldControl}
                    value={competitors}
                    placeholder="周边同类品牌与数量，如：3 家茶饮、1 家咖啡"
                    onChange={(e) => {
                      setCompetitors(e.target.value)
                      setErrors((prev) => ({ ...prev, competitors: '' }))
                    }}
                  />
                </Field>
              </div>
            ) : isLocation ? (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="城市" required error={errors.city}>
                  <input
                    className={fieldControl}
                    value={locCity}
                    placeholder="如：昆明"
                    onChange={(e) => {
                      setLocCity(e.target.value)
                      setErrors((prev) => ({ ...prev, city: '' }))
                    }}
                  />
                </Field>
                <Field label="商圈" required error={errors.district}>
                  <input
                    className={fieldControl}
                    value={locDistrict}
                    placeholder="如：南屏街商圈"
                    onChange={(e) => {
                      setLocDistrict(e.target.value)
                      setErrors((prev) => ({ ...prev, district: '' }))
                    }}
                  />
                </Field>
                <Field label="地址" required error={errors.address} className="sm:col-span-2">
                  <input
                    className={fieldControl}
                    value={locAddress}
                    placeholder="详细到门牌号，如：五华区南屏街 88 号 1 层"
                    onChange={(e) => {
                      setLocAddress(e.target.value)
                      setErrors((prev) => ({ ...prev, address: '' }))
                    }}
                  />
                </Field>
                <Field label="面积" required error={errors.area}>
                  <input
                    className={fieldControl}
                    value={locArea}
                    placeholder="如：120 ㎡"
                    onChange={(e) => {
                      setLocArea(e.target.value)
                      setErrors((prev) => ({ ...prev, area: '' }))
                    }}
                  />
                </Field>
                <Field label="租金" required error={errors.rent}>
                  <input
                    className={fieldControl}
                    value={locRent}
                    placeholder="如：8.5 元/㎡/天"
                    onChange={(e) => {
                      setLocRent(e.target.value)
                      setErrors((prev) => ({ ...prev, rent: '' }))
                    }}
                  />
                </Field>
                <Field label="意向人登记" required error={errors.contact} className="sm:col-span-2">
                  <input
                    className={fieldControl}
                    value={locContact}
                    placeholder="意向人姓名 / 联系方式"
                    onChange={(e) => {
                      setLocContact(e.target.value)
                      setErrors((prev) => ({ ...prev, contact: '' }))
                    }}
                  />
                </Field>
              </div>
            ) : isParley ? (
              <div>
                <div className="mb-2 text-[11.5px] font-semibold text-[var(--min-ink-2)]">
                  本次沟通方式 <span className="text-[var(--min-coral-ink)]">*</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { key: 'phone', label: '电话', icon: 'phone' },
                    { key: 'wechat', label: '微信', icon: 'message' }
                  ] as const).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`min-comm-choice${commChannel === item.key ? ' is-on' : ''}`}
                      onClick={() => {
                        setCommChannel(item.key)
                        setCommError('')
                      }}
                    >
                      <Ico name={item.icon} size={15} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
                {commError ? (
                  <div className="mt-1.5 text-[11px] font-medium text-[var(--min-coral-ink)]">
                    {commError}
                  </div>
                ) : null}
                <div className="mt-3">
                  <Field label="沟通内容摘要" required>
                    <textarea
                      className={areaControl}
                      value={commSummary}
                      placeholder="如：客户确认意向城市与预算，约定下周到店考察"
                      onChange={(e) => {
                        setCommSummary(e.target.value)
                        setCommError('')
                      }}
                    />
                  </Field>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--min-ink-3)]">
                  提交后会生成一条沟通记录，归入该任务的记录列表。
                </p>
              </div>
            ) : isLead ? (
              <>
                <Field label="电话登记" required error={errors.phone}>
                  <input
                    type="tel"
                    className={fieldControl}
                    value={phone}
                    placeholder="手机号 / 固话"
                    onChange={(e) => {
                      setPhone(e.target.value)
                      setErrors((prev) => ({ ...prev, phone: '' }))
                    }}
                  />
                </Field>
                <Field label="线索卡（备注）">
                  <textarea
                    className={areaControl}
                    value={assignNote}
                    placeholder="填写线索卡备注信息（客户诉求、意向城市、来源等）"
                    onChange={(e) => setAssignNote(e.target.value)}
                  />
                </Field>
              </>
            ) : (
              <div className="space-y-4">
                <Field label="执行结果" required error={errors.result}>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {taskResultOptions.map((option) => {
                      const active = result === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => {
                            setResult(option.value)
                            setErrors((prev) => ({ ...prev, result: '' }))
                          }}
                          className={`rounded-2xl p-3 text-left transition-all ${
                            active
                              ? 'bg-[var(--min-black)] text-[var(--min-black-ink)] shadow-md'
                              : 'bg-[var(--min-pod-soft)] text-[var(--min-ink)] hover:opacity-85'
                          }`}
                        >
                          <div className="text-[13px] font-bold">{option.label}</div>
                          <div className="mt-0.5 text-[11px] opacity-75">
                            {resultDesc[option.value]}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </Field>

                <div className="grid gap-3.5 md:grid-cols-2">
                  <Field label="执行人" required error={errors.executor}>
                    <input
                      className={fieldControl}
                      value={executor}
                      placeholder="请输入执行人姓名"
                      onChange={(e) => {
                        setExecutor(e.target.value)
                        setErrors((prev) => ({ ...prev, executor: '' }))
                      }}
                    />
                  </Field>
                  <Field label="完成日期">
                    <input
                      type="date"
                      className={fieldControl}
                      value={completedAt}
                      onChange={(e) => setCompletedAt(e.target.value)}
                    />
                  </Field>

                  {hasPartner ? (
                    <Field label="协同方确认" className="md:col-span-2">
                      <div className="inline-flex gap-1.5 rounded-[8px] bg-[var(--min-pod-soft)] p-1">
                        {['待确认', '已确认', '有异议'].map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setPartnerConfirm(item)}
                            className={`rounded-[6px] px-3.5 py-1 text-[12px] font-semibold transition-all ${
                              partnerConfirm === item
                                ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                                : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                            }`}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </Field>
                  ) : null}

                  <Field label="备注说明" className="md:col-span-2">
                    <textarea
                      className={areaControl}
                      value={note}
                      placeholder="补充说明执行情况、异常原因或后续跟进事项"
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>

                  <Field label="交付附件" className="md:col-span-2">
                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--min-pod-soft)] px-4 py-4 text-center transition-opacity hover:opacity-85">
                      <span className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                        点击上传交付文件
                      </span>
                      <span className="mt-0.5 text-[11px] text-[var(--min-ink-3)]">
                        支持多选，演示环境仅记录文件名
                      </span>
                      <input
                        type="file"
                        multiple
                        className="sr-only"
                        onChange={(e) => {
                          const names = Array.from(e.target.files ?? []).map((f) => f.name)
                          if (names.length) {
                            setAttachments((prev) => Array.from(new Set([...prev, ...names])))
                          }
                        }}
                      />
                    </label>
                    {attachments.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {attachments.map((fileName) => (
                          <span
                            key={fileName}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--min-pod-soft)] px-3 py-1 text-[11px] font-medium text-[var(--min-ink)]"
                          >
                            <span>{fileName}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAttachments((prev) => prev.filter((item) => item !== fileName))
                              }
                              className="text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </Field>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl bg-[var(--min-pod-soft)] px-4 py-3 text-[12px] font-medium text-[var(--min-ink)] md:col-span-2">
                    <Checkbox checked={checked} onCheckedChange={setChecked} />
                    <span>我已核对交付物与实际执行结果一致</span>
                  </label>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="submit" className="min-pill-btn is-primary">
                <Ico name="check" size={14} />
                <span>{isLead ? '提交' : isParley ? '提交沟通记录' : isLocation ? '提交位置登记' : isSurvey ? '提交商圈评估' : '保存提交'}</span>
              </button>
              {!isLead && !isParley && !isLocation && !isSurvey ? (
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => toast('已保存草稿')}
                >
                  保存草稿
                </button>
              ) : null}
            </div>
          </form>
        </section>

        {isLead ? (
          <LeadAssignModal
            open={assignModalOpen}
            phone={phone.trim()}
            cardNote={assignNote.trim()}
            initialAssignee={assignee}
            onClose={() => setAssignModalOpen(false)}
            onConfirm={(picked) => {
              void confirmLeadAssign(picked)
            }}
          />
        ) : null}
      </div>

      {!isLead && !isParley && !isLocation && !isSurvey ? (
      <aside className={embedded ? 'min-frosted-card space-y-3 p-4' : compact ? 'min-frosted-card space-y-3 p-4' : 'min-frosted-card space-y-3 p-5 lg:sticky lg:top-[132px]'}>
        <div>
          <h2 className="text-[14px] font-bold text-[var(--min-ink)]">标准执行规范</h2>
          <p className="mt-0.5 text-[11px] text-[var(--min-ink-3)]">
            填报时可随时对照以下 SOP 节点要求
          </p>
        </div>
        {task.action ? <SopBlock label="执行动作" value={task.action} /> : null}
        {task.deliverable ? <SopBlock label="交付物要求" value={task.deliverable} /> : null}
        {task.trigger ? <SopBlock label="触发与流转规则" value={task.trigger} /> : null}
        {task.iface && task.iface !== '—' ? (
          <SopBlock label="交接界面" value={task.iface} />
        ) : null}
        {hasPartner ? <SopBlock label="协同方" value={task.partner} /> : null}
        {task.note ? <SopBlock label="特别说明" value={task.note} /> : null}
      </aside>
      ) : null}
    </div>
  )
}

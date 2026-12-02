import { useEffect, useMemo, useState, type FormEvent } from 'react'
import CustomerDetailModal from '@/components/CustomerDetailModal'
import Ico from '@/components/Ico'
import LeadAssignModal from '@/components/LeadAssignModal'
import TaskLockedNotice from '@/components/TaskLockedNotice'
import { Tooltip } from '@/components/ui/tooltip'
import { toast } from '@/lib/toast'
import type { CustomerCase, CustomerStepData } from '@/data/customer-pipeline'
import { stageByKey } from '@/data/org'
import { canAccessTask, isAdminOnlyTask } from '@/utils/auth'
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
  onSelectTask: (taskId: string) => void
  onSaveStep: (data: CustomerStepData, advanceToNext: boolean) => void
}

export function DeptPipelineForm({
  tasks,
  allDeptTasks,
  activeTask,
  activeCase,
  onSelectTask,
  onSaveStep
}: DeptPipelineFormProps) {
  const [fieldA, setFieldA] = useState('')
  const [fieldB, setFieldB] = useState('')
  const [fieldC, setFieldC] = useState('')
  const [fieldNote, setFieldNote] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [assignModalOpen, setAssignModalOpen] = useState(false)

  const isLeadRegistration = activeTask.dept === 'zhaoshang' && activeTask.code === 'L1'
  const activeTaskAllowed = canAccessTask(activeTask.id, activeTask.dept)
  const activeTaskIndex = tasks.findIndex((t) => t.id === activeTask.id)
  const nextTask =
    activeTaskIndex >= 0 && activeTaskIndex < tasks.length - 1 ? tasks[activeTaskIndex + 1] : null
  const nextTaskAllowed = nextTask ? canAccessTask(nextTask.id, nextTask.dept) : false

  const authorizedDeptTasks = useMemo(() => {
    const source = allDeptTasks ?? tasks
    return source.filter((t) => canAccessTask(t.id, t.dept))
  }, [allDeptTasks, tasks])

  useEffect(() => {
    setPhoneError('')
    setAssignModalOpen(false)
    /* L1 为初始新建登记入口，始终保持空白，不回填已有客户 */
    if (!activeTaskAllowed || isLeadRegistration) {
      setFieldA('')
      setFieldB('')
      setFieldC('')
      setFieldNote('')
      return
    }
    const existing = activeCase?.steps[activeTask.id]
    setFieldA(existing?.a ?? '')
    setFieldB(existing?.b ?? '')
    setFieldC(existing?.c ?? '')
    setFieldNote(existing?.note ?? '')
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
    if (isLeadRegistration) {
      if (!validateLeadPhone(fieldA)) return
      setAssignModalOpen(true)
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

  const placeholders = fieldPlaceholders(activeTask)
  const st = stageByKey[activeTask.stage]

  return (
    <div className="flex flex-1 flex-col">
      {/* 顶部星点连线进度条：无权限节点呈灰色圆点 */}
      {tasks.length > 0 ? (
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
          <div className="min-bento-head">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-bento-code font-mono">
                {activeTask.code}
              </span>
              <h2>{activeTask.name}</h2>
              {!isLeadRegistration && activeCase ? (
                <span className="min-bento-case">
                  当前客户：{activeCase.title}
                </span>
              ) : null}
              <p className="min-bento-sub w-full">
                {st.no} {st.name}
                {activeTask.partner && activeTask.partner !== '—'
                  ? ` · 协同 ${activeTask.partner}`
                  : ''}
              </p>
            </div>
          </div>

          <form className="flex flex-col space-y-4" onSubmit={handleSubmit}>
            {isLeadRegistration ? (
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
              {isLeadRegistration ? (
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
  onReturnCurrentStage: (item: CustomerCase) => void
  onAdvanceCase: (item: CustomerCase) => void
  onDeleteCase: (item: CustomerCase) => void
}

export function DeptPipelineRecords({
  tasks,
  allDeptTasks,
  activeTask,
  cases,
  activeCaseId,
  onReturnCurrentStage,
  onAdvanceCase,
  onDeleteCase
}: DeptPipelineRecordsProps) {
  const [showAll, setShowAll] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [detailCaseId, setDetailCaseId] = useState<string | null>(null)

  const detailCase = useMemo(
    () => (detailCaseId ? cases.find((c) => c.id === detailCaseId) ?? null : null),
    [cases, detailCaseId]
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
    const base = showAll ? cases : cases.filter((c) => c.currentTaskId === activeTask.id)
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

  return (
    <aside className="dept-node-info" aria-label="已记录信息">
      <div className="dept-rec-head">
        <div>
          <span className="dept-info-kicker">已记录信息</span>
          <div className="dept-rec-sub">
            {normalizedQuery
              ? `匹配 ${visibleCases.length} / ${showAll ? cases.length : currentCount} 位客户`
              : showAll
                ? `全部阶段 · 共 ${cases.length} 位客户`
                : `当前 ${activeTask.code} · ${currentCount} 位客户`}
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
        {visibleCases.length === 0 ? (
          <div className="dept-rec-empty">
            <b>{normalizedQuery ? '未找到匹配客户' : '暂无已记录客户'}</b>
            <span>
              {normalizedQuery
                ? `没有包含「${keyword.trim()}」的姓名、手机号、微信或记录内容`
                : '在中间表单填写 A / B / C 并保存，可连续登记多位客户并逐阶段推进。'}
            </span>
          </div>
        ) : (
          visibleCases.map((item) => {
            const curIdx = tasks.findIndex((t) => t.id === item.currentTaskId)
            const curTask = taskById.get(item.currentTaskId)
            const nextTask = curIdx >= 0 && curIdx < tasks.length - 1 ? tasks[curIdx + 1] : null
            const curAllowed = curTask ? canAccessTask(curTask.id, curTask.dept) : false
            const isSelected = item.id === activeCaseId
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
                className={`dept-rec-card is-tone-${recTone}${isSelected ? ' is-selected' : ''}`}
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
                      {curTask ? `${curTask.code} ${curTask.name}` : '待定'}
                    </span>
                  </div>
                </div>

                <div
                  className="dept-rec-steps cursor-pointer"
                  title="点击查看客户完整详情"
                  onClick={() => setDetailCaseId(item.id)}
                >
                  {previewEntries.map(({ task: stTask, data }) => {
                    const isL1 = stTask.dept === 'zhaoshang' && stTask.code === 'L1'
                    const text = isL1
                      ? [
                          data.a ? `电话:${data.a}` : '',
                          data.note ? `线索卡:${data.note}` : '',
                          data.assignee ? `分配:${data.assignee}` : ''
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : [
                          data.a ? `A:${data.a}` : '',
                          data.b ? `B:${data.b}` : '',
                          data.c ? `C:${data.c}` : ''
                        ]
                          .filter(Boolean)
                          .join(' · ') || data.note
                    return (
                      <div key={stTask.id} className="dept-rec-step">
                        <span className="dept-rec-step-code">{stTask.code}</span>
                        <span className="dept-rec-step-vals">{text}</span>
                      </div>
                    )
                  })}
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
          })
        )}
      </div>

      <CustomerDetailModal
        customerCase={detailCase}
        allTasks={allDeptTasks ?? tasks}
        onClose={() => setDetailCaseId(null)}
        onReturnCurrentStage={onReturnCurrentStage}
      />
    </aside>
  )
}

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { Button } from '@/components/ui/button'
import { formatDateISO, usePeixunGanttStore } from '@/data/peixun-gantt'
import { useStoresStore } from '@/data/stores'
import {
  createExamAssignment,
  deleteExamAssignment,
  deleteExamQuestion,
  upsertExamQuestion,
  useTrainingExamStore,
  type ExamQuestion,
  type ExamQuestionType
} from '@/data/training-exam'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

function addDaysIso(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export default function ExamBankManagePanel() {
  const examState = useTrainingExamStore()
  const stores = useStoresStore()
  const ganttItems = usePeixunGanttStore()
  const session = getSession()

  const [subTab, setSubTab] = useState<'assign' | 'bank'>('assign')

  /* ---------- 下发考试表单 ---------- */
  const [assignTitle, setAssignTitle] = useState('')
  const [selectedStoreNames, setSelectedStoreNames] = useState<string[]>([])
  const [allStoresMode, setAllStoresMode] = useState(false)
  const [storeKeyword, setStoreKeyword] = useState('')
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(() =>
    examState.questions.map((q) => q.id)
  )
  const [passScore, setPassScore] = useState(80)
  const [durationMinutes, setDurationMinutes] = useState(30)
  const [deadlineDays, setDeadlineDays] = useState(7)

  /* 今日为培训最后一天（endDate === today）的门店集合，自动置顶 */
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const lastDayStoreNameSet = useMemo(() => {
    const set = new Set<string>()
    for (const item of ganttItems) {
      if (item.completed) continue
      if (item.endDate === todayIso && item.storeName.trim()) {
        set.add(item.storeName.trim())
      }
    }
    return set
  }, [ganttItems, todayIso])

  const lastDayStores = useMemo(
    () => Array.from(lastDayStoreNameSet),
    [lastDayStoreNameSet]
  )

  /* ---------- 题库新建/编辑表单 ---------- */
  const [editingId, setEditingId] = useState<string | null>(null)
  const [qType, setQType] = useState<ExamQuestionType>('judge')
  const [qCategory, setQCategory] = useState('食品安全')
  const [qPrompt, setQPrompt] = useState('')
  const [qOptions, setQOptions] = useState<string[]>(['正确', '错误'])
  const [qCorrectIndex, setQCorrectIndex] = useState(0)
  const [qExplanation, setQExplanation] = useState('')

  const filteredStores = useMemo(() => {
    const kw = storeKeyword.trim().toLowerCase()
    const base = kw
      ? stores.filter(
          (s) =>
            s.name.toLowerCase().includes(kw) ||
            s.city.toLowerCase().includes(kw) ||
            s.province.toLowerCase().includes(kw)
        )
      : stores
    /* 将今日最后一天培训门店置顶排序 */
    return [...base].sort((a, b) => {
      const aPin = lastDayStoreNameSet.has(a.name) ? 0 : 1
      const bPin = lastDayStoreNameSet.has(b.name) ? 0 : 1
      return aPin - bPin
    })
  }, [stores, storeKeyword, lastDayStoreNameSet])

  function selectAllLastDayStores(): void {
    if (lastDayStores.length === 0) {
      toast('今日暂无培训最后一天的门店', 'info')
      return
    }
    setAllStoresMode(false)
    setSelectedStoreNames(lastDayStores)
  }

  function toggleStore(name: string): void {
    setAllStoresMode(false)
    setSelectedStoreNames((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    )
  }

  function toggleQuestion(id: string): void {
    setSelectedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  function handleDispatchExam(): void {
    const title = assignTitle.trim()
    if (!title) {
      toast('请填写考试名称', 'error')
      return
    }
    if (!allStoresMode && selectedStoreNames.length === 0) {
      toast('请选择至少一家目标门店或切换为全部门店', 'error')
      return
    }
    const validIds = selectedQuestionIds.filter((id) =>
      examState.questions.some((q) => q.id === id)
    )
    if (validIds.length === 0) {
      toast('请至少勾选 1 道考试题目', 'error')
      return
    }
    createExamAssignment({
      title,
      targetStores: allStoresMode ? [] : selectedStoreNames,
      questionIds: validIds,
      passScore,
      durationMinutes,
      deadline: addDaysIso(deadlineDays),
      createdBy: session?.displayName ?? '总部培训部'
    })
    setAssignTitle('')
    setSelectedStoreNames([])
    setAllStoresMode(false)
    toast('防切屏考试已下发至目标门店「待考核」', 'success')
  }

  function handleSwitchQType(next: ExamQuestionType): void {
    setQType(next)
    if (next === 'judge') {
      setQOptions(['正确', '错误'])
      setQCorrectIndex(0)
    } else {
      setQOptions((prev) => (prev.length >= 4 ? prev : ['', '', '', '']))
      setQCorrectIndex(0)
    }
  }

  function handleEditQuestion(q: ExamQuestion): void {
    setEditingId(q.id)
    setQType(q.type)
    setQCategory(q.category || '食品安全')
    setQPrompt(q.prompt)
    setQOptions(q.type === 'judge' ? ['正确', '错误'] : [...q.options])
    setQCorrectIndex(q.correctIndex)
    setQExplanation(q.explanation || '')
  }

  function resetQuestionForm(): void {
    setEditingId(null)
    setQType('judge')
    setQPrompt('')
    setQOptions(['正确', '错误'])
    setQCorrectIndex(0)
    setQExplanation('')
  }

  function handleSaveQuestion(): void {
    const prompt = qPrompt.trim()
    if (!prompt) {
      toast('请填写题干内容', 'error')
      return
    }
    const cleanOptions =
      qType === 'judge'
        ? ['正确', '错误']
        : qOptions.map((o) => o.trim()).filter(Boolean)
    if (qType === 'single' && cleanOptions.length < 2) {
      toast('单选题至少填写 2 个选项', 'error')
      return
    }
    const nextId = editingId ?? `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    upsertExamQuestion({
      id: nextId,
      type: qType,
      category: qCategory.trim() || '综合',
      prompt,
      options: cleanOptions,
      correctIndex: Math.min(qCorrectIndex, cleanOptions.length - 1),
      explanation: qExplanation.trim() || undefined
    })
    if (!editingId) {
      setSelectedQuestionIds((prev) => [nextId, ...prev])
    }
    toast(editingId ? '题目已更新' : '已加入考核题库', 'success')
    resetQuestionForm()
  }

  return (
    <div className="space-y-4">
      {/* 二级分段切换：定向下发考试 / 题库管理 */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--neutral-3)]/55 p-1.5">
        {(
          [
            { key: 'assign', label: '下发考试', count: examState.assignments.length },
            { key: 'bank', label: '考核题库', count: examState.questions.length }
          ] as const
        ).map((tab) => {
          const active = subTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`relative rounded-xl px-4 py-2 text-center text-[12.5px] font-semibold transition-colors active:scale-[0.985] ${
                active
                  ? 'text-[var(--primary-foreground)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="exam-manage-subtab-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-xl bg-[var(--primary)] shadow-xs"
                />
              ) : null}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--neutral-4)] text-[var(--min-ink-2)]'
                  }`}
                >
                  {tab.count}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {subTab === 'assign' ? (
        <div className="space-y-4">
          {/* 下发考试卡片 */}
          <div className="space-y-4 rounded-2xl bg-[var(--neutral-3)]/55 p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto_auto]">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--min-ink-3)]">考试名称</span>
                <input
                  type="text"
                  placeholder="例如：结业综合考核"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  className="w-full rounded-xl bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--min-ink)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                />
              </label>

              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--min-ink-3)]">考试限时</span>
                <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
                  {[15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMinutes(m)}
                      className={`rounded-lg px-2 py-1 text-[11.5px] font-semibold tabular-nums transition ${
                        durationMinutes === m
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {m}分
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--min-ink-3)]">及格线</span>
                <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
                  {[60, 80, 90].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPassScore(s)}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums transition ${
                        passScore === s
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {s}分
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="block text-[11px] font-medium text-[var(--min-ink-3)]">有效期</span>
                <div className="flex items-center gap-1 rounded-xl bg-[var(--surface)] p-1">
                  {[3, 7, 15].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDeadlineDays(d)}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold tabular-nums transition ${
                        deadlineDays === d
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {d}天
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 选择目标门店（今日最后一天培训门店置顶） */}
            <div className="space-y-2.5 rounded-2xl bg-[var(--surface)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--min-ink)]">
                  下发门店
                  <span className="ml-1.5 text-[11px] font-medium text-[var(--min-ink-3)]">
                    {allStoresMode ? '全部门店' : `已选 ${selectedStoreNames.length} 家`}
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllLastDayStores}
                    className="rounded-full bg-[var(--min-coral-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-coral-ink)] transition hover:opacity-90 active:scale-95"
                  >
                    置顶：今日最后一天门店 ({lastDayStores.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAllStoresMode((v) => !v)
                      setSelectedStoreNames([])
                    }}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      allStoresMode
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                    }`}
                  >
                    全部门店
                  </button>
                  <input
                    type="text"
                    value={storeKeyword}
                    onChange={(e) => setStoreKeyword(e.target.value)}
                    placeholder="搜索门店/城市"
                    className="w-36 rounded-full bg-[var(--neutral-3)]/70 px-3 py-1 text-[11px] text-[var(--min-ink)] outline-none focus:bg-[var(--neutral-3)]"
                  />
                </div>
              </div>

              {lastDayStores.length > 0 ? (
                <div className="space-y-1.5 rounded-xl bg-[var(--min-coral-soft)]/45 p-2.5">
                  <span className="text-[11px] font-semibold text-[var(--min-coral-ink)]">
                    今日培训最后一天（已置顶）
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {lastDayStores.map((name) => {
                      const picked = allStoresMode || selectedStoreNames.includes(name)
                      return (
                        <button
                          key={`pin-${name}`}
                          type="button"
                          onClick={() => toggleStore(name)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                            picked
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'bg-[var(--surface)] text-[var(--min-ink)] hover:bg-[var(--neutral-3)]'
                          }`}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <div className="flex max-h-[120px] flex-wrap gap-1.5 overflow-y-auto pt-0.5">
                {filteredStores.slice(0, 40).map((store) => {
                  const picked = allStoresMode || selectedStoreNames.includes(store.name)
                  const isPinned = lastDayStoreNameSet.has(store.name)
                  return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => toggleStore(store.name)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
                        picked
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : isPinned
                            ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                            : 'bg-[var(--neutral-3)]/65 text-[var(--min-ink-2)] hover:bg-[var(--neutral-4)]'
                      }`}
                    >
                      {store.name}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 勾选考试题目 */}
            <div className="space-y-2 rounded-2xl bg-[var(--surface)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--min-ink)]">
                  选择考题
                  <span className="ml-1.5 text-[11px] font-medium tabular-nums text-[var(--min-ink-3)]">
                    {selectedQuestionIds.length} / {examState.questions.length}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedQuestionIds(
                      selectedQuestionIds.length === examState.questions.length
                        ? []
                        : examState.questions.map((q) => q.id)
                    )
                  }
                  className="text-[11px] font-semibold text-[var(--primary)] hover:opacity-80"
                >
                  {selectedQuestionIds.length === examState.questions.length ? '清空' : '全选题库'}
                </button>
              </div>
              <div className="max-h-[156px] space-y-1.5 overflow-y-auto">
                {examState.questions.map((q) => {
                  const checked = selectedQuestionIds.includes(q.id)
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => toggleQuestion(q.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12px] transition ${
                        checked
                          ? 'bg-[var(--primary)]/10 text-[var(--min-ink)]'
                          : 'bg-[var(--neutral-3)]/45 text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]/75'
                      }`}
                    >
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded text-[10px] font-bold ${
                          checked
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--surface)] text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                      <span className="shrink-0 rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-ink-3)]">
                        {q.type === 'judge' ? '判断' : '单选'}
                      </span>
                      <span className="truncate">{q.prompt}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[var(--min-ink-2)]">
                <span className="rounded-full bg-[var(--min-coral-soft)] px-2.5 py-0.5 text-[var(--min-coral-ink)]">
                  防切屏 · 首次切屏判失败
                </span>
                <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[var(--min-ink-2)]">
                  限时 {durationMinutes} 分钟 · 不可重考
                </span>
              </div>
              <Button type="button" size="sm" onClick={handleDispatchExam}>
                下发至门店待考核
              </Button>
            </div>
          </div>

          {/* 已下发考试记录 */}
          <div className="space-y-2.5">
            <p className="text-[12px] font-semibold text-[var(--min-ink)]">已下发考试</p>
            {examState.assignments.length === 0 ? (
              <div className="rounded-2xl bg-[var(--neutral-3)]/45 p-6 text-center text-[12px] text-[var(--min-ink-3)]">
                暂无已下发考试
              </div>
            ) : (
              examState.assignments.map((a) => {
                const subs = examState.submissions.filter((s) => s.assignmentId === a.id)
                const passCount = subs.filter((s) => s.passed).length
                const cheatCount = subs.filter((s) => s.status === 'cheated').length
                return (
                  <div
                    key={a.id}
                    className="space-y-2 rounded-2xl bg-[var(--surface)] px-4 py-3.5 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.12)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-[13px] font-semibold text-[var(--min-ink)]">
                          {a.title}
                        </p>
                        <p className="truncate text-[11px] text-[var(--min-ink-3)]">
                          {a.targetStores.length === 0
                            ? '全部门店'
                            : a.targetStores.slice(0, 3).join('、') +
                              (a.targetStores.length > 3 ? ` 等 ${a.targetStores.length} 店` : '')}{' '}
                          · {a.questionIds.length} 题 · 限时 {a.durationMinutes} 分钟 · {a.passScore}{' '}
                          分及格 · 截止 {a.deadline}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-ink-2)]">
                          通过 {passCount} / 提交 {subs.length}
                        </span>
                        {cheatCount > 0 ? (
                          <span className="rounded-full bg-[var(--min-coral-soft)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                            切屏失败 {cheatCount}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            deleteExamAssignment(a.id)
                            toast('已撤回该考试任务', 'info')
                          }}
                          className="text-[11px] text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                    {subs.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {subs.slice(0, 8).map((sub) => (
                          <span
                            key={sub.id}
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                              sub.status === 'passed'
                                ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                            }`}
                          >
                            {sub.storeName} · {sub.learnerName}：
                            {sub.status === 'cheated'
                              ? '切屏失败'
                              : `${sub.score}分${sub.passed ? '（通过）' : '（未及格）'}`}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })
            )}
          </div>
        </div>
      ) : (
        /* ---------- 题库维护 ---------- */
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl bg-[var(--neutral-3)]/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                {editingId ? '编辑题目' : '新增考核题目'}
              </span>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { key: 'judge', label: '判断题' },
                    { key: 'single', label: '单选题' }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSwitchQType(t.key)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      qType === t.key
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--surface)] text-[var(--min-ink-2)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <input
                  type="text"
                  value={qCategory}
                  onChange={(e) => setQCategory(e.target.value)}
                  placeholder="分类标签"
                  className="w-24 rounded-lg bg-[var(--surface)] px-2.5 py-1 text-[11px] text-[var(--min-ink)] outline-none"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={qPrompt}
              onChange={(e) => setQPrompt(e.target.value)}
              placeholder="输入题干内容..."
              className="w-full resize-none rounded-xl bg-[var(--surface)] px-3 py-2 text-[12.5px] text-[var(--min-ink)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
            />

            <div className="space-y-1.5">
              {qOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQCorrectIndex(idx)}
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-bold transition ${
                      qCorrectIndex === idx
                        ? 'bg-[var(--primary)] text-white'
                        : 'bg-[var(--surface)] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                    }`}
                    title="设为正确答案"
                  >
                    {String.fromCharCode(65 + idx)}
                  </button>
                  <input
                    type="text"
                    disabled={qType === 'judge'}
                    value={opt}
                    onChange={(e) =>
                      setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`选项 ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 rounded-xl bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--min-ink)] outline-none disabled:opacity-80"
                  />
                </div>
              ))}
            </div>

            <input
              type="text"
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder="答案解析（选填）"
              className="w-full rounded-xl bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--min-ink)] outline-none"
            />

            <div className="flex justify-end gap-2">
              {editingId ? (
                <Button type="button" size="sm" variant="outline" onClick={resetQuestionForm}>
                  取消编辑
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={handleSaveQuestion}>
                {editingId ? '保存修改' : '添加至题库'}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {examState.questions.map((q, idx) => (
              <div
                key={q.id}
                className="flex items-start justify-between gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.12)]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold tabular-nums text-[var(--min-ink-3)]">
                      {idx + 1}.
                    </span>
                    <span className="rounded bg-[var(--neutral-3)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-ink-2)]">
                      {q.type === 'judge' ? '判断' : '单选'}
                    </span>
                    {q.category ? (
                      <span className="text-[10.5px] text-[var(--min-ink-3)]">{q.category}</span>
                    ) : null}
                  </div>
                  <p className="text-[12.5px] font-medium text-[var(--min-ink)]">{q.prompt}</p>
                  <p className="text-[11px] text-[var(--min-ink-3)]">
                    正确答案：{q.options[q.correctIndex] ?? '-'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditQuestion(q)}
                    className="rounded-lg bg-[var(--neutral-3)]/75 px-2.5 py-1 text-[11px] font-semibold text-[var(--min-ink-2)] hover:text-[var(--min-ink)]"
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteExamQuestion(q.id)
                      toast('已删除题目', 'info')
                    }}
                    className="grid h-7 w-7 place-items-center rounded-lg text-[var(--min-ink-3)] hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)]"
                    aria-label="删除题目"
                  >
                    <Ico name="trash" size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

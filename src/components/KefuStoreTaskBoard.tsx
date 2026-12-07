import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { updateStoreRecord, useStoresStore, type StoreRecord } from '@/data/stores'
import { toast } from '@/lib/toast'

interface StoreMilestoneTask {
  id: string
  title: string
  stageName: string // 所属当前阶段（点击左侧时间线匹配）
  nextStage: string // 完成后进到的下一阶段（图二绑定关系）
  daysBeforeOpen: number
  dueDate: string // YYYY-MM-DD
  assignee: string
  done: boolean
}

const STORAGE_KEY = 'bonbon:kefu-store-tasks:v2'

const DEFAULT_MILESTONES: ReadonlyArray<{
  key: string
  title: string
  stageName: string
  nextStage: string
  daysBeforeOpen: number
}> = [
  { key: 'design', title: '图纸已出', stageName: '设计阶段', nextStage: '首批阶段', daysBeforeOpen: 30 },
  { key: 'first-batch', title: '首批已做', stageName: '首批阶段', nextStage: '建档资料', daysBeforeOpen: 20 },
  { key: 'profile', title: '建档资料', stageName: '建档资料', nextStage: '到货时间', daysBeforeOpen: 25 },
  { key: 'arrival', title: '到货时间给到', stageName: '到货时间', nextStage: '发货阶段', daysBeforeOpen: 20 },
  { key: 'shipping', title: '物料均已发出', stageName: '发货阶段', nextStage: '广告物料', daysBeforeOpen: 10 },
  { key: 'ads', title: '广告物料已发', stageName: '广告物料', nextStage: '开业准备', daysBeforeOpen: 7 },
  { key: 'opening', title: '是否开业？', stageName: '开业准备', nextStage: '已开业', daysBeforeOpen: 1 }
]

const STAGE_STYLE: Record<string, { bar: string; pillBg: string; pillInk: string; dot: string }> = {
  设计阶段: { bar: '#0ea5e9', pillBg: 'rgba(14, 165, 233, 0.14)', pillInk: '#0369a1', dot: '#0ea5e9' },
  首批阶段: { bar: '#3b82f6', pillBg: 'rgba(59, 130, 246, 0.14)', pillInk: '#1d4ed8', dot: '#3b82f6' },
  建档资料: { bar: '#8b5cf6', pillBg: 'rgba(139, 92, 246, 0.14)', pillInk: '#6d28d9', dot: '#8b5cf6' },
  到货时间: { bar: '#14b8a6', pillBg: 'rgba(20, 184, 166, 0.14)', pillInk: '#0f766e', dot: '#14b8a6' },
  发货阶段: { bar: '#f97316', pillBg: 'rgba(249, 115, 22, 0.14)', pillInk: '#c2410c', dot: '#f97316' },
  广告物料: { bar: '#ec4899', pillBg: 'rgba(236, 72, 153, 0.14)', pillInk: '#be185d', dot: '#ec4899' },
  开业准备: { bar: '#a855f7', pillBg: 'rgba(168, 85, 247, 0.14)', pillInk: '#7e22ce', dot: '#a855f7' },
  已开业: { bar: '#10b981', pillBg: 'rgba(16, 185, 129, 0.14)', pillInk: '#047857', dot: '#10b981' }
}

function formatYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatMd(ymd: string): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return ymd
  return `${Number(m[2])}月${Number(m[3])}日`
}

function addDays(ymd: string, delta: number): string {
  const base = new Date(`${ymd}T00:00:00`)
  if (Number.isNaN(base.getTime())) return ymd
  base.setDate(base.getDate() + delta)
  return formatYmd(base)
}

function diffDaysFromToday(ymd: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(`${ymd}T00:00:00`)
  if (Number.isNaN(target.getTime())) return 0
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
}

function resolveTargetOpenDate(store: StoreRecord): string {
  if (store.openedAt && /^\d{4}-\d{2}-\d{2}$/.test(store.openedAt.trim())) {
    return store.openedAt.trim()
  }
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 18)
  return formatYmd(d)
}

function buildDefaultTasks(store: StoreRecord): StoreMilestoneTask[] {
  const openDate = resolveTargetOpenDate(store)
  const assignee = store.regionalManager?.trim() || store.bizManager?.trim() || '客服专员'
  return DEFAULT_MILESTONES.map((item) => ({
    id: `${store.id}:${item.key}`,
    title: item.title,
    stageName: item.stageName,
    nextStage: item.nextStage,
    daysBeforeOpen: item.daysBeforeOpen,
    dueDate: addDays(openDate, -item.daysBeforeOpen),
    assignee,
    done: false
  }))
}

function readTaskMap(): Record<string, StoreMilestoneTask[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StoreMilestoneTask[]>)
      : {}
  } catch {
    return {}
  }
}

export interface KefuStoreTaskBoardProps {
  activeStageName?: string
  headerRight?: React.ReactNode
}

export function KefuStoreTaskBoard({ activeStageName, headerRight }: KefuStoreTaskBoardProps) {
  const stores = useStoresStore()
  const preparingStores = useMemo(
    () => stores.filter((s) => s.status === '筹备中'),
    [stores]
  )

  const [taskMap, setTaskMap] = useState<Record<string, StoreMilestoneTask[]>>(readTaskMap)
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({})
  const [editingTaskKey, setEditingTaskKey] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editAssignee, setEditAssignee] = useState('')

  const toggleStoreExpand = (storeId: string) => {
    setExpandedMap((prev) => ({ ...prev, [storeId]: !prev[storeId] }))
  }

  const persistTaskMap = (next: Record<string, StoreMilestoneTask[]>) => {
    setTaskMap(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
  }

  const getStoreTasks = (store: StoreRecord): StoreMilestoneTask[] => {
    return taskMap[store.id] ?? buildDefaultTasks(store)
  }

  const getStoreCurrentStage = (tasks: StoreMilestoneTask[]): string => {
    return tasks.find((t) => !t.done)?.stageName ?? '已开业'
  }

  /* 点击左侧时间线节点：中间仅展示当前处于该阶段（尚未完成）的筹建门店 */
  const matchedStores = useMemo(() => {
    return preparingStores.filter((store) => {
      const tasks = taskMap[store.id] ?? buildDefaultTasks(store)
      const pendingTasks = tasks.filter((t) => !t.done)
      if (pendingTasks.length === 0) return false
      if (!activeStageName) return true
      return getStoreCurrentStage(tasks) === activeStageName
    })
  }, [preparingStores, taskMap, activeStageName])

  const updateStoreTasks = (
    store: StoreRecord,
    updater: (prev: StoreMilestoneTask[]) => StoreMilestoneTask[]
  ) => {
    const current = getStoreTasks(store)
    persistTaskMap({ ...taskMap, [store.id]: updater(current) })
  }

  const handleCompleteTask = (store: StoreRecord, task: StoreMilestoneTask) => {
    const isOpeningStep = task.nextStage === '已开业'
    updateStoreTasks(store, (list) =>
      list.map((t) => (t.id === task.id ? { ...t, done: true } : t))
    )

    if (isOpeningStep) {
      const { id: _ignoreId, ...rest } = store
      void _ignoreId
      updateStoreRecord(store.id, {
        ...rest,
        status: '营业中',
        openedAt: store.openedAt && store.openedAt !== '-' ? store.openedAt : formatYmd(new Date())
      })
      toast(`🎉 「${store.name}」已确认开业，全门店管理状态已同步变更为「营业中」`, 'success')
      return
    }

    toast(`「${store.name}」已完成「${task.title}」，自动进入「${task.nextStage}」`, 'success')
  }

  const handlePostpone = (store: StoreRecord, taskId: string) => {
    updateStoreTasks(store, (list) =>
      list.map((t) => (t.id === taskId ? { ...t, dueDate: addDays(t.dueDate, 3) } : t))
    )
    toast('已将截止日期顺延 3 天', 'success')
  }

  const handleDeleteTask = (store: StoreRecord, taskId: string) => {
    updateStoreTasks(store, (list) => list.filter((t) => t.id !== taskId))
    toast('已删除该任务项', 'info')
  }

  const startEdit = (task: StoreMilestoneTask) => {
    setEditingTaskKey(task.id)
    setEditTitle(task.title)
    setEditDate(task.dueDate)
    setEditAssignee(task.assignee)
  }

  const saveEdit = (store: StoreRecord, taskId: string) => {
    if (!editTitle.trim()) return
    updateStoreTasks(store, (list) =>
      list.map((t) =>
        t.id === taskId
          ? {
              ...t,
              title: editTitle.trim(),
              dueDate: editDate || t.dueDate,
              assignee: editAssignee.trim() || t.assignee
            }
          : t
      )
    )
    setEditingTaskKey(null)
    toast('任务已更新', 'success')
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] pb-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-bold text-[var(--min-ink)]">
              {activeStageName ? `${activeStageName} · 未完成门店` : '筹建门店任务进度'}
            </h3>
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              {matchedStores.length} 家
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--min-ink-3)]">
            完成当前任务自动流转至下一阶段；完成「是否开业？」后自动将全门店管理状态切换为「营业中」
          </p>
        </div>
        {headerRight ? <div className="flex items-center">{headerRight}</div> : null}
      </div>

      {matchedStores.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--min-pod)] p-8 text-center">
          <p className="text-[13px] font-semibold text-[var(--min-ink)]">
            {activeStageName ? `「${activeStageName}」暂无未完成的筹建门店` : '暂无未完成的筹备中门店'}
          </p>
          <p className="mt-1 text-[11.5px] text-[var(--min-ink-3)]">
            请点击左侧其他时间线阶段查看，或在下方「推送展示」一键新增筹备中门店。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {matchedStores.map((store) => {
            const allTasks = getStoreTasks(store)
            const pendingTasks = allTasks.filter((t) => !t.done)
            const doneCount = allTasks.length - pendingTasks.length
            const pendingCount = pendingTasks.length
            const overdueCount = pendingTasks.filter(
              (t) => diffDaysFromToday(t.dueDate) < 0
            ).length
            const pct = allTasks.length > 0 ? Math.round((doneCount / allTasks.length) * 100) : 0
            const openDate = resolveTargetOpenDate(store)
            const daysToOpen = diffDaysFromToday(openDate)
            const currentStage = getStoreCurrentStage(allTasks)
            const isExpanded = Boolean(expandedMap[store.id])
            const managerName =
              store.regionalManager?.trim() || store.bizManager?.trim() || '未指派'

            return (
              <div
                key={store.id}
                className={`relative overflow-hidden rounded-2xl border transition-[border-color,box-shadow,background-color,transform] duration-300 ${
                  isExpanded
                    ? 'border-[var(--min-blue)] bg-[var(--surface)] shadow-[0_14px_32px_-16px_rgba(37,99,235,0.28)]'
                    : 'border-[var(--line-soft)] bg-[var(--min-pod)] hover:-translate-y-0.5 hover:border-[var(--line)] hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.18)]'
                }`}
              >
                <AnimatePresence>
                  {isExpanded ? (
                    <motion.span
                      key="expanded-badge"
                      initial={{ opacity: 0, y: -8, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.9 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                      className="pointer-events-none absolute right-3 top-0 z-10 rounded-b-lg bg-[var(--min-blue)] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs"
                    >
                      展开中
                    </motion.span>
                  ) : null}
                </AnimatePresence>

                {/* 门店汇总头部（点击平滑展开/收起） */}
                <button
                  type="button"
                  onClick={() => toggleStoreExpand(store.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          STAGE_STYLE[currentStage]?.dot ?? 'var(--min-blue)'
                      }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-bold text-[var(--min-ink)]">
                        {store.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--min-ink-3)]">
                        {[store.province || store.city, currentStage].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--line-soft)]">
                        <div
                          className="h-full rounded-full bg-[var(--min-blue)] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11.5px] font-semibold tabular-nums text-[var(--min-ink-2)]">
                        {pct}%
                      </span>
                      <span className="text-[11px] text-[var(--min-ink-3)]">
                        未完成 {pendingCount}
                      </span>
                      {overdueCount > 0 ? (
                        <span className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                          逾期 {overdueCount}
                        </span>
                      ) : null}
                    </div>

                    <div className="text-right">
                      <div className="text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)]">
                        {formatMd(openDate)}
                      </div>
                      <div className="text-[10px] text-[var(--min-ink-3)]">
                        {daysToOpen >= 0 ? `${daysToOpen} 天后` : `已超 ${Math.abs(daysToOpen)} 天`}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--min-blue-soft)] text-[10.5px] font-bold text-[var(--min-blue-ink)]">
                        {managerName.slice(0, 1)}
                      </span>
                      <span className="max-w-[56px] truncate text-[11.5px] font-medium text-[var(--min-ink-2)]">
                        {managerName}
                      </span>
                      <motion.span
                        animate={{ rotate: isExpanded ? 180 : 0 }}
                        transition={{ type: 'spring', stiffness: 340, damping: 24 }}
                        className="ml-1 inline-flex text-[var(--min-ink-3)]"
                      >
                        <Ico name="chevron-down" size={14} />
                      </motion.span>
                    </div>
                  </div>
                </button>

                {/* 动态展开未完成任务列表（依次陆续弹入 + 平滑收起 + 悬浮弹起） */}
                <AnimatePresence initial={false}>
                  {isExpanded ? (
                    <motion.div
                      key="body"
                      initial="closed"
                      animate="open"
                      exit="closed"
                      variants={{
                        closed: {
                          height: 0,
                          opacity: 0,
                          transition: {
                            duration: 0.42,
                            ease: [0.4, 0, 0.2, 1],
                            when: 'afterChildren',
                            staggerChildren: 0.045,
                            staggerDirection: -1
                          }
                        },
                        open: {
                          height: 'auto',
                          opacity: 1,
                          transition: {
                            duration: 0.56,
                            ease: [0.16, 1, 0.3, 1],
                            staggerChildren: 0.095,
                            delayChildren: 0.06
                          }
                        }
                      }}
                      className="overflow-hidden border-t border-[var(--line-soft)]"
                    >
                      <div className="space-y-2.5 bg-[var(--min-pod-soft,var(--min-pod))] p-3.5">
                        {pendingTasks.map((task) => {
                          const delta = diffDaysFromToday(task.dueDate)
                          const isOverdue = delta < 0
                          const nextStyle = STAGE_STYLE[task.nextStage] ?? STAGE_STYLE['设计阶段']
                          const barColor = isOverdue ? '#ef4444' : nextStyle.bar
                          const isEditing = editingTaskKey === task.id
                          const isOpeningStep = task.nextStage === '已开业'

                          return (
                            <motion.div
                              key={task.id}
                              variants={{
                                closed: {
                                  opacity: 0,
                                  y: 16,
                                  scale: 0.95,
                                  transition: { duration: 0.24, ease: 'easeInOut' }
                                },
                                open: {
                                  opacity: 1,
                                  y: 0,
                                  scale: 1,
                                  transition: { type: 'spring', stiffness: 210, damping: 24, mass: 1.05 }
                                }
                              }}
                              whileHover={
                                isEditing
                                  ? undefined
                                  : {
                                      y: -3,
                                      scale: 1.012,
                                      transition: { type: 'spring', stiffness: 420, damping: 20 }
                                    }
                              }
                              className={`relative flex flex-wrap items-center justify-between gap-2.5 rounded-xl border bg-[var(--surface)] py-2.5 pl-4 pr-3 transition-[border-color,box-shadow] duration-200 hover:shadow-[0_12px_24px_-12px_rgba(15,23,42,0.2)] dark:hover:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)] ${
                                isOverdue
                                  ? 'border-rose-300/70 hover:border-rose-400/90 dark:border-rose-500/35'
                                  : 'border-[var(--line-soft)] hover:border-[var(--min-blue)]/45'
                              }`}
                            >
                              <span
                                className="absolute bottom-2 left-1.5 top-2 w-1 rounded-full"
                                style={{ backgroundColor: barColor }}
                              />

                              {isEditing ? (
                                <div className="flex flex-1 flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    className="w-36 rounded-lg border border-[var(--line)] bg-[var(--min-pod)] px-2 py-1 text-[12px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                                  />
                                  <input
                                    type="date"
                                    value={editDate}
                                    onChange={(e) => setEditDate(e.target.value)}
                                    className="rounded-lg border border-[var(--line)] bg-[var(--min-pod)] px-2 py-1 text-[11.5px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                                  />
                                  <input
                                    type="text"
                                    value={editAssignee}
                                    onChange={(e) => setEditAssignee(e.target.value)}
                                    placeholder="负责人"
                                    className="w-24 rounded-lg border border-[var(--line)] bg-[var(--min-pod)] px-2 py-1 text-[11.5px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => saveEdit(store, task.id)}
                                    className="rounded-lg bg-[var(--min-blue)] px-2.5 py-1 text-[11px] font-semibold text-white"
                                  >
                                    保存
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTaskKey(null)}
                                    className="rounded-lg border border-[var(--line-soft)] px-2 py-1 text-[11px] text-[var(--min-ink-2)]"
                                  >
                                    取消
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[12.5px] font-bold text-[var(--min-ink)]">
                                        {task.title}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      <span
                                        className="rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
                                        style={{
                                          backgroundColor: nextStyle.pillBg,
                                          color: nextStyle.pillInk
                                        }}
                                        title={`完成后进到：${task.nextStage}`}
                                      >
                                        {task.nextStage}
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[var(--min-ink-2)]">
                                        <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--min-pod)] text-[9.5px] font-bold text-[var(--min-ink-2)]">
                                          {task.assignee.slice(0, 1)}
                                        </span>
                                        {task.assignee}
                                      </span>
                                      <span
                                        className={`tabular-nums ${
                                          isOverdue
                                            ? 'font-semibold text-rose-600 dark:text-rose-400'
                                            : 'text-[var(--min-ink-3)]'
                                        }`}
                                      >
                                        {formatMd(task.dueDate)} · 开业前 {task.daysBeforeOpen} 天 ·{' '}
                                        {isOverdue ? `逾期 ${Math.abs(delta)} 天` : `${delta} 天后`}
                                        {' · '}距开业 {daysToOpen >= 0 ? `${daysToOpen} 天` : '0 天'}
                                      </span>
                                      <span
                                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                          isOverdue
                                            ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                                            : 'bg-[var(--min-pod)] text-[var(--min-ink-3)]'
                                        }`}
                                      >
                                        {isOverdue ? '已逾期' : '未完成'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => handlePostpone(store, task.id)}
                                      className="rounded-full bg-amber-500/12 px-2 py-0.5 font-semibold text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-400"
                                    >
                                      +3天
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleCompleteTask(store, task)}
                                      className={`inline-flex items-center gap-1 font-semibold transition-colors ${
                                        isOpeningStep
                                          ? 'rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400'
                                          : 'text-[var(--min-blue-ink)] hover:opacity-80'
                                      }`}
                                    >
                                      <span>{isOpeningStep ? '确认开业' : '○ 完成'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => startEdit(task)}
                                      className="font-medium text-[var(--min-ink-2)] hover:text-[var(--min-ink)]"
                                    >
                                      编辑
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTask(store, task.id)}
                                      className="font-medium text-rose-500 hover:text-rose-600"
                                    >
                                      删除
                                    </button>
                                  </div>
                                </>
                              )}
                            </motion.div>
                          )
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

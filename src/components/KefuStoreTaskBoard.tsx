import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { StoreFilingModal } from '@/components/StoreFilingModal'
import { useStoreFilings } from '@/data/kefu-filing'
import { updateStoreRecord, useStoresStore, type StoreRecord } from '@/data/stores'
import { toast } from '@/lib/toast'

interface MilestoneBranch {
  key: string
  title: string
  icon: IconName
}

interface MilestoneRule {
  key: string
  title: string
  icon: IconName
  stageName: string
  nextStage: string
  daysBeforeOpen: number
  branches?: ReadonlyArray<MilestoneBranch>
}

interface StoreMilestoneTask {
  id: string
  title: string
  stageName: string // 所属当前阶段（点击左侧时间线匹配）
  nextStage: string // 完成后进到的下一阶段（图二绑定关系）
  daysBeforeOpen: number
  dueDate: string // YYYY-MM-DD
  done: boolean
  branchDone?: Record<string, boolean> // 任务分支完成状态（key → done）
}

const STORAGE_KEY = 'bonbon:kefu-store-tasks:v2'
const RULES_STORAGE_KEY = 'bonbon:kefu-milestone-rules:v1'
const KEFU_TASKS_EVENT = 'bonbon:kefu-store-tasks-changed'

const NEXT_STAGE_OPTIONS: ReadonlyArray<string> = [
  '首批阶段',
  '建档资料',
  '到货时间',
  '发货阶段',
  '广告物料',
  '开业准备',
  '已开业'
]

const STAGE_DOT_HEX: Record<string, string> = {
  首批阶段: '#8b5cf6',
  建档资料: '#10b981',
  到货时间: '#f59e0b',
  发货阶段: '#f43f5e',
  广告物料: '#3b82f6',
  开业准备: '#8b5cf6',
  已开业: '#10b981'
}

function RuleStageSelect({
  value,
  options,
  onChange
}: {
  value: string
  options: ReadonlyArray<string>
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; flipUp: boolean }>({
    top: 0,
    left: 0,
    width: 140,
    flipUp: false
  })
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const syncPosition = () => {
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const flipUp = spaceBelow < 240 && rect.top > 240
    setPos({
      top: flipUp ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      flipUp
    })
  }

  useEffect(() => {
    if (!open) return
    syncPosition()
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    const onScrollOrResize = () => syncPosition()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('scroll', onScrollOrResize, true)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('scroll', onScrollOrResize, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-8.5 w-full items-center justify-between gap-2 rounded-lg border bg-[var(--paper-2)] px-2.5 text-left text-[12px] text-[var(--ink)] outline-none transition-colors ${
          open
            ? 'border-[var(--primary)] shadow-[0_0_0_3px_rgba(99,102,241,0.12)]'
            : 'border-[var(--line)] hover:border-[var(--line-strong)]'
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: STAGE_DOT_HEX[value] ?? '#3b82f6' }}
          />
          <span className="truncate font-medium">{value}</span>
        </span>
        <Ico
          name="chevron-down"
          size={12}
          className={`shrink-0 text-[var(--ink-3)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              ref={menuRef}
              key="rule-stage-menu"
              initial={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              style={{
                position: 'fixed',
                top: pos.top,
                left: pos.left,
                minWidth: pos.width,
                transform: pos.flipUp ? 'translateY(-100%)' : undefined
              }}
              className="z-[160] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.65)]"
            >
              <div className="max-h-[220px] space-y-0.5 overflow-y-auto">
                {options.map((opt) => {
                  const selected = opt === value
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        onChange(opt)
                        setOpen(false)
                      }}
                      className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                        selected
                          ? 'bg-blue-500/12 font-semibold text-blue-600 dark:bg-blue-500/20 dark:text-blue-300'
                          : 'text-[var(--ink)] hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: STAGE_DOT_HEX[opt] ?? '#3b82f6' }}
                        />
                        <span>{opt}</span>
                      </span>
                      {selected ? <Ico name="check" size={12} /> : null}
                    </button>
                  )
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}

export function resetKefuStoreTasks(storeId: string): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return
    const map = parsed as Record<string, StoreMilestoneTask[]>
    if (!(storeId in map)) return
    delete map[storeId]
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
    window.dispatchEvent(new Event(KEFU_TASKS_EVENT))
  } catch {
    /* ignore */
  }
}

const DEFAULT_MILESTONES: ReadonlyArray<MilestoneRule> = [
  { key: 'design', title: '图纸已出', icon: 'file', stageName: '设计阶段', nextStage: '首批阶段', daysBeforeOpen: 30 },
  { key: 'first-batch', title: '首批已做', icon: 'box', stageName: '首批阶段', nextStage: '建档资料', daysBeforeOpen: 20 },
  { key: 'profile', title: '建档资料', icon: 'clipboard', stageName: '建档资料', nextStage: '到货时间', daysBeforeOpen: 25 },
  { key: 'arrival', title: '到货时间给到', icon: 'truck', stageName: '到货时间', nextStage: '发货阶段', daysBeforeOpen: 20 },
  {
    key: 'shipping',
    title: '物料均已发出',
    icon: 'send',
    stageName: '发货阶段',
    nextStage: '广告物料',
    daysBeforeOpen: 10,
    branches: [
      { key: 'other', title: '其他', icon: 'box' },
      { key: 'food', title: '食材', icon: 'utensils' }
    ]
  },
  { key: 'ads', title: '广告物料已发', icon: 'megaphone', stageName: '广告物料', nextStage: '开业准备', daysBeforeOpen: 7 },
  { key: 'opening', title: '是否开业？', icon: 'store', stageName: '开业准备', nextStage: '已开业', daysBeforeOpen: 1 }
]

function readMilestoneRules(): MilestoneRule[] {
  try {
    const raw = window.localStorage.getItem(RULES_STORAGE_KEY)
    if (!raw) return DEFAULT_MILESTONES.map((item) => ({ ...item }))
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_MILESTONES.map((item) => ({ ...item }))
    }
    const byKey = new Map<string, Partial<MilestoneRule>>()
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof item.key === 'string') {
        byKey.set(item.key, item as Partial<MilestoneRule>)
      }
    }
    return DEFAULT_MILESTONES.map((def) => {
      const saved = byKey.get(def.key)
      if (!saved) return { ...def }
      const days =
        typeof saved.daysBeforeOpen === 'number' && Number.isFinite(saved.daysBeforeOpen)
          ? Math.max(0, Math.min(365, Math.round(saved.daysBeforeOpen)))
          : def.daysBeforeOpen
      return {
        key: def.key,
        title: typeof saved.title === 'string' && saved.title.trim() ? saved.title.trim() : def.title,
        icon: def.icon,
        stageName: def.stageName,
        nextStage:
          typeof saved.nextStage === 'string' && saved.nextStage.trim()
            ? saved.nextStage.trim()
            : def.nextStage,
        daysBeforeOpen: days,
        branches: def.branches
      }
    })
  } catch {
    return DEFAULT_MILESTONES.map((item) => ({ ...item }))
  }
}

const STAGE_STYLE: Record<string, { bar: string; pillBg: string; pillInk: string; dot: string; solid: string }> = {
  设计阶段: { bar: 'var(--min-blue)', pillBg: 'var(--min-blue-soft)', pillInk: 'var(--min-blue-ink)', dot: 'var(--min-blue)', solid: '#5b8def' },
  首批阶段: { bar: 'var(--min-lavender)', pillBg: 'var(--min-lavender-soft)', pillInk: 'var(--min-lavender-ink)', dot: 'var(--min-lavender)', solid: '#8b7cf6' },
  建档资料: { bar: 'var(--min-mint)', pillBg: 'var(--min-mint-soft)', pillInk: 'var(--min-mint-ink)', dot: 'var(--min-mint)', solid: '#2fbf9a' },
  到货时间: { bar: 'var(--min-amber)', pillBg: 'var(--min-amber-soft)', pillInk: 'var(--min-amber-ink)', dot: 'var(--min-amber)', solid: '#f0a03c' },
  发货阶段: { bar: 'var(--min-coral)', pillBg: 'var(--min-coral-soft)', pillInk: 'var(--min-coral-ink)', dot: 'var(--min-coral)', solid: '#f07562' },
  广告物料: { bar: 'var(--min-blue)', pillBg: 'var(--min-blue-soft)', pillInk: 'var(--min-blue-ink)', dot: 'var(--min-blue)', solid: '#ec6ba5' },
  开业准备: { bar: 'var(--min-lavender)', pillBg: 'var(--min-lavender-soft)', pillInk: 'var(--min-lavender-ink)', dot: 'var(--min-lavender)', solid: '#e8b324' },
  已开业: { bar: 'var(--min-mint)', pillBg: 'var(--min-mint-soft)', pillInk: 'var(--min-mint-ink)', dot: 'var(--min-mint)', solid: '#2fbf71' }
}

function formatYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/* 树形弯线：竖直段 + 四分之一圆弧 + 水平段，接到节点圆圈左缘 */
function TreeElbow({
  width,
  height,
  radius,
  color,
  strokeWidth = 1.5,
  className
}: {
  width: number
  height: number
  radius: number
  color: string
  strokeWidth?: number
  className?: string
}) {
  const x = strokeWidth / 2
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden="true"
    >
      <path
        d={`M${x} 0 V${height - radius} Q${x} ${height} ${x + radius} ${height} H${width}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  )
}

/* 完成度圆圈：0% 灰环 → 部分完成彩色弧 → 100% 绿环+勾；当前节点为实心蓝点 */
function ProgressRing({
  value,
  size = 18,
  color = 'var(--min-blue)',
  strokeWidth = 2.4,
  active = false
}: {
  value: number // 0-100
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean // 当前节点：蓝色高亮
}) {
  const pct = Math.max(0, Math.min(100, value))
  const full = pct >= 100
  const r = (24 - strokeWidth) / 2
  const c = 2 * Math.PI * r
  const arcColor = full ? '#10b981' : active ? 'var(--min-blue)' : color
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0"
      role="img"
      aria-label={`完成度 ${Math.round(pct)}%`}
    >
      <circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        stroke={full ? '#10b981' : active ? 'var(--min-blue)' : 'var(--line)'}
        strokeWidth={strokeWidth}
        opacity={full ? 0.35 : active ? 0.85 : 1}
      />
      {pct > 0 ? (
        <circle
          cx="12"
          cy="12"
          r={r}
          fill="none"
          stroke={arcColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          transform="rotate(-90 12 12)"
          style={{ transition: 'stroke-dashoffset 0.3s ease' }}
        />
      ) : null}
      {active && pct === 0 && !full ? <circle cx="12" cy="12" r="3" fill="var(--min-blue)" /> : null}
      {full ? (
        <path
          d="M20 6 9 17l-5-5"
          fill="none"
          stroke="#10b981"
          strokeWidth={strokeWidth + 0.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  )
}

function taskRuleKey(task: StoreMilestoneTask): string {
  const idx = task.id.indexOf(':')
  return idx >= 0 ? task.id.slice(idx + 1) : task.id
}

function ruleOfTask(
  task: StoreMilestoneTask,
  rules: ReadonlyArray<MilestoneRule>
): MilestoneRule | undefined {
  return rules.find((r) => r.key === taskRuleKey(task))
}

function branchesOfTask(
  task: StoreMilestoneTask,
  rules: ReadonlyArray<MilestoneRule>
): ReadonlyArray<MilestoneBranch> {
  return ruleOfTask(task, rules)?.branches ?? []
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

function buildDefaultTasks(
  store: StoreRecord,
  rules: ReadonlyArray<MilestoneRule> = DEFAULT_MILESTONES
): StoreMilestoneTask[] {
  const openDate = resolveTargetOpenDate(store)
  return rules.map((item) => ({
    id: `${store.id}:${item.key}`,
    title: item.title,
    stageName: item.stageName,
    nextStage: item.nextStage,
    daysBeforeOpen: item.daysBeforeOpen,
    dueDate: addDays(openDate, -item.daysBeforeOpen),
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

/* 左侧阶段节点计数与看板同源：按筹备中门店的当前阶段统计 */
export function useKefuStageCounts(): Record<string, number> {
  const stores = useStoresStore()
  const [taskMap, setTaskMap] = useState<Record<string, StoreMilestoneTask[]>>(readTaskMap)

  useEffect(() => {
    const refresh = () => setTaskMap(readTaskMap())
    window.addEventListener(KEFU_TASKS_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(KEFU_TASKS_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  return useMemo(() => {
    const counts: Record<string, number> = {}
    const rules = readMilestoneRules()
    for (const store of stores) {
      if (store.status !== '筹备中') continue
      const saved = taskMap[store.id]
      const tasks =
        saved && saved.some((t) => !t.done) ? saved : buildDefaultTasks(store, rules)
      const stage = tasks.find((t) => !t.done)?.stageName ?? '已开业'
      counts[stage] = (counts[stage] ?? 0) + 1
    }
    return counts
  }, [stores, taskMap])
}

export function KefuStoreTaskBoard({ activeStageName, headerRight }: KefuStoreTaskBoardProps) {
  const stores = useStoresStore()
  const filings = useStoreFilings()
  const preparingStores = useMemo(
    () => stores.filter((s) => s.status === '筹备中'),
    [stores]
  )

  const [filingTarget, setFilingTarget] = useState<{
    store: StoreRecord
    task: StoreMilestoneTask
  } | null>(null)

  const [rules, setRules] = useState<MilestoneRule[]>(readMilestoneRules)
  const [ruleModalOpen, setRuleModalOpen] = useState(false)
  const [draftRules, setDraftRules] = useState<MilestoneRule[]>([])

  const [taskMap, setTaskMap] = useState<Record<string, StoreMilestoneTask[]>>(readTaskMap)
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({})
  const [showCompletedMap, setShowCompletedMap] = useState<Record<string, boolean>>({})
  const [branchOpenMap, setBranchOpenMap] = useState<Record<string, boolean>>({})
  const [editingTaskKey, setEditingTaskKey] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDate, setEditDate] = useState('')
  const [completingInfo, setCompletingInfo] = useState<{
    taskId: string
    storeId: string
    targetStage: string
    advancesStore: boolean
  } | null>(null)
  const completeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current)
      }
    }
  }, [])

  const toggleCompletedExpand = (storeId: string) => {
    setShowCompletedMap((prev) => ({ ...prev, [storeId]: !prev[storeId] }))
  }

  useEffect(() => {
    if (!ruleModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRuleModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ruleModalOpen])

  const openRuleModal = () => {
    setDraftRules(rules.map((r) => ({ ...r })))
    setRuleModalOpen(true)
  }

  const handleSaveRules = () => {
    const normalized: MilestoneRule[] = draftRules.map((item, idx) => {
      const def = DEFAULT_MILESTONES[idx] ?? item
      const days = Number.isFinite(item.daysBeforeOpen)
        ? Math.max(0, Math.min(365, Math.round(item.daysBeforeOpen)))
        : def.daysBeforeOpen
      return {
        ...item,
        title: item.title.trim() || def.title,
        nextStage: item.nextStage || def.nextStage,
        daysBeforeOpen: days
      }
    })

    setRules(normalized)
    try {
      window.localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(normalized))
    } catch {
      /* ignore */
    }

    const ruleByKey = new Map(normalized.map((r) => [r.key, r]))
    const nextTaskMap: Record<string, StoreMilestoneTask[]> = { ...taskMap }
    for (const store of preparingStores) {
      const openDate = resolveTargetOpenDate(store)
      const existing = taskMap[store.id]
      if (!existing || !existing.some((t) => !t.done)) continue
      nextTaskMap[store.id] = existing.map((t) => {
        if (t.done) return t
        const suffix = t.id.startsWith(`${store.id}:`) ? t.id.slice(store.id.length + 1) : ''
        const rule = ruleByKey.get(suffix)
        if (!rule) return t
        return {
          ...t,
          title: rule.title,
          nextStage: rule.nextStage,
          daysBeforeOpen: rule.daysBeforeOpen,
          dueDate: addDays(openDate, -rule.daysBeforeOpen)
        }
      })
    }
    persistTaskMap(nextTaskMap)
    setRuleModalOpen(false)
    toast('已保存逾期提醒规则，筹备中门店的建议完成时间已同步更新', 'success')
  }

  const toggleStoreExpand = (storeId: string) => {
    setExpandedMap((prev) => ({ ...prev, [storeId]: !prev[storeId] }))
  }

  const persistTaskMap = (next: Record<string, StoreMilestoneTask[]>) => {
    setTaskMap(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      window.dispatchEvent(new Event(KEFU_TASKS_EVENT))
    } catch {
      /* ignore */
    }
  }

  const getStoreTasks = (store: StoreRecord): StoreMilestoneTask[] => {
    const saved = taskMap[store.id]
    if (saved && saved.some((t) => !t.done)) return saved
    return buildDefaultTasks(store, rules)
  }

  const getStoreCurrentStage = (tasks: StoreMilestoneTask[]): string => {
    return tasks.find((t) => !t.done)?.stageName ?? '已开业'
  }

  /* 点击左侧时间线节点：中间仅展示当前处于该阶段（尚未完成）的筹建门店 */
  const matchedStores = useMemo(() => {
    return preparingStores.filter((store) => {
      const saved = taskMap[store.id]
      const tasks = saved && saved.some((t) => !t.done) ? saved : buildDefaultTasks(store, rules)
      if (!activeStageName) return true
      return getStoreCurrentStage(tasks) === activeStageName
    })
  }, [preparingStores, taskMap, activeStageName, rules])

  const updateStoreTasks = (
    store: StoreRecord,
    updater: (prev: StoreMilestoneTask[]) => StoreMilestoneTask[]
  ) => {
    const current = getStoreTasks(store)
    persistTaskMap({ ...taskMap, [store.id]: updater(current) })
  }

  const executeCompleteTask = (store: StoreRecord, task: StoreMilestoneTask, customToast?: string) => {
    if (completingInfo) return
    const currentTasks = getStoreTasks(store)
    const nextList = currentTasks.map((t) => (t.id === task.id ? { ...t, done: true } : t))
    const prevStage = getStoreCurrentStage(currentTasks)
    const nextStageAfter = getStoreCurrentStage(nextList)
    const isOpeningStep = task.nextStage === '已开业'
    const advancesStore = isOpeningStep || nextStageAfter !== prevStage
    const targetStage = isOpeningStep ? '已开业' : nextStageAfter

    setCompletingInfo({
      taskId: task.id,
      storeId: store.id,
      targetStage,
      advancesStore
    })

    completeTimerRef.current = window.setTimeout(() => {
      completeTimerRef.current = null
      setCompletingInfo(null)
      persistTaskMap({ ...taskMap, [store.id]: nextList })

      if (isOpeningStep) {
        const { id: _ignoreId, ...rest } = store
        void _ignoreId
        updateStoreRecord(store.id, {
          ...rest,
          status: '营业中',
          openedAt:
            store.openedAt && store.openedAt !== '-' ? store.openedAt : formatYmd(new Date())
        })
        toast(`🎉 「${store.name}」已确认开业，已切换为「营业中」`, 'success')
        return
      }

      if (customToast) {
        toast(customToast, 'success')
      } else if (advancesStore) {
        toast(`「${store.name}」已完成「${task.title}」，进入「${targetStage}」`, 'success')
      } else {
        toast(`「${store.name}」已记录完成「${task.title}」`, 'success')
      }
    }, 520)
  }

  const handleCompleteTask = (store: StoreRecord, task: StoreMilestoneTask) => {
    if (completingInfo) return
    const branches = branchesOfTask(task, rules)
    if (branches.length > 0) {
      const doneCount = branches.filter((b) => task.branchDone?.[b.key]).length
      if (doneCount < branches.length) {
        setBranchOpenMap((prev) => ({ ...prev, [task.id]: true }))
        toast(`请先完成「${task.title}」下的全部分支（${doneCount}/${branches.length}）`, 'info')
        return
      }
    }
    const isFilingStep = task.stageName === '建档资料' || task.id.endsWith(':profile')
    if (isFilingStep) {
      setFilingTarget({ store, task })
      return
    }
    executeCompleteTask(store, task)
  }

  const handleToggleBranch = (store: StoreRecord, task: StoreMilestoneTask, branchKey: string) => {
    updateStoreTasks(store, (list) =>
      list.map((t) => {
        if (t.id !== task.id) return t
        const branchDone = { ...(t.branchDone ?? {}) }
        branchDone[branchKey] = !branchDone[branchKey]
        return { ...t, branchDone }
      })
    )
  }

  const handleUncompleteTask = (store: StoreRecord, task: StoreMilestoneTask) => {
    updateStoreTasks(store, (list) =>
      list.map((t) => (t.id === task.id ? { ...t, done: false } : t))
    )
    toast(`已撤销「${task.title}」的完成状态`, 'info')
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
  }

  const saveEdit = (store: StoreRecord, taskId: string) => {
    if (!editTitle.trim()) return
    updateStoreTasks(store, (list) =>
      list.map((t) =>
        t.id === taskId
          ? {
              ...t,
              title: editTitle.trim(),
              dueDate: editDate || t.dueDate
            }
          : t
      )
    )
    setEditingTaskKey(null)
    toast('任务已更新', 'success')
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--line-soft)] pb-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-bold text-[var(--min-ink)]">
              {activeStageName ? `${activeStageName} · 未完成门店` : '筹建门店任务进度'}
            </h3>
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              {matchedStores.length} 家
            </span>
            <button
              type="button"
              onClick={openRuleModal}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--line-soft)] bg-[var(--min-pod)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--min-ink-2)] transition-colors hover:border-[var(--line)] hover:text-[var(--min-ink)]"
            >
              <Ico name="sliders" size={11} />
              <span>逾期规则</span>
            </button>
          </div>
        </div>
        <div className="flex h-6 w-6 shrink-0 items-center justify-center">{headerRight ?? null}</div>
      </div>

      {matchedStores.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--min-pod)] p-8 text-center">
          <p className="text-[13px] font-semibold text-[var(--min-ink)]">
            {activeStageName ? `「${activeStageName}」暂无未完成门店` : '暂无筹备中门店'}
          </p>
        </div>
      ) : (
        <div className="space-y-3 px-1.5 py-1">
          {matchedStores.map((store) => {
            const allTasks = getStoreTasks(store)
            const pendingTasks = allTasks.filter((t) => !t.done)
            const completedTasks = allTasks.filter((t) => t.done)
            const doneCount = completedTasks.length
            const pendingCount = pendingTasks.length
            const showCompleted = Boolean(showCompletedMap[store.id])
            const overdueCount = pendingTasks.filter(
              (t) => diffDaysFromToday(t.dueDate) < 0
            ).length
            const pct = allTasks.length > 0 ? Math.round((doneCount / allTasks.length) * 100) : 0
            const openDate = resolveTargetOpenDate(store)
            const daysToOpen = diffDaysFromToday(openDate)
            const currentStage = getStoreCurrentStage(allTasks)
            const isExpanded = Boolean(expandedMap[store.id])
            const isStoreAdvancing =
              completingInfo?.storeId === store.id && completingInfo.advancesStore

            return (
              <motion.div
                key={store.id}
                animate={
                  isStoreAdvancing
                    ? { x: -16, opacity: 0.35, scale: 0.99 }
                    : { x: 0, opacity: 1, scale: 1 }
                }
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                className={`relative ${isExpanded ? 'z-10' : 'z-0'}`}
              >
                <div
                  className={`relative overflow-hidden rounded-2xl border transition-[border-color,box-shadow,background-color] duration-250 ${
                    isExpanded
                      ? 'border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_52px_-14px_rgba(15,23,42,0.24),0_8px_22px_-8px_rgba(15,23,42,0.12),0_0_0_1px_rgba(15,23,42,0.03)] dark:border-white/12 dark:shadow-[0_26px_58px_-12px_rgba(0,0,0,0.84),0_10px_24px_-8px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'border-[var(--line-soft)] bg-[var(--min-pod)] hover:border-[var(--line)] hover:shadow-[0_8px_20px_-14px_rgba(15,23,42,0.14)]'
                  }`}
                >
                <AnimatePresence>
                  {isStoreAdvancing && completingInfo ? (
                    <motion.div
                      key="store-advance-pill"
                      initial={{ opacity: 0, x: 14, scale: 0.94 }}
                      animate={{ opacity: 1, x: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute right-3 top-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white shadow-md"
                    >
                      <Ico name="check" size={11} />
                      <span>进入 {completingInfo.targetStage} →</span>
                    </motion.div>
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
                      <ProgressRing value={pct} size={20} />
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

                    <motion.span
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
                      className="inline-flex text-[var(--min-ink-3)]"
                    >
                      <Ico name="chevron-down" size={14} />
                    </motion.span>
                  </div>
                </button>

                {/* 动态展开未完成任务列表（依次弹入 + 同步折叠收起 + 悬浮弹起） */}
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
                            height: { duration: 0.34, ease: [0.4, 0, 0.2, 1] },
                            opacity: { duration: 0.26, ease: [0.4, 0, 1, 1] },
                            staggerChildren: 0.025,
                            staggerDirection: -1
                          }
                        },
                        open: {
                          height: 'auto',
                          opacity: 1,
                          transition: {
                            height: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
                            opacity: { duration: 0.24, ease: 'easeOut' },
                            staggerChildren: 0.055,
                            delayChildren: 0.04
                          }
                        }
                      }}
                      className="overflow-hidden border-t border-[var(--line-soft)]"
                    >
                      <div className="bg-[var(--surface)] p-3.5">
                        <div className="relative pl-5">
                          {pendingTasks.length > 0 ? (
                            <span
                              aria-hidden="true"
                              className="absolute -top-3.5 left-[6.5px] h-3.5 w-[1.8px] bg-[var(--min-blue)]"
                            />
                          ) : null}
                          <div className="space-y-1">
                        {pendingTasks.map((task, taskIdx) => {
                          const delta = diffDaysFromToday(task.dueDate)
                          const isOverdue = delta < 0
                          const nextStyle = STAGE_STYLE[task.nextStage] ?? STAGE_STYLE['设计阶段']
                          const barColor = nextStyle.bar
                          const isEditing = editingTaskKey === task.id
                          const isOpeningStep = task.nextStage === '已开业'
                          const isFilingStep =
                            task.stageName === '建档资料' || task.id.endsWith(':profile')
                          const hasFilingDraft = isFilingStep && filings[store.id]?.status === 'draft'
                          const isCompleting = completingInfo?.taskId === task.id
                          const taskIcon = ruleOfTask(task, rules)?.icon ?? 'clipboard'
                          const branches = branchesOfTask(task, rules)
                          const branchDoneCount = branches.filter(
                            (b) => task.branchDone?.[b.key]
                          ).length
                          const branchPct =
                            branches.length > 0
                              ? Math.round((branchDoneCount / branches.length) * 100)
                              : 0
                          const isBranchOpen = branchOpenMap[task.id] ?? true
                          const isLastTask = taskIdx === pendingTasks.length - 1
                          const isCurrentTask = taskIdx === 0 // 首个未完成任务 = 当前阶段节点

                          return (
                            <motion.div
                              key={task.id}
                              variants={{
                                closed: {
                                  opacity: 0,
                                  y: -10,
                                  scale: 0.96,
                                  transition: { duration: 0.22, ease: [0.4, 0, 0.2, 1] }
                                },
                                open: {
                                  opacity: 1,
                                  y: 0,
                                  scale: 1,
                                  transition: { type: 'spring', stiffness: 300, damping: 25, mass: 0.9 }
                                }
                              }}
                              animate={
                                isCompleting
                                  ? { x: -12, opacity: 0.55, scale: 0.985 }
                                  : undefined
                              }
                              className="relative rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-[var(--min-pod)]"
                            >
                              {/* 树形连接线：圆弧弯线接到节点圆圈，当前路径蓝色 */}
                              <TreeElbow
                                width={21}
                                height={19}
                                radius={9}
                                color={isCurrentTask ? 'var(--min-blue)' : 'var(--line)'}
                                strokeWidth={isCurrentTask ? 1.8 : 1.3}
                                className="absolute -left-[13px] top-0"
                              />
                              {!isLastTask ? (
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-[13px] bottom-0 top-[19px] w-px bg-[var(--line)]"
                                />
                              ) : null}
                              {isCompleting ? (
                                <motion.span
                                  aria-hidden="true"
                                  initial={{ scaleX: 0 }}
                                  animate={{ scaleX: 1 }}
                                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                                  style={{ transformOrigin: 'left center' }}
                                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-500/12 via-emerald-500/6 to-transparent"
                                />
                              ) : null}

                              <div className="flex flex-wrap items-center justify-between gap-2.5">
                              {isEditing ? (
                                <div className="flex flex-1 flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    className="w-36 rounded-lg border border-[var(--line)] bg-[var(--min-pod)] px-2 py-1 text-[12px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                                  />
                                  <div className="w-36">
                                    <HandoverDatePicker
                                      format="iso"
                                      size="sm"
                                      placeholder="选择截止日期"
                                      value={editDate}
                                      onChange={(val) => setEditDate(val)}
                                    />
                                  </div>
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
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <ProgressRing
                                        value={branches.length > 0 ? branchPct : 0}
                                        size={16}
                                        color={barColor}
                                        active={isCurrentTask}
                                      />
                                      <span
                                        className="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-lg text-white"
                                        style={{ backgroundColor: nextStyle.solid }}
                                      >
                                        <Ico name={taskIcon} size={13} />
                                      </span>
                                      <span className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                                        {task.title}
                                      </span>
                                      {branches.length > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setBranchOpenMap((prev) => ({
                                              ...prev,
                                              [task.id]: !isBranchOpen
                                            }))
                                          }
                                          className="inline-flex items-center gap-0.5 rounded-md bg-[var(--min-pod)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--min-ink-3)] transition-colors hover:text-[var(--min-ink)]"
                                          title="展开/收起任务分支"
                                        >
                                          分支 {branchDoneCount}/{branches.length}
                                          <motion.span
                                            animate={{ rotate: isBranchOpen ? 180 : 0 }}
                                            transition={{ duration: 0.18 }}
                                            className="inline-flex"
                                          >
                                            <Ico name="chevron-down" size={10} />
                                          </motion.span>
                                        </button>
                                      ) : null}
                                      {hasFilingDraft ? (
                                        <span className="rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                          已暂存
                                        </span>
                                      ) : null}
                                      <span className="text-[10.5px] tabular-nums text-[var(--min-ink-3)]">
                                        {formatMd(task.dueDate)} · 开业前 {task.daysBeforeOpen} 天 ·{' '}
                                        {isOverdue ? (
                                          <span className="font-medium text-rose-500/85 dark:text-rose-400/85">
                                            逾期 {Math.abs(delta)} 天
                                          </span>
                                        ) : (
                                          <span>{delta} 天后</span>
                                        )}
                                        {' · '}距开业 {daysToOpen >= 0 ? `${daysToOpen} 天` : '0 天'}
                                      </span>
                                      {isOverdue ? (
                                        <span className="rounded-md bg-rose-500/8 px-1.5 py-0.5 text-[10px] font-medium text-rose-500/85 dark:bg-rose-500/12 dark:text-rose-300">
                                          已逾期
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => handlePostpone(store, task.id)}
                                      className="rounded-md border border-[var(--line-soft)] bg-[var(--min-pod)] px-2 py-1 font-medium text-[var(--min-ink-2)] transition-colors hover:border-[var(--line)] hover:text-[var(--min-ink)]"
                                    >
                                      +3天
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(completingInfo)}
                                      onClick={() => handleCompleteTask(store, task)}
                                      className={`group inline-flex h-6.5 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-all duration-150 active:scale-[0.95] disabled:cursor-default ${
                                        isCompleting || isOpeningStep
                                          ? 'bg-emerald-500/12 text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-300'
                                          : 'bg-[var(--min-pod)] text-[var(--min-ink-3)] hover:bg-emerald-500/12 hover:text-emerald-600 dark:hover:text-emerald-300'
                                      }`}
                                    >
                                      <motion.span
                                        key={isCompleting ? 'done' : 'todo'}
                                        initial={isCompleting ? { scale: 0.4, opacity: 0 } : false}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                                        className="inline-flex"
                                      >
                                        <Ico name="check" size={11} strokeWidth={2.4} />
                                      </motion.span>
                                      <span>
                                        {isCompleting
                                          ? `→ ${task.nextStage}`
                                          : isOpeningStep
                                            ? '确认开业'
                                            : '完成'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => startEdit(task)}
                                      className="font-normal text-[var(--min-ink-3)] transition-colors hover:text-[var(--min-ink)]"
                                    >
                                      编辑
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTask(store, task.id)}
                                      className="font-normal text-[var(--min-ink-3)] transition-colors hover:text-rose-500"
                                    >
                                      删除
                                    </button>
                                  </div>
                                </>
                              )}
                              </div>

                              {/* 任务分支（树形子节点，点击圆圈切换完成） */}
                              {!isEditing && branches.length > 0 && isBranchOpen ? (
                                <div className="relative ml-2 mt-2 space-y-0.5 pl-4">
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-[14px] left-0 top-0.5 w-px bg-[var(--line-soft)]"
                                  />
                                  {branches.map((b) => {
                                    const bDone = Boolean(task.branchDone?.[b.key])
                                    return (
                                      <button
                                        key={b.key}
                                        type="button"
                                        onClick={() => handleToggleBranch(store, task, b.key)}
                                        className="group relative flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[var(--min-pod)]"
                                      >
                                        <TreeElbow
                                          width={22}
                                          height={14}
                                          radius={7}
                                          color="var(--line-soft)"
                                          strokeWidth={1.3}
                                          className="absolute -left-4 top-0"
                                        />
                                        <ProgressRing
                                          value={bDone ? 100 : 0}
                                          size={15}
                                          color={barColor}
                                        />
                                        <span
                                          className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-white"
                                          style={{
                                            backgroundColor:
                                              b.title === '其他'
                                                ? '#94a3b8'
                                                : b.title === '食材'
                                                  ? '#fb923c'
                                                  : nextStyle.solid
                                          }}
                                        >
                                          <Ico name={b.icon} size={11} />
                                        </span>
                                        <span
                                          className={`text-[11.5px] font-medium ${
                                            bDone
                                              ? 'text-[var(--min-ink-3)] line-through'
                                              : 'text-[var(--min-ink-2)]'
                                          }`}
                                        >
                                          {b.title}
                                        </span>
                                        <span
                                          className={`ml-auto text-[10px] ${
                                            bDone
                                              ? 'text-emerald-600 dark:text-emerald-400'
                                              : 'text-[var(--min-ink-3)] opacity-0 transition-opacity group-hover:opacity-100'
                                          }`}
                                        >
                                          {bDone ? '已完成' : '点击完成'}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              ) : null}
                            </motion.div>
                          )
                        })}
                          </div>
                        </div>

                        {completedTasks.length > 0 ? (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleCompletedExpand(store.id)}
                              className="flex w-full items-center justify-between rounded-xl border border-dashed border-[var(--line-soft)] bg-[var(--surface)]/65 px-3 py-2 text-[11.5px] font-medium text-[var(--min-ink-3)] transition-colors hover:border-[var(--line)] hover:text-[var(--min-ink-2)]"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                                  <Ico name="check" size={10} />
                                </span>
                                已完成 {completedTasks.length} 项
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px]">
                                <span>{showCompleted ? '收起' : '展开查看'}</span>
                                <motion.span
                                  animate={{ rotate: showCompleted ? 180 : 0 }}
                                  transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                                  className="inline-flex"
                                >
                                  <Ico name="chevron-down" size={12} />
                                </motion.span>
                              </span>
                            </button>

                            <AnimatePresence initial={false}>
                              {showCompleted ? (
                                <motion.div
                                  key="completed-list"
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.24, ease: [0.4, 0, 0.2, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-2 space-y-1.5">
                                    {completedTasks.map((task) => {
                                      const nextStyle =
                                        STAGE_STYLE[task.nextStage] ?? STAGE_STYLE['设计阶段']
                                      return (
                                        <div
                                          key={task.id}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 opacity-75 transition-opacity hover:opacity-100"
                                        >
                                          <div className="flex min-w-0 items-center gap-2">
                                            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                              <Ico name="check" size={10} />
                                            </span>
                                            <span
                                              className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-white"
                                              style={{ backgroundColor: nextStyle.solid }}
                                            >
                                              <Ico
                                                name={ruleOfTask(task, rules)?.icon ?? 'clipboard'}
                                                size={11}
                                              />
                                            </span>
                                            <span className="truncate text-[12px] text-[var(--min-ink-2)] line-through">
                                              {task.title}
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleUncompleteTask(store, task)}
                                            className="text-[11px] font-medium text-[var(--min-ink-3)] transition-colors hover:text-[var(--min-blue-ink)]"
                                          >
                                            撤销完成
                                          </button>
                                        </div>
                                      )
                                    })}
                                  </div>
                                </motion.div>
                              ) : null}
                            </AnimatePresence>
                          </div>
                        ) : null}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
      {createPortal(
        <AnimatePresence>
          {ruleModalOpen ? (
            <motion.div
              key="kefu-rule-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              role="dialog"
              aria-modal="true"
              aria-label="逾期提醒规则设置"
              onClick={() => setRuleModalOpen(false)}
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[5px]"
            >
              <motion.div
                key="kefu-rule-card"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[86vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
                  <h3 className="text-[15px] font-bold text-[var(--ink)]">逾期规则设置</h3>
                  <button
                    type="button"
                    onClick={() => setRuleModalOpen(false)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                  >
                    关闭 ×
                  </button>
                </div>

                <div className="overflow-y-auto px-5 py-3.5">
                  <div className="mb-2 grid grid-cols-[1fr_140px_96px] items-center gap-2.5 px-1 text-[11px] font-medium text-[var(--ink-3)]">
                    <span>任务名称</span>
                    <span>完成后进到</span>
                    <span className="text-right">开业前(天)</span>
                  </div>

                  <div className="divide-y divide-[var(--line-soft)]">
                    {draftRules.map((item, idx) => (
                      <div
                        key={item.key}
                        className="grid grid-cols-[1fr_140px_96px] items-center gap-2.5 py-2"
                      >
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            setDraftRules((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                            )
                          }
                          className="h-8.5 w-full rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 text-[12.5px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--primary)]"
                        />

                        <RuleStageSelect
                          value={item.nextStage}
                          options={NEXT_STAGE_OPTIONS}
                          onChange={(next) =>
                            setDraftRules((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, nextStage: next } : r))
                            )
                          }
                        />

                        <div className="flex h-8.5 items-center justify-end gap-1 rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2 focus-within:border-[var(--primary)]">
                          <input
                            type="number"
                            min={0}
                            max={365}
                            value={item.daysBeforeOpen}
                            onChange={(e) => {
                              const n = Number(e.target.value)
                              setDraftRules((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, daysBeforeOpen: Number.isNaN(n) ? 0 : n }
                                    : r
                                )
                              )
                            }}
                            className="w-full min-w-0 bg-transparent text-right text-[12.5px] tabular-nums text-[var(--ink)] outline-none"
                          />
                          <span className="shrink-0 text-[11px] text-[var(--ink-3)]">天</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--line-soft)] px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setDraftRules(DEFAULT_MILESTONES.map((m) => ({ ...m })))}
                    className="text-[12px] font-medium text-[var(--ink-3)] transition-colors hover:text-[var(--ink)]"
                  >
                    恢复默认
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRuleModalOpen(false)}
                      className="inline-flex h-8.5 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3.5 text-[12px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--line-soft)]"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRules}
                      className="inline-flex h-8.5 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      保存并应用
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
      <StoreFilingModal
        open={Boolean(filingTarget)}
        store={filingTarget?.store ?? null}
        onClose={() => setFilingTarget(null)}
        onSubmitted={() => {
          if (!filingTarget) return
          const { store, task } = filingTarget
          setFilingTarget(null)
          executeCompleteTask(store, task, `「${store.name}」建档资料已提交至云南线上运营部`)
        }}
      />
    </div>
  )
}

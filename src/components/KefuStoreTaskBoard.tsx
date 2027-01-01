import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import Ico from '@/components/Ico'
import {
  KefuMilestoneIcon,
  type MilestoneIconName
} from '@/components/KefuMilestoneIcon'
import { KefuOpenDatePopover } from '@/components/KefuOpenDatePopover'
import { KefuShippingArrivalModal } from '@/components/KefuShippingArrivalModal'
import { StoreFilingModal } from '@/components/StoreFilingModal'
import { useStoreFilings } from '@/data/kefu-filing'
import {
  KefuBoardFilterBar,
  type KefuBranchOption,
  type KefuPendingFilter,
  type KefuStageOption,
  type KefuSubItemOption
} from '@/components/KefuBoardFilterBar'
import {
  shippingItemsOfBranch,
  type ShippingMaterialItem
} from '@/data/kefu-shipping'
import { updateStoreRecord, useStoresStore, type StoreRecord } from '@/data/stores'
import { toast } from '@/lib/toast'

interface MilestoneBranch {
  key: string
  title: string
  icon: MilestoneIconName
}

interface MilestoneRule {
  key: string
  title: string
  icon: MilestoneIconName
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
  shippingArrivals?: Record<string, string> // 物料各子项到货日期（itemKey → YYYY-MM-DD）
  shippingDispatched?: Record<string, boolean> // 物料各子项是否已点击发货（itemKey → true）
}

const STORAGE_KEY = 'bonbon:kefu-store-tasks:v2'
const RULES_STORAGE_KEY = 'bonbon:kefu-milestone-rules:v1'
const NOTES_STORAGE_KEY = 'bonbon:kefu-store-notes:v1'
const KEFU_TASKS_EVENT = 'bonbon:kefu-store-tasks-changed'

function readStoreNotes(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

const NEXT_STAGE_OPTIONS: ReadonlyArray<string> = [
  '首批阶段',
  '建档资料',
  '到货时间',
  '发货阶段',
  '广告物料',
  '开业准备',
  '已开业'
]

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
  const [pos, setPos] = useState<{
    top?: number
    bottom?: number
    left: number
    width: number
    flipUp: boolean
  } | null>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const syncPosition = useCallback(() => {
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const flipUp = spaceBelow < 240 && rect.top > 240
    setPos(
      flipUp
        ? {
            bottom: window.innerHeight - rect.top + 6,
            left: rect.left,
            width: rect.width,
            flipUp: true
          }
        : {
            top: rect.bottom + 6,
            left: rect.left,
            width: rect.width,
            flipUp: false
          }
    )
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    syncPosition()
  }, [open, syncPosition])

  useEffect(() => {
    if (!open) return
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
  }, [open, syncPosition])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) syncPosition()
          setOpen((v) => !v)
        }}
        className={`flex h-8.5 w-full items-center justify-between gap-2 rounded-lg border bg-[var(--paper-2)] px-2.5 text-left text-[12px] text-[var(--ink)] outline-none transition-colors ${
          open
            ? 'border-[var(--primary)] shadow-[0_0_0_3px_rgba(99,102,241,0.12)]'
            : 'border-[var(--line)] hover:border-[var(--line-strong)]'
        }`}
      >
        <span className="inline-flex min-w-0 items-center">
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
          {open && pos ? (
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
                bottom: pos.bottom,
                left: pos.left,
                minWidth: pos.width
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
                      <span className="inline-flex items-center">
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
  { key: 'design', title: '图纸已出', icon: 'blueprint', stageName: '设计阶段', nextStage: '首批阶段', daysBeforeOpen: 30 },
  { key: 'first-batch', title: '首批已做', icon: 'first-batch', stageName: '首批阶段', nextStage: '建档资料', daysBeforeOpen: 20 },
  { key: 'profile', title: '建档资料', icon: 'profile', stageName: '建档资料', nextStage: '到货时间', daysBeforeOpen: 25 },
  { key: 'arrival', title: '到货时间给到', icon: 'arrival', stageName: '到货时间', nextStage: '发货阶段', daysBeforeOpen: 20 },
  {
    key: 'shipping',
    title: '物料均已发出',
    icon: 'shipping',
    stageName: '发货阶段',
    nextStage: '广告物料',
    daysBeforeOpen: 10,
    branches: [
      { key: 'other', title: '其他', icon: 'other' },
      { key: 'food', title: '食材', icon: 'food' }
    ]
  },
  { key: 'ads', title: '广告物料已发', icon: 'ads', stageName: '广告物料', nextStage: '开业准备', daysBeforeOpen: 7 },
  { key: 'opening', title: '是否开业？', icon: 'opening', stageName: '开业准备', nextStage: '已开业', daysBeforeOpen: 1 }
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

/* 树形几何（父节点主干 → 子节点圆圈），全矢量单 SVG 绘制，避免缩放时像素取整错位 */
const TREE_TRUNK_X = -16 // 主干相对子行左缘的横坐标
const TREE_SPAN = 25 // 主干到子节点圆环描边中心的水平距离
const TREE_RADIUS = 10 // 拐角圆弧半径

/* 树形连接器：同一 SVG 坐标系内绘制贯穿主干 + 圆弧拐角，任意缩放比例不断层 */
function TreeConnector({
  elbowY,
  hasNext,
  elbowColor = 'var(--line)',
  trunkColor = 'var(--line)',
  span = TREE_SPAN,
  radius = TREE_RADIUS,
  trunkX = TREE_TRUNK_X,
  strokeWidth = 1.5
}: {
  elbowY: number // 节点圆心距当前行顶部的固定像素高度
  hasNext: boolean // 是否继续向下延伸主干到下一个兄弟节点
  elbowColor?: string
  trunkColor?: string
  span?: number
  radius?: number
  trunkX?: number
  strokeWidth?: number
}) {
  const r = Math.min(radius, elbowY, span)
  const trunkStartY = elbowColor !== trunkColor ? elbowY - r : 0
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 top-0 h-full overflow-visible"
      style={{ left: trunkX, width: span }}
    >
      {hasNext ? (
        <line
          x1={0}
          y1={trunkStartY}
          x2={0}
          y2="100%"
          stroke={trunkColor}
          strokeWidth={strokeWidth}
        />
      ) : null}
      <path
        d={`M0 0 V${elbowY - r} A${r} ${r} 0 0 0 ${r} ${elbowY} H${span}`}
        fill="none"
        stroke={elbowColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  )
}

/* 5×5 马赛克点阵完成状态指示器（参考 Install / Build / Check）：
   idle → 浅灰点阵（部分完成时点亮蓝点）
   spinning → 蓝色点阵顺时针旋转跑马灯
   done / 100% → 翠绿像素对勾 */
const MOSAIC_CHECK = new Set(['0,4', '1,3', '2,2', '3,1', '2,0'])
const MOSAIC_RING_ORDER = [
  '0,0', '0,1', '0,2', '0,3', '0,4',
  '1,4', '2,4', '3,4', '4,4',
  '4,3', '4,2', '4,1', '4,0',
  '3,0', '2,0', '1,0'
]

function ProgressRing({
  value,
  size = 18,
  active = false,
  phase = 'idle'
}: {
  value: number // 0-100
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean
  phase?: 'idle' | 'spinning' | 'done'
}) {
  const pct = Math.max(0, Math.min(100, value))
  const isDone = phase === 'done' || (phase === 'idle' && pct >= 100)
  const isSpinning = phase === 'spinning'
  const filledCount = !isDone && !isSpinning && pct > 0 ? Math.max(1, Math.round((pct / 100) * 16)) : 0
  const gap = 1.2
  const cell = (24 - gap * 4) / 5
  const cells: Array<{ r: number; c: number; key: string }> = []
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      cells.push({ r, c, key: `${r},${c}` })
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="relative shrink-0"
      role="img"
      aria-label={isDone ? '已完成' : isSpinning ? '完成中' : `完成度 ${Math.round(pct)}%`}
    >
      {cells.map(({ r, c, key }) => {
        const x = c * (cell + gap)
        const y = r * (cell + gap)
        const ringIdx = MOSAIC_RING_ORDER.indexOf(key)

        if (isDone) {
          const isCheck = MOSAIC_CHECK.has(key)
          return (
            <rect
              key={key}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx={0.9}
              fill={isCheck ? '#16a34a' : 'currentColor'}
              fillOpacity={isCheck ? 1 : 0.14}
              style={{
                transition: 'fill 160ms ease, fill-opacity 160ms ease',
                transitionDelay: isCheck ? `${(4 - c) * 28}ms` : '0ms'
              }}
            />
          )
        }

        if (isSpinning) {
          const isEdge = ringIdx >= 0
          return (
            <rect
              key={key}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx={0.9}
              fill={isEdge ? '#2563eb' : 'currentColor'}
              fillOpacity={isEdge ? 0.16 : 0.08}
            >
              {isEdge ? (
                <animate
                  attributeName="fill-opacity"
                  values="1;0.55;0.14;0.14;0.14;1"
                  dur="0.64s"
                  begin={`${(-ringIdx * (0.64 / MOSAIC_RING_ORDER.length)).toFixed(3)}s`}
                  repeatCount="indefinite"
                />
              ) : null}
            </rect>
          )
        }

        const isPartial = ringIdx >= 0 && ringIdx < filledCount
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cell}
            height={cell}
            rx={0.9}
            fill={isPartial ? 'var(--min-blue)' : 'currentColor'}
            fillOpacity={isPartial ? 0.92 : active ? 0.24 : 0.18}
            style={{ transition: 'fill 200ms ease, fill-opacity 200ms ease' }}
          />
        )
      })}
    </svg>
  )
}

function taskRuleKey(task: StoreMilestoneTask): string {
  const idx = task.id.indexOf(':')
  return idx >= 0 ? task.id.slice(idx + 1) : task.id
}

function branchProgressOf(
  task: StoreMilestoneTask,
  branchKey: string
): {
  items: ReadonlyArray<ShippingMaterialItem>
  filledItems: ReadonlyArray<ShippingMaterialItem>
  shippedItems: ReadonlyArray<ShippingMaterialItem>
  pendingItems: ReadonlyArray<ShippingMaterialItem>
  pct: number
  done: boolean
} {
  const items = shippingItemsOfBranch(branchKey)
  if (items.length === 0) {
    const done = Boolean(task.branchDone?.[branchKey])
    return {
      items,
      filledItems: [],
      shippedItems: [],
      pendingItems: [],
      pct: done ? 100 : 0,
      done
    }
  }
  const arrivals = task.shippingArrivals ?? {}
  const dispatched = task.shippingDispatched ?? {}
  const filledItems = items.filter((item) => Boolean(arrivals[item.key]?.trim()))
  const shippedItems = filledItems.filter((item) => Boolean(dispatched[item.key]))
  const pendingItems = filledItems.filter((item) => !dispatched[item.key])
  /* 填写到货时间后，全部已填项均点击发货才算该分支完成 */
  const done = filledItems.length > 0 && shippedItems.length === filledItems.length
  const pct =
    filledItems.length > 0 ? Math.round((shippedItems.length / filledItems.length) * 100) : 0
  return { items, filledItems, shippedItems, pendingItems, pct, done }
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
  const m = store.openedAt?.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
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
    window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, refresh)
    return () => {
      window.removeEventListener(KEFU_TASKS_EVENT, refresh)
      window.removeEventListener('storage', refresh)
      window.removeEventListener(CLOUD_STATE_HYDRATED_EVENT, refresh)
    }
  }, [])

  return useMemo(() => {
    const counts: Record<string, number> = {}
    const rules = readMilestoneRules()
    for (const store of stores) {
      if (store.status !== '筹备中') continue
      const saved = taskMap[store.id]
      const tasks = saved && saved.length > 0 ? saved : buildDefaultTasks(store, rules)
      const stage = tasks.find((t) => !t.done)?.stageName ?? '已开业'
      counts[stage] = (counts[stage] ?? 0) + 1
    }
    return counts
  }, [stores, taskMap])
}

export interface KefuStoreTaskStep {
  key: string
  stageName: string
  title: string
  done: boolean
  isCurrent: boolean
  color: string
}

export interface KefuStoreTaskProgress {
  doneCount: number
  totalCount: number
  pct: number
  currentStage: string
  currentTaskTitle: string | null
  stageColor: string
  stagePillBg: string
  stagePillInk: string
  steps: KefuStoreTaskStep[]
}

/* 单个筹备门店在客服部「任务管理」中的实时推进进度 */
export function useKefuStoreProgress(store: StoreRecord | null): KefuStoreTaskProgress | null {
  const [taskMap, setTaskMap] = useState<Record<string, StoreMilestoneTask[]>>(readTaskMap)

  useEffect(() => {
    const refresh = () => setTaskMap(readTaskMap())
    window.addEventListener(KEFU_TASKS_EVENT, refresh)
    window.addEventListener('storage', refresh)
    window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, refresh)
    return () => {
      window.removeEventListener(KEFU_TASKS_EVENT, refresh)
      window.removeEventListener('storage', refresh)
      window.removeEventListener(CLOUD_STATE_HYDRATED_EVENT, refresh)
    }
  }, [])

  return useMemo(() => {
    if (!store || store.status !== '筹备中') return null
    const rules = readMilestoneRules()
    const saved = taskMap[store.id]
    const tasks = saved && saved.length > 0 ? saved : buildDefaultTasks(store, rules)
    const totalCount = tasks.length
    const doneCount = tasks.filter((t) => t.done).length
    const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0
    const nextTask = tasks.find((t) => !t.done) ?? null
    const currentStage = nextTask?.stageName ?? '已开业'
    const style = STAGE_STYLE[currentStage] ?? STAGE_STYLE['设计阶段']
    const steps: KefuStoreTaskStep[] = tasks.map((t) => {
      const st = STAGE_STYLE[t.stageName] ?? STAGE_STYLE['设计阶段']
      return {
        key: t.id,
        stageName: t.stageName,
        title: t.title,
        done: t.done,
        isCurrent: nextTask?.id === t.id,
        color: st.solid
      }
    })
    return {
      doneCount,
      totalCount,
      pct,
      currentStage,
      currentTaskTitle: nextTask?.title ?? null,
      stageColor: style.solid,
      stagePillBg: style.pillBg,
      stagePillInk: style.pillInk,
      steps
    }
  }, [store, taskMap])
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
  const [shippingTarget, setShippingTarget] = useState<{
    store: StoreRecord
    task: StoreMilestoneTask
    focusItemKey?: string
  } | null>(null)

  const [rules, setRules] = useState<MilestoneRule[]>(readMilestoneRules)
  const [ruleModalOpen, setRuleModalOpen] = useState(false)
  const [draftRules, setDraftRules] = useState<MilestoneRule[]>([])

  const [taskMap, setTaskMap] = useState<Record<string, StoreMilestoneTask[]>>(readTaskMap)
  const [storeNotes, setStoreNotes] = useState<Record<string, string>>(readStoreNotes)
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({})
  const [searchQuery, setSearchQuery] = useState('')
  const [stageOverride, setStageOverride] = useState<string | null>(null)
  const [pendingFilter, setPendingFilter] = useState<KefuPendingFilter | null>(null)

  useEffect(() => {
    setStageOverride(null)
    setPendingFilter(null)
  }, [activeStageName])

  const handleStoreNoteChange = (storeId: string, val: string) => {
    setStoreNotes((prev) => {
      const next = { ...prev }
      if (val) {
        next[storeId] = val
      } else {
        delete next[storeId]
      }
      try {
        window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }
  const [showCompletedMap, setShowCompletedMap] = useState<Record<string, boolean>>({})
  const [branchOpenMap, setBranchOpenMap] = useState<Record<string, boolean>>({})
  const [completingInfo, setCompletingInfo] = useState<{
    taskId: string
    storeId: string
    targetStage: string
    advancesStore: boolean
    phase: 'spinning' | 'done'
  } | null>(null)
  const completeTimerRef = useRef<number | null>(null)
  const completePhaseTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current)
      }
      if (completePhaseTimerRef.current !== null) {
        window.clearTimeout(completePhaseTimerRef.current)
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
    setExpandedMap((prev) => (prev[storeId] ? {} : { [storeId]: true }))
  }

  const persistTaskMap = (next: Record<string, StoreMilestoneTask[]>) => {
    setTaskMap(next)
    /* 写入 localStorage 与广播计数刷新放到空闲帧，避免阻塞点击后的动画 */
    const flush = () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        window.dispatchEvent(new Event(KEFU_TASKS_EVENT))
      } catch {
        /* ignore */
      }
    }
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(flush, { timeout: 600 })
    } else {
      window.setTimeout(flush, 120)
    }
  }

  const ruleByKey = useMemo(() => new Map(rules.map((r) => [r.key, r])), [rules])

  const getStoreTasks = (store: StoreRecord): StoreMilestoneTask[] => {
    const openDate = resolveTargetOpenDate(store)
    const saved = taskMap[store.id]
    if (!saved || !saved.some((t) => !t.done)) {
      return buildDefaultTasks(store, rules)
    }
    /* 未完成任务始终按「门店最新开业日期 - 规则开业前(天)」实时计算截止日与逾期状态 */
    return saved.map((t) => {
      if (t.done) return t
      const rule = ruleByKey.get(taskRuleKey(t))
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

  const getStoreCurrentStage = (tasks: StoreMilestoneTask[]): string => {
    return tasks.find((t) => !t.done)?.stageName ?? '已开业'
  }

  const isStorePendingFilterMatched = (
    tasks: ReadonlyArray<StoreMilestoneTask>,
    filter: KefuPendingFilter
  ): boolean => {
    if (filter.kind === 'branch') {
      return tasks.some(
        (t) =>
          taskRuleKey(t) === filter.ruleKey &&
          !t.done &&
          !branchProgressOf(t, filter.branchKey).done
      )
    }
    return tasks.some(
      (t) =>
        taskRuleKey(t) === filter.ruleKey &&
        !t.done &&
        !branchProgressOf(t, filter.branchKey).done &&
        !t.shippingDispatched?.[filter.itemKey]
    )
  }

  const storeTaskEntries = useMemo(
    () =>
      preparingStores.map((store) => {
        const tasks = getStoreTasks(store)
        return {
          store,
          tasks,
          currentStage: getStoreCurrentStage(tasks)
        }
      }),
    [preparingStores, taskMap, rules, ruleByKey]
  )

  const effectiveStageName =
    stageOverride === '__ALL__' ? null : (stageOverride ?? activeStageName ?? null)

  const selectedStageRule = useMemo(
    () => (effectiveStageName ? rules.find((r) => r.stageName === effectiveStageName) ?? null : null),
    [rules, effectiveStageName]
  )

  const stageScopedEntries = useMemo(() => {
    if (!effectiveStageName) return storeTaskEntries
    return storeTaskEntries.filter((entry) => entry.currentStage === effectiveStageName)
  }, [storeTaskEntries, effectiveStageName])

  const stageOptions = useMemo<KefuStageOption[]>(() => {
    const countsByStage: Record<string, number> = {}
    for (const entry of storeTaskEntries) {
      countsByStage[entry.currentStage] = (countsByStage[entry.currentStage] ?? 0) + 1
    }
    return [
      { value: '__ALL__', label: '全部阶段', count: storeTaskEntries.length, hasChildren: false },
      ...rules.map((rule) => ({
        value: rule.stageName,
        label: rule.stageName,
        count: countsByStage[rule.stageName] ?? 0,
        hasChildren: (rule.branches?.length ?? 0) > 0
      }))
    ]
  }, [storeTaskEntries, rules])

  const branchOptions = useMemo<KefuBranchOption[]>(() => {
    if (!selectedStageRule || !selectedStageRule.branches?.length) return []
    return selectedStageRule.branches.map((branch) => {
      const branchFilter: Extract<KefuPendingFilter, { kind: 'branch' }> = {
        kind: 'branch',
        ruleKey: selectedStageRule.key,
        branchKey: branch.key,
        label: branch.title
      }
      const rawSubItems =
        selectedStageRule.key === 'shipping' ? shippingItemsOfBranch(branch.key) : []
      const subItems: KefuSubItemOption[] = rawSubItems.map((item) => {
        const subFilter: Extract<KefuPendingFilter, { kind: 'shippingItem' }> = {
          kind: 'shippingItem',
          ruleKey: selectedStageRule.key,
          itemKey: item.key,
          branchKey: item.group,
          label: item.label
        }
        return {
          filter: subFilter,
          id: `shippingItem:${item.key}`,
          label: item.label,
          count: stageScopedEntries.filter((entry) =>
            isStorePendingFilterMatched(entry.tasks, subFilter)
          ).length
        }
      })
      return {
        filter: branchFilter,
        id: `branch:${selectedStageRule.key}:${branch.key}`,
        branchKey: branch.key,
        label: branch.title,
        count: stageScopedEntries.filter((entry) =>
          isStorePendingFilterMatched(entry.tasks, branchFilter)
        ).length,
        subItems
      }
    })
  }, [selectedStageRule, stageScopedEntries])

  const normalizedSearch = searchQuery.trim().toLowerCase()
  const hasFilterOrSearch =
    stageOverride !== null || pendingFilter !== null || normalizedSearch.length > 0

  /* 结合所处阶段、未完成任务/分支筛选及关键字过滤筹建门店 */
  const matchedStores = useMemo(() => {
    return stageScopedEntries
      .filter((entry) => {
        if (pendingFilter && !isStorePendingFilterMatched(entry.tasks, pendingFilter)) {
          return false
        }
        if (!normalizedSearch) return true
        const noteText = storeNotes[entry.store.id] ?? ''
        const baseFields = [
          entry.store.name,
          entry.store.province,
          entry.store.city,
          entry.currentStage,
          noteText
        ]
        if (baseFields.some((f) => f?.toLowerCase().includes(normalizedSearch))) {
          return true
        }
        for (const task of entry.tasks) {
          if (task.done) continue
          if (task.title.toLowerCase().includes(normalizedSearch)) return true
          const branches = branchesOfTask(task, rules)
          for (const branch of branches) {
            const progress = branchProgressOf(task, branch.key)
            if (progress.done) continue
            if (branch.title.toLowerCase().includes(normalizedSearch)) return true
            for (const item of progress.items) {
              if (!task.shippingDispatched?.[item.key]) {
                if (item.label.toLowerCase().includes(normalizedSearch)) return true
              }
            }
          }
        }
        return false
      })
      .map((entry) => entry.store)
  }, [stageScopedEntries, pendingFilter, normalizedSearch, storeNotes, rules])

  const PAGE_SIZE = 10
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(matchedStores.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)

  useEffect(() => {
    setPage(1)
  }, [effectiveStageName, pendingFilter, normalizedSearch])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const pagedStores = useMemo(
    () => matchedStores.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [matchedStores, safePage]
  )

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1)
    }
    const items: Array<number | 'ellipsis'> = [1]
    const left = Math.max(2, safePage - 1)
    const right = Math.min(totalPages - 1, safePage + 1)
    if (left > 2) items.push('ellipsis')
    for (let p = left; p <= right; p += 1) items.push(p)
    if (right < totalPages - 1) items.push('ellipsis')
    items.push(totalPages)
    return items
  }, [safePage, totalPages])

  const handleStageChange = (val: string | null) => {
    const nextOverride = val && activeStageName && val === activeStageName ? null : val
    const nextEffective =
      nextOverride === '__ALL__' ? null : (nextOverride ?? activeStageName ?? null)
    if (nextEffective !== effectiveStageName) {
      setPendingFilter(null)
    }
    setStageOverride(nextOverride)
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setStageOverride(null)
    setPendingFilter(null)
  }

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
      advancesStore,
      phase: 'spinning'
    })

    // 阶段 1：蓝色点阵旋转跑马灯（650ms）→ 阶段 2：定格绿色像素对勾（550ms）→ 再归档跳转
    completePhaseTimerRef.current = window.setTimeout(() => {
      completePhaseTimerRef.current = null
      setCompletingInfo((prev) =>
        prev && prev.taskId === task.id ? { ...prev, phase: 'done' } : prev
      )
    }, 650)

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
    }, 1200)
  }

  const handleCompleteTask = (store: StoreRecord, task: StoreMilestoneTask) => {
    if (completingInfo) return
    const branches = branchesOfTask(task, rules)
    if (branches.length > 0) {
      const doneCount = branches.filter((b) => branchProgressOf(task, b.key).done).length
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

  const handleDeleteTask = (store: StoreRecord, taskId: string) => {
    updateStoreTasks(store, (list) => list.filter((t) => t.id !== taskId))
    toast('已删除该任务项', 'info')
  }

  const handleSaveShippingArrivals = (
    store: StoreRecord,
    taskId: string,
    nextArrivals: Record<string, string>
  ) => {
    updateStoreTasks(store, (list) =>
      list.map((t) => {
        if (t.id !== taskId) return t
        const prevDispatched = t.shippingDispatched ?? {}
        const nextDispatched: Record<string, boolean> = {}
        for (const [k, v] of Object.entries(prevDispatched)) {
          if (v && nextArrivals[k]?.trim()) nextDispatched[k] = true
        }
        return {
          ...t,
          shippingArrivals: nextArrivals,
          shippingDispatched: nextDispatched
        }
      })
    )
    setBranchOpenMap((prev) => ({ ...prev, [taskId]: true }))
    setShippingTarget(null)
    toast('已保存物料到货时间', 'success')
  }

  const handleToggleShippedItem = (store: StoreRecord, taskId: string, itemKey: string) => {
    updateStoreTasks(store, (list) =>
      list.map((t) => {
        if (t.id !== taskId) return t
        const nextDispatched = { ...(t.shippingDispatched ?? {}) }
        if (nextDispatched[itemKey]) {
          delete nextDispatched[itemKey]
        } else {
          nextDispatched[itemKey] = true
        }
        return { ...t, shippingDispatched: nextDispatched }
      })
    )
  }

  const handleUpdateStoreOpenDate = (store: StoreRecord, nextIso: string) => {
    if (!nextIso || nextIso === store.openedAt) return
    const { id: _ignoreId, ...rest } = store
    void _ignoreId
    updateStoreRecord(store.id, { ...rest, openedAt: nextIso })
    toast(`已将「${store.name}」开业时间更新为 ${formatMd(nextIso)}，已同步至全门店管理`, 'success')
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="kefu-board-head flex shrink-0 items-start justify-between gap-3 border-b border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] pt-2 pb-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-bold text-[var(--min-ink)]">
              {effectiveStageName ? `${effectiveStageName} · 未完成门店` : '筹建门店任务进度'}
            </h3>
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              {hasFilterOrSearch
                ? `${matchedStores.length} / ${stageScopedEntries.length} 家`
                : `${matchedStores.length} 家`}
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
          <KefuBoardFilterBar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            stageOverride={stageOverride}
            effectiveStageName={effectiveStageName}
            onStageChange={handleStageChange}
            pendingFilter={pendingFilter}
            onPendingFilterChange={setPendingFilter}
            stageOptions={stageOptions}
            branchOptions={branchOptions}
            stageStoreCount={stageScopedEntries.length}
            matchedCount={matchedStores.length}
            onResetAll={handleResetFilters}
          />
        </div>
        <div className="flex h-6 w-6 shrink-0 items-center justify-center">{headerRight ?? null}</div>
      </div>

      {matchedStores.length === 0 ? (
        <div className="rounded-2xl border-0 bg-[var(--min-pod)] p-8 text-center">
          <p className="text-[13px] font-semibold text-[var(--min-ink)]">
            {hasFilterOrSearch
              ? '暂无符合筛选条件的未完成门店'
              : effectiveStageName
                ? `「${effectiveStageName}」暂无未完成门店`
                : '暂无筹备中门店'}
          </p>
          {hasFilterOrSearch ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1 text-[11.5px] font-medium text-[var(--min-ink)] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.08)] transition-colors hover:bg-[var(--min-blue-soft)] hover:text-[var(--min-blue-ink)]"
            >
              重置筛选条件
            </button>
          ) : null}
        </div>
      ) : (
        <>
        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <AnimatePresence initial={false}>
          {pagedStores.map((store) => {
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
                initial={false}
                exit={{
                  opacity: 0,
                  height: 0,
                  paddingBottom: 0,
                  overflow: 'hidden',
                  transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] }
                }}
                className="relative pb-3"
              >
                <div
                  className={`relative overflow-hidden rounded-2xl border transition-[border-color,box-shadow,background-color] duration-200 ${
                    isExpanded
                      ? 'border-[var(--min-active-border)] bg-[var(--min-pod)] shadow-[0_10px_28px_-12px_rgba(37,132,255,0.16)] dark:border-white/12 dark:shadow-[0_12px_30px_-10px_rgba(0,0,0,0.62)]'
                      : 'border-[var(--line-soft)] bg-[var(--min-pod-soft)] hover:border-[var(--min-active-border)] hover:bg-[var(--min-pod)] hover:shadow-[0_6px_16px_-12px_rgba(37,132,255,0.14)]'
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

                {/* 门店汇总头部（点击平滑展开/收起；点击右侧开业日期可直接修改） */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleStoreExpand(store.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      toggleStoreExpand(store.id)
                    }
                  }}
                  className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left outline-none"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13.5px] font-bold tracking-[0.04em] text-[var(--min-ink)]">
                          {store.name}
                        </span>
                        {filings[store.id]?.status === 'completed' ? (
                          <span
                            title={
                              filings[store.id]?.meituanStoreId
                                ? `美团门店 ID：${filings[store.id]?.meituanStoreId}`
                                : undefined
                            }
                            className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            已建档
                          </span>
                        ) : null}
                        {storeNotes[store.id]?.trim() ? (
                          <span
                            title={storeNotes[store.id]}
                            className="max-w-[200px] truncate rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-400/15 dark:text-amber-300"
                          >
                            {storeNotes[store.id]}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-[11px] tracking-[0.03em] text-[var(--min-ink-3)]">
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

                    <KefuOpenDatePopover
                      value={openDate}
                      label={formatMd(openDate)}
                      subLabel={
                        daysToOpen >= 0 ? `${daysToOpen} 天后` : `已超 ${Math.abs(daysToOpen)} 天`
                      }
                      onChange={(nextIso) => handleUpdateStoreOpenDate(store, nextIso)}
                    />

                    <motion.span
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
                      className="inline-flex text-[var(--min-ink-3)]"
                    >
                      <Ico name="chevron-down" size={14} />
                    </motion.span>
                  </div>
                </div>

                {/* 展开未完成任务列表（整体平滑展开，避免逐行位移造成树线断层） */}
                <AnimatePresence initial={false}>
                  {isExpanded ? (
                    <motion.div
                      key="body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{
                        height: { duration: 0.22, ease: [0.32, 0.72, 0, 1] },
                        opacity: { duration: 0.16, ease: 'easeOut' }
                      }}
                      className="overflow-hidden border-t border-[var(--line-soft)]"
                    >
                      <div className="bg-[var(--surface)] p-3.5">
                        {/* 门店小备注输入框：实时同步显示到门店名称右侧 */}
                        <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod)]/70 px-2.5 py-1.5 transition-colors focus-within:border-[var(--min-blue)]/50 focus-within:bg-[var(--surface)]">
                          <Ico name="message" size={12} className="shrink-0 text-[var(--min-ink-3)]" />
                          <input
                            type="text"
                            value={storeNotes[store.id] ?? ''}
                            onChange={(e) => handleStoreNoteChange(store.id, e.target.value)}
                            maxLength={60}
                            placeholder="添加门店小备注（将显示在门店名称旁）..."
                            className="min-w-0 flex-1 bg-transparent text-[11.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] outline-none"
                          />
                          {storeNotes[store.id] ? (
                            <button
                              type="button"
                              onClick={() => handleStoreNoteChange(store.id, '')}
                              className="shrink-0 text-[10.5px] text-[var(--min-ink-3)] transition-colors hover:text-rose-500"
                            >
                              清空
                            </button>
                          ) : null}
                        </div>

                        <div className="relative pl-[26px]">
                          {pendingTasks.length > 0 ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -top-2.5 left-[10px] h-2.5 w-0"
                            >
                              <svg className="block h-full w-px overflow-visible">
                                <line
                                  x1={0}
                                  y1={0}
                                  x2={0}
                                  y2="100%"
                                  stroke="var(--line)"
                                  strokeWidth={1.5}
                                />
                              </svg>
                            </span>
                          ) : null}
                          <div>
                        {pendingTasks.map((task, taskIdx) => {
                          const delta = diffDaysFromToday(task.dueDate)
                          const isOverdue = delta < 0
                          const nextStyle = STAGE_STYLE[task.nextStage] ?? STAGE_STYLE['设计阶段']
                          const isOpeningStep = task.nextStage === '已开业'
                          const isFilingStep =
                            task.stageName === '建档资料' || task.id.endsWith(':profile')
                          const isShippingStep =
                            task.stageName === '发货阶段' || taskRuleKey(task) === 'shipping'
                          const filingRec = isFilingStep ? filings[store.id] : undefined
                          const hasFilingDraft =
                            isFilingStep && filingRec?.status === 'draft' && !filingRec.returnReason
                          const hasFilingReturned =
                            isFilingStep && filingRec?.status === 'draft' && Boolean(filingRec.returnReason)
                          const hasFilingSubmitted = isFilingStep && filingRec?.status === 'submitted'
                          const hasFilingCompleted = isFilingStep && filingRec?.status === 'completed'
                          const isCompleting = completingInfo?.taskId === task.id
                          const taskIcon = ruleOfTask(task, rules)?.icon ?? 'profile'
                          const branches = branchesOfTask(task, rules)
                          const branchStates = branches.map((b) => ({
                            branch: b,
                            ...branchProgressOf(task, b.key)
                          }))
                          const branchDoneCount = branchStates.filter((s) => s.done).length
                          const totalBranchUnits = branchStates.reduce(
                            (acc, s) =>
                              acc + (s.items.length > 0 ? s.filledItems.length : 1),
                            0
                          )
                          const doneBranchUnits = branchStates.reduce(
                            (acc, s) =>
                              acc +
                              (s.items.length > 0
                                ? s.shippedItems.length
                                : s.done
                                  ? 1
                                  : 0),
                            0
                          )
                          const branchPct =
                            totalBranchUnits > 0
                              ? Math.round((doneBranchUnits / totalBranchUnits) * 100)
                              : 0
                          const isBranchOpen = branchOpenMap[task.id] ?? true
                          const isLastTask = taskIdx === pendingTasks.length - 1
                          const isCurrentTask = taskIdx === 0 // 首个未完成任务 = 当前阶段节点

                          return (
                            <div
                              key={task.id}
                              className={`relative rounded-lg px-2 py-1.5 transition-colors duration-150 ${
                                isCompleting ? 'bg-emerald-500/8' : 'hover:bg-[var(--min-pod)]'
                              }`}
                            >
                              {/* 树形连接线：整棵任务树统一蓝色，代表同一门店的整体推进任务 */}
                              <TreeConnector elbowY={20} hasNext={!isLastTask} />

                              <div className="relative flex items-start gap-3">
                              {branches.length > 0 && isBranchOpen ? (
                                /* 父圆环底部 → 子分支主干的自适应桥接线，在最后一个子分支处自然终止 */
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -bottom-1 left-[9px] top-[22px] w-0"
                                >
                                  <svg className="block h-full w-px overflow-visible">
                                    <line
                                      x1={0}
                                      y1={0}
                                      x2={0}
                                      y2="100%"
                                      stroke="var(--line)"
                                      strokeWidth={1.5}
                                    />
                                  </svg>
                                </span>
                              ) : null}
                                  <div className="flex h-7 shrink-0 items-center gap-3">
                                    <ProgressRing
                                      value={
                                        isCompleting
                                          ? 100
                                          : branches.length > 0
                                            ? branchPct
                                            : 0
                                      }
                                      size={18}
                                      active={isCurrentTask}
                                      phase={
                                        isCompleting && completingInfo
                                          ? completingInfo.phase
                                          : 'idle'
                                      }
                                    />
                                    <span
                                      className="grid h-6.5 w-6.5 shrink-0 place-items-center rounded-[6px] text-white"
                                      style={{ backgroundColor: nextStyle.solid }}
                                    >
                                      <KefuMilestoneIcon name={taskIcon} size={15} />
                                    </span>
                                  </div>

                                  <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
                                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                                      <span className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                                        {task.title}
                                      </span>
                                      {isShippingStep ? (
                                        <button
                                          type="button"
                                          onClick={() => setShippingTarget({ store, task })}
                                          className="inline-flex items-center gap-1 rounded-md border border-[var(--min-blue)]/25 bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)] transition-colors hover:border-[var(--min-blue)]/55"
                                        >
                                          编辑
                                        </button>
                                      ) : null}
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
                                      ) : hasFilingReturned ? (
                                        <span
                                          title={filingRec?.returnReason}
                                          className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-300"
                                        >
                                          已退回补充
                                        </span>
                                      ) : hasFilingSubmitted ? (
                                        <span className="rounded-md bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--min-blue-ink)]">
                                          待线上建档
                                        </span>
                                      ) : hasFilingCompleted ? (
                                        <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                          美团已建档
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
                                      </span>
                                      {isOverdue ? (
                                        <span className="rounded-md bg-rose-500/8 px-1.5 py-0.5 text-[10px] font-medium text-rose-500/85 dark:bg-rose-500/12 dark:text-rose-300">
                                          已逾期
                                        </span>
                                      ) : null}
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      disabled={Boolean(completingInfo)}
                                      onClick={() => handleCompleteTask(store, task)}
                                      className={`group inline-flex h-6.5 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-all duration-150 active:scale-[0.95] disabled:cursor-default ${
                                        isCompleting || (isOpeningStep && isCurrentTask)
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
                                      onClick={() => handleDeleteTask(store, task.id)}
                                      className="font-normal text-[var(--min-ink-3)] transition-colors hover:text-rose-500"
                                    >
                                      删除
                                    </button>
                                  </div>
                                  </div>
                              </div>

                              {/* 任务分支（树形子节点：已填时间显示可点击发货按钮，发货后单字圆形堆积在后） */}
                              {branches.length > 0 && isBranchOpen ? (
                                <div className="relative mt-1 pl-[25px]">
                                  {branchStates.map((state, bIdx) => {
                                    const {
                                      branch: b,
                                      items: subItems,
                                      filledItems,
                                      shippedItems,
                                      pendingItems,
                                      pct: bPct,
                                      done: bDone
                                    } = state
                                    const isLastBranch = bIdx === branchStates.length - 1
                                    const arrivals = task.shippingArrivals ?? {}
                                    const hasMaterialModel = subItems.length > 0
                                    return (
                                      <div
                                        key={b.key}
                                        className="relative rounded-lg px-2 py-1 transition-colors hover:bg-[var(--min-pod)]/60"
                                      >
                                        <TreeConnector
                                          elbowY={14}
                                          radius={8}
                                          hasNext={!isLastBranch}
                                        />
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (!hasMaterialModel) {
                                                handleToggleBranch(store, task, b.key)
                                                return
                                              }
                                              if (filledItems.length === 0) {
                                                setShippingTarget({ store, task })
                                                return
                                              }
                                              if (!bDone) {
                                                toast(`请点击下方「${b.title}」物料逐项确认发货`, 'info')
                                              }
                                            }}
                                            className="flex min-w-0 items-center gap-2.5 text-left"
                                          >
                                            <span className="flex h-5 shrink-0 items-center gap-2.5">
                                              <ProgressRing value={bPct} size={16} />
                                              <span
                                                className="grid h-5 w-5 shrink-0 place-items-center rounded-[5px] text-white"
                                                style={{
                                                  backgroundColor:
                                                    b.title === '其他'
                                                      ? '#94a3b8'
                                                      : b.title === '食材'
                                                        ? '#fb923c'
                                                        : nextStyle.solid
                                                }}
                                              >
                                                <KefuMilestoneIcon name={b.icon} size={12} />
                                              </span>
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
                                            {hasMaterialModel && filledItems.length > 0 ? (
                                              <span className="text-[10px] tabular-nums text-[var(--min-ink-3)]">
                                                已发 {shippedItems.length}/{filledItems.length}
                                              </span>
                                            ) : null}
                                          </button>

                                          {/* 已点击发货的物料：单字圆形徽章重叠堆积在后，点击可撤销 */}
                                          {shippedItems.length > 0 ? (
                                            <div className="flex items-center -space-x-1.5">
                                              {shippedItems.map((sub) => {
                                                const dateVal = arrivals[sub.key]?.trim() ?? ''
                                                return (
                                                  <motion.button
                                                    key={sub.key}
                                                    type="button"
                                                    initial={{ scale: 0.4, opacity: 0 }}
                                                    animate={{ scale: 1, opacity: 1 }}
                                                    transition={{
                                                      type: 'spring',
                                                      stiffness: 460,
                                                      damping: 26
                                                    }}
                                                    onClick={() =>
                                                      handleToggleShippedItem(store, task.id, sub.key)
                                                    }
                                                    title={`${sub.label} · ${formatMd(dateVal)}（已发货，点击撤销）`}
                                                    style={{ backgroundColor: sub.color }}
                                                    className="relative grid h-5.5 w-5.5 place-items-center rounded-full text-[10px] font-bold text-white ring-2 ring-[var(--surface)] transition-transform hover:z-10 hover:scale-110"
                                                  >
                                                    {sub.short}
                                                  </motion.button>
                                                )
                                              })}
                                            </div>
                                          ) : null}

                                          {bDone ? (
                                            <span className="ml-auto text-[10px] font-medium text-[var(--min-blue-ink)]">
                                              已完成
                                            </span>
                                          ) : null}
                                        </div>

                                        {/* 仅展示已填到货时间且尚未点击发货的物料按钮，点击确认发货 */}
                                        {pendingItems.length > 0 ? (
                                          <div className="mt-1.5 flex flex-wrap gap-1.5 pl-6">
                                            {pendingItems.map((sub) => {
                                              const dateVal = arrivals[sub.key]?.trim() ?? ''
                                              return (
                                                <button
                                                  key={sub.key}
                                                  type="button"
                                                  onClick={() =>
                                                    handleToggleShippedItem(store, task.id, sub.key)
                                                  }
                                                  title={`点击确认「${sub.label}」已发货`}
                                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--min-blue)]/25 bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-[var(--min-blue-ink)] transition-all hover:border-[var(--min-blue)] hover:bg-[var(--min-blue)] hover:text-white active:scale-[0.96]"
                                                >
                                                  <span>{sub.label}</span>
                                                  <span className="opacity-55">·</span>
                                                  <span>{formatMd(dateVal)}</span>
                                                </button>
                                              )
                                            })}
                                          </div>
                                        ) : null}
                                      </div>
                                    )
                                  })}
                                </div>
                              ) : null}
                            </div>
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
                                <ProgressRing value={100} size={15} phase="done" />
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
                                      const isFilingDone =
                                        task.stageName === '建档资料' || task.id.endsWith(':profile')
                                      const filingRec = isFilingDone ? filings[store.id] : undefined
                                      return (
                                        <div
                                          key={task.id}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1 opacity-75 transition-opacity hover:opacity-100"
                                        >
                                          <div className="flex min-w-0 items-center gap-2.5">
                                            <ProgressRing value={100} size={16} phase="done" />
                                            <span
                                              className="grid h-5 w-5 shrink-0 place-items-center rounded-[5px] text-white"
                                              style={{ backgroundColor: nextStyle.solid }}
                                            >
                                              <KefuMilestoneIcon
                                                name={ruleOfTask(task, rules)?.icon ?? 'profile'}
                                                size={12}
                                              />
                                            </span>
                                            <span className="truncate text-[12px] text-[var(--min-ink-2)] line-through">
                                              {task.title}
                                            </span>
                                            {filingRec?.status === 'completed' ? (
                                              <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                                美团已建档
                                              </span>
                                            ) : filingRec?.status === 'submitted' ? (
                                              <span className="rounded-md bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--min-blue-ink)]">
                                                待线上建档
                                              </span>
                                            ) : filingRec?.returnReason ? (
                                              <span
                                                title={filingRec.returnReason}
                                                className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-300"
                                              >
                                                已退回补充
                                              </span>
                                            ) : null}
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
          </AnimatePresence>
        </div>

        {/* 分页条（固定 10 条/页，极简参考样式：左侧区间 + 右侧 < 上一页 [1] 2 下一页 >） */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] px-1 pt-2 pb-0 text-[12px]">
          <span className="tabular-nums text-[var(--text-secondary)]">
            显示第 {(safePage - 1) * PAGE_SIZE + 1} 至{' '}
            {Math.min(safePage * PAGE_SIZE, matchedStores.length)} 条，共 {matchedStores.length} 条结果
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 cursor-pointer items-center gap-1 px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Ico name="chevron-left" size={13} />
              <span>上一页</span>
            </button>

            <div className="flex items-center gap-1">
              {pageNumbers.map((item, idx) =>
                item === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-1 text-[var(--text-muted)] select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    aria-current={item === safePage ? 'page' : undefined}
                    onClick={() => setPage(item)}
                    className={`grid h-8 min-w-8 cursor-pointer place-items-center rounded-lg px-2 font-mono text-[12px] tabular-nums transition-colors ${
                      item === safePage
                        ? 'border border-[var(--border-strong)] bg-[var(--neutral-2)] font-semibold text-[var(--text-primary)]'
                        : 'border border-transparent font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 cursor-pointer items-center gap-1 px-2 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>下一页</span>
              <Ico name="chevron-right" size={13} />
            </button>
          </div>
        </div>
        </>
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
      <KefuShippingArrivalModal
        open={Boolean(shippingTarget)}
        storeName={shippingTarget?.store.name ?? ''}
        initialArrivals={shippingTarget?.task.shippingArrivals}
        focusItemKey={shippingTarget?.focusItemKey}
        onClose={() => setShippingTarget(null)}
        onSave={(nextArrivals) => {
          if (!shippingTarget) return
          handleSaveShippingArrivals(shippingTarget.store, shippingTarget.task.id, nextArrivals)
        }}
      />
    </div>
  )
}

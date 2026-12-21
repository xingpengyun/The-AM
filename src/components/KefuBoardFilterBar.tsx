import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { ShippingGroupKey } from '@/data/kefu-shipping'
import { SPRING_PANEL } from '@/lib/motion'

export type KefuPendingFilter =
  | { kind: 'branch'; ruleKey: string; branchKey: string; label: string }
  | { kind: 'shippingItem'; ruleKey: string; itemKey: string; branchKey: ShippingGroupKey; label: string }

export interface KefuStageOption {
  value: string // '__ALL__' 或具体阶段名
  label: string
  count: number
  hasChildren: boolean
}

export interface KefuSubItemOption {
  filter: Extract<KefuPendingFilter, { kind: 'shippingItem' }>
  id: string
  label: string
  count: number
}

export interface KefuBranchOption {
  filter: Extract<KefuPendingFilter, { kind: 'branch' }>
  id: string
  branchKey: string
  label: string
  count: number
  subItems: ReadonlyArray<KefuSubItemOption>
}

export interface KefuBoardFilterBarProps {
  searchQuery: string
  onSearchChange: (value: string) => void
  stageOverride: string | null
  effectiveStageName: string | null
  onStageChange: (value: string | null) => void
  pendingFilter: KefuPendingFilter | null
  onPendingFilterChange: (next: KefuPendingFilter | null) => void
  stageOptions: ReadonlyArray<KefuStageOption>
  branchOptions: ReadonlyArray<KefuBranchOption>
  stageStoreCount: number
  matchedCount: number
  onResetAll: () => void
}

export function KefuBoardFilterBar({
  searchQuery,
  onSearchChange,
  stageOverride,
  effectiveStageName,
  onStageChange,
  pendingFilter,
  onPendingFilterChange,
  stageOptions,
  branchOptions,
  stageStoreCount,
  matchedCount,
  onResetAll
}: KefuBoardFilterBarProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)
  const [popPos, setPopPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 340
  })

  const updatePopoverPosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const width = Math.min(352, Math.max(260, vw - 24))
    const idealLeft = rect.right - width
    const clampedLeft = Math.max(12, Math.min(idealLeft, vw - width - 12))
    const maxTop = Math.max(12, window.innerHeight - 380)
    const top = Math.min(rect.bottom + 8, maxTop)
    setPopPos({ top, left: clampedLeft, width })
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    updatePopoverPosition()
  }, [open, updatePopoverPosition])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target)) return
      if (popRef.current?.contains(target)) return
      setOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const handleReposition = () => updatePopoverPosition()

    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKey)
    window.addEventListener('resize', handleReposition)
    window.addEventListener('scroll', handleReposition, true)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('resize', handleReposition)
      window.removeEventListener('scroll', handleReposition, true)
    }
  }, [open, updatePopoverPosition])

  const hasFilterActive = stageOverride !== null || pendingFilter !== null
  const hasAnyActive = hasFilterActive || searchQuery.trim().length > 0

  const filterSummary = (() => {
    if (pendingFilter) {
      return `${effectiveStageName ? `${effectiveStageName} · ` : ''}${pendingFilter.label}`
    }
    if (stageOverride !== null) {
      return stageOverride === '__ALL__' ? '全部阶段' : stageOverride
    }
    if (branchOptions.length > 0) {
      return '筛选子节点'
    }
    return '阶段 / 子节点'
  })()

  const currentStageValue =
    stageOverride === '__ALL__'
      ? '__ALL__'
      : effectiveStageName ?? '__ALL__'

  const activeBranch = pendingFilter
    ? branchOptions.find((branch) => branch.branchKey === pendingFilter.branchKey) ?? null
    : null

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {/* 紧凑搜索框 */}
      <label className="relative flex h-8 w-44 max-w-[44vw] items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--min-pod-soft)] px-3 text-[11.5px] text-[var(--min-ink)] transition-all hover:border-[var(--border-strong)] focus-within:border-[var(--primary)] focus-within:bg-[var(--surface)] focus-within:ring-2 focus-within:ring-[var(--accent-soft)] sm:w-56">
        <Ico name="search" size={12} className="shrink-0 text-[var(--min-ink-3)]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜门店 / 未完成项（冻品、餐具…）"
          aria-label="搜索门店或未完成阶段与分支"
          className="min-w-0 flex-1 !border-0 bg-transparent text-[11.5px] text-[var(--min-ink)] !shadow-none !ring-0 placeholder:text-[var(--min-ink-3)] focus:outline-none"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            title="清空搜索"
            aria-label="清空搜索"
            className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-[var(--min-ink-3)] transition-colors hover:bg-black/8 hover:text-[var(--min-ink)] dark:hover:bg-white/10"
          >
            ×
          </button>
        ) : null}
      </label>

      {/* 阶段 / 未完成分支筛选触发按钮 */}
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 max-w-[190px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors ${
          hasFilterActive
            ? 'border-transparent bg-[var(--min-blue-soft)] font-semibold text-[var(--min-blue-ink)]'
            : 'border-[var(--border-default)] bg-[var(--min-pod-soft)] text-[var(--min-ink-2)] hover:border-[var(--border-strong)] hover:text-[var(--min-ink)]'
        }`}
      >
        <Ico name="filter" size={11} className="shrink-0" />
        <span className="truncate">{filterSummary}</span>
        <Ico
          name="chevron-down"
          size={11}
          className={`shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {hasFilterActive ? (
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex h-7 items-center rounded-full bg-[var(--min-pod)] px-2 text-[11px] font-medium text-[var(--min-ink-3)] transition-colors hover:text-[var(--min-ink)]"
        >
          重置
        </button>
      ) : null}

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  ref={popRef}
                  role="dialog"
                  aria-label="筛选未完成阶段与分支"
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={SPRING_PANEL}
                  style={{
                    position: 'fixed',
                    top: `${popPos.top}px`,
                    left: `${popPos.left}px`,
                    width: `${popPos.width}px`,
                    zIndex: 95
                  }}
                  className="max-h-[min(72vh,460px)] overflow-y-auto rounded-2xl border-0 bg-[var(--min-flow-surface,var(--surface))] p-3.5 shadow-[var(--elevation-pop)]"
                >
                  <div className="space-y-3">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold text-[var(--min-ink-3)]">
                        第一步 · 任务管理阶段
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {stageOptions.map((opt) => {
                          const active = currentStageValue === opt.value
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => onStageChange(opt.value)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                active
                                  ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                  : opt.count === 0 && opt.value !== '__ALL__'
                                    ? 'bg-[var(--min-pod)] text-[var(--min-ink-3)] opacity-65 hover:opacity-95'
                                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {opt.hasChildren ? (
                                <span
                                  className={`text-[11px] leading-none ${
                                    active
                                      ? 'text-[var(--primary-foreground)]/80'
                                      : 'text-[var(--min-ink-3)]'
                                  }`}
                                  aria-hidden="true"
                                >
                                  ›
                                </span>
                              ) : null}
                              <span
                                className={`rounded-full px-1 text-[10px] tabular-nums ${
                                  active
                                    ? 'bg-white/20 text-[var(--primary-foreground)]'
                                    : 'text-[var(--min-ink-3)]'
                                }`}
                              >
                                {opt.count}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {branchOptions.length > 0 ? (
                      <>
                        <div className="border-t border-[var(--line-soft)] pt-2.5">
                          <div className="mb-1.5 text-[11px] font-semibold text-[var(--min-ink-3)]">
                            第二步 · {effectiveStageName}子节点
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPendingFilterChange(null)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                pendingFilter === null
                                  ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                  : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                              }`}
                            >
                              <span>全部</span>
                              <span
                                className={`rounded-full px-1 text-[10px] tabular-nums ${
                                  pendingFilter === null
                                    ? 'bg-white/20 text-[var(--primary-foreground)]'
                                    : 'text-[var(--min-ink-3)]'
                                }`}
                              >
                                {stageStoreCount}
                              </span>
                            </button>
                            {branchOptions.map((branch) => {
                              const isBranchActive = pendingFilter?.branchKey === branch.branchKey
                              const isBranchExact =
                                pendingFilter?.kind === 'branch' &&
                                pendingFilter.branchKey === branch.branchKey
                              return (
                                <button
                                  key={branch.id}
                                  type="button"
                                  onClick={() =>
                                    onPendingFilterChange(isBranchExact ? null : branch.filter)
                                  }
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    isBranchActive
                                      ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                      : branch.count === 0
                                        ? 'bg-[var(--min-pod)] text-[var(--min-ink-3)] opacity-55 hover:opacity-90'
                                        : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                                  }`}
                                >
                                  <span>{branch.label}</span>
                                  {branch.subItems.length > 0 ? (
                                    <span
                                      className={`text-[11px] leading-none ${
                                        isBranchActive
                                          ? 'text-[var(--primary-foreground)]/80'
                                          : 'text-[var(--min-ink-3)]'
                                      }`}
                                      aria-hidden="true"
                                    >
                                      ›
                                    </span>
                                  ) : null}
                                  <span
                                    className={`rounded-full px-1 text-[10px] tabular-nums ${
                                      isBranchActive
                                        ? 'bg-white/20 text-[var(--primary-foreground)]'
                                        : 'text-[var(--min-ink-3)]'
                                    }`}
                                  >
                                    {branch.count}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        {activeBranch && activeBranch.subItems.length > 0 ? (
                          <div className="border-t border-[var(--line-soft)] pt-2.5">
                            <div className="mb-1.5 text-[11px] font-semibold text-[var(--min-ink-3)]">
                              第三步 · 「{activeBranch.label}」未完成细项
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => onPendingFilterChange(activeBranch.filter)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  pendingFilter?.kind === 'branch'
                                    ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                                }`}
                              >
                                <span>全部{activeBranch.label}</span>
                                <span
                                  className={`rounded-full px-1 text-[10px] tabular-nums ${
                                    pendingFilter?.kind === 'branch'
                                      ? 'bg-white/20 text-[var(--primary-foreground)]'
                                      : 'text-[var(--min-ink-3)]'
                                  }`}
                                >
                                  {activeBranch.count}
                                </span>
                              </button>
                              {activeBranch.subItems.map((sub) => {
                                const subActive =
                                  pendingFilter?.kind === 'shippingItem' &&
                                  pendingFilter.itemKey === sub.filter.itemKey
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() =>
                                      onPendingFilterChange(
                                        subActive ? activeBranch.filter : sub.filter
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                      subActive
                                        ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                        : sub.count === 0
                                          ? 'bg-[var(--min-pod)] text-[var(--min-ink-3)] opacity-55 hover:opacity-90'
                                          : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                                    }`}
                                  >
                                    <span>{sub.label}</span>
                                    <span
                                      className={`rounded-full px-1 text-[10px] tabular-nums ${
                                        subActive
                                          ? 'bg-white/20 text-[var(--primary-foreground)]'
                                          : 'text-[var(--min-ink-3)]'
                                      }`}
                                    >
                                      {sub.count}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="rounded-xl bg-[var(--min-pod)] px-3 py-2 text-[11px] text-[var(--min-ink-3)]">
                        {currentStageValue === '__ALL__'
                          ? '选择带 › 的阶段（如「发货阶段」）后，可按子节点进一步筛选'
                          : `「${effectiveStageName}」无子节点，直接点击左侧任务管理即可查看`}
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-[var(--line-soft)] pt-2.5 text-[11.5px]">
                      <span className="text-[var(--min-ink-2)]">
                        当前匹配{' '}
                        <strong className="font-semibold tabular-nums text-[var(--min-ink)]">
                          {matchedCount}
                        </strong>{' '}
                        家门店
                      </span>
                      {hasAnyActive ? (
                        <button
                          type="button"
                          onClick={() => {
                            onResetAll()
                            setOpen(false)
                          }}
                          className="rounded-full bg-[var(--min-pod)] px-2.5 py-1 text-[11px] font-medium text-[var(--min-ink)] transition-colors hover:bg-black/8 dark:hover:bg-white/10"
                        >
                          清空筛选
                        </button>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </div>
  )
}

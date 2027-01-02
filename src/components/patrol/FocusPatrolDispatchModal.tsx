import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { PatrolFocusScopeType } from '@/data/patrol-focus-tasks'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export interface FocusPatrolDispatchTarget {
  itemTitle: string
  itemGroup: string
  itemId?: string
  hitCount: number
  storeNames: string[]
  regionName?: string
}

export interface FocusPatrolDispatchModalProps {
  target: FocusPatrolDispatchTarget | null
  onClose: () => void
  onConfirm: (payload: {
    scopeType: PatrolFocusScopeType
    targetRegion?: string
    targetStoreNames?: string[]
    note?: string
  }) => void
}

function shortRegion(name?: string): string {
  return (name ?? '')
    .trim()
    .replace(/(省|市|壮族自治区|维吾尔自治区|回族自治区|自治区)$/, '')
}

export function FocusPatrolDispatchModal({
  target,
  onClose,
  onConfirm
}: FocusPatrolDispatchModalProps) {
  const [scopeType, setScopeType] = useState<PatrolFocusScopeType>('all')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!target) return
    setScopeType(target.regionName ? 'region' : 'all')
    setNote('')
  }, [target])

  useEffect(() => {
    if (!target) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [target, onClose])

  if (typeof document === 'undefined') return null

  const hasRegion = Boolean(target?.regionName)
  const regionLabel = shortRegion(target?.regionName)

  return createPortal(
    <AnimatePresence>
      {target ? (
        <motion.div
          key="focus-patrol-dispatch-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
        >
          <motion.div
            variants={MODAL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[22px] bg-[var(--neutral-2)] p-5 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.42)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-bold text-[var(--ink)]">
                  下发下次巡检重点任务
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[var(--ink-3)]">
                  {target.itemGroup}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--neutral-3)] text-[14px] text-[var(--ink-2)] transition hover:text-[var(--ink)] active:scale-95"
              >
                ×
              </button>
            </div>

            {/* 重点检查项摘要 */}
            <div className="mt-4 flex items-center justify-between gap-2 rounded-[14px] bg-[var(--neutral-3)]/80 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Ico name="thumbtack" size={14} className="shrink-0 text-[var(--primary)]" />
                <span className="truncate text-[13.5px] font-bold text-[var(--ink)]">
                  {target.itemTitle}
                </span>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-rose-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-rose-500 dark:text-rose-300">
                异常 {target.hitCount} 次 · {target.storeNames.length} 店
              </span>
            </div>

            {/* 下发范围分段选择 */}
            <div className="mt-4 space-y-2">
              <div className="text-[12px] font-semibold text-[var(--ink-2)]">下发范围</div>
              <div className={`grid gap-2 ${hasRegion ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => setScopeType('all')}
                  className={`min-h-[38px] rounded-[12px] px-2.5 text-[12px] font-semibold transition active:scale-[0.985] ${
                    scopeType === 'all'
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  全部门店
                </button>
                {hasRegion ? (
                  <button
                    type="button"
                    onClick={() => setScopeType('region')}
                    className={`min-h-[38px] rounded-[12px] px-2.5 text-[12px] font-semibold transition active:scale-[0.985] ${
                      scopeType === 'region'
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    仅{regionLabel}门店
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setScopeType('stores')}
                  className={`min-h-[38px] rounded-[12px] px-2.5 text-[12px] font-semibold transition active:scale-[0.985] ${
                    scopeType === 'stores'
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  仅涉及 {target.storeNames.length} 店
                </button>
              </div>
            </div>

            {/* 重点要求备注（选填） */}
            <div className="mt-4 space-y-1.5">
              <div className="text-[12px] font-semibold text-[var(--ink-2)]">
                重点要求（选填）
              </div>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={`例如：重点核查「${target.itemTitle}」现场执行与留照…`}
                className="w-full resize-none rounded-[12px] bg-[var(--neutral-3)]/80 px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/30"
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-[12px] bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] transition hover:text-[var(--ink)] active:scale-[0.985]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirm({
                    scopeType,
                    targetRegion: scopeType === 'region' ? target.regionName : undefined,
                    targetStoreNames: scopeType === 'stores' ? target.storeNames : undefined,
                    note: note.trim() || undefined
                  })
                  onClose()
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] bg-[var(--primary)] text-[13px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
              >
                <Ico name="send" size={13} />
                <span>确认下发</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

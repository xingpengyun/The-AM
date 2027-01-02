import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { PendingBossRatingItem } from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

const STAR_LABELS: Record<number, string> = {
  1: '非常不满意',
  2: '不满意',
  3: '一般',
  4: '满意',
  5: '非常满意'
}

function StarIcon({ filled, size = 28 }: { filled: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 1.5 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2.5l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.4l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.5z" />
    </svg>
  )
}

export interface SupervisorRatingBadgeProps {
  rating?: number
  comment?: string
  ratedBy?: string
  ratedAt?: string
  inspectorName?: string
  compact?: boolean
}

/** 合规管理部门店名称旁展示的督导五星评分徽章 */
export function SupervisorRatingBadge({
  rating,
  comment,
  ratedBy,
  ratedAt,
  inspectorName,
  compact = false
}: SupervisorRatingBadgeProps) {
  if (typeof rating !== 'number' || rating <= 0) return null
  const clamped = Math.max(1, Math.min(5, Math.round(rating)))
  const titleParts = [
    `老板评督导${inspectorName ? `（${inspectorName}）` : ''}：${clamped} 星`,
    comment ? `评价：${comment}` : '',
    ratedBy ? `评分人：${ratedBy}` : '',
    ratedAt ? `时间：${ratedAt}` : ''
  ].filter(Boolean)

  return (
    <span
      title={titleParts.join('\n')}
      aria-label={`督导服务 ${clamped} 星`}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--min-amber-soft)] ${
        compact ? 'px-2 py-1' : 'px-2.5 py-1'
      }`}
    >
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span
            key={i}
            className={i < clamped ? 'text-amber-500' : 'text-amber-500/30'}
          >
            <StarIcon filled={i < clamped} size={compact ? 11 : 12} />
          </span>
        ))}
      </span>
    </span>
  )
}

export interface SupervisorRatingModalProps {
  item: PendingBossRatingItem | null
  totalPending?: number
  onSubmit: (payload: { reportId: string; rating: number; comment: string }) => void
  onDismiss: () => void
}

/** 老板/加盟商端督导服务五星评分弹窗 */
export function SupervisorRatingModal({
  item,
  totalPending = 1,
  onSubmit,
  onDismiss
}: SupervisorRatingModalProps) {
  const [rating, setRating] = useState<number>(5)
  const [hoverStar, setHoverStar] = useState<number | null>(null)
  const [comment, setComment] = useState('')

  useEffect(() => {
    if (item) {
      setRating(5)
      setHoverStar(null)
      setComment('')
    }
  }, [item?.reportId])

  const displayStar = hoverStar ?? rating

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {item ? (
        <motion.div
          key="supervisor-rating-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onDismiss}
          className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key={item.reportId}
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="督导服务评分"
            className="w-full max-w-[420px] rounded-t-[24px] bg-[var(--surface)] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.32)] sm:rounded-[24px] sm:p-6 dark:bg-[#1a1a1d]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    督导服务评分
                  </h3>
                  {totalPending > 1 ? (
                    <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--ink-2)]">
                      待评 {totalPending}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[12.5px] text-[var(--ink-3)]">
                  {item.kind === 'opening' ? '开业指导 · 5份报告已签字' : '线下巡检 · 报告已签字'}
                </p>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-[var(--ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)] active:scale-95"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </div>

            {/* 督导与门店信息卡片 */}
            <div className="mt-4 rounded-2xl bg-[var(--neutral-3)]/65 px-4 py-3 dark:bg-white/[0.05]">
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--ink-3)]">带教 / 巡检督导</span>
                <span className="font-bold text-[var(--ink)]">{item.inspectorName}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-[var(--ink-3)]">门店</span>
                <span className="truncate font-semibold text-[var(--ink-2)]">{item.storeName}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] tabular-nums">
                <span className="text-[var(--ink-3)]">巡检日期</span>
                <span className="text-[var(--ink-2)]">{item.patrolDate}</span>
              </div>
            </div>

            {/* 五星交互打分区 */}
            <div className="mt-5 flex flex-col items-center">
              <div
                className="flex items-center gap-2.5"
                role="radiogroup"
                aria-label="督导星级评价"
                onMouseLeave={() => setHoverStar(null)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= displayStar
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} 颗星`}
                      onMouseEnter={() => setHoverStar(star)}
                      onClick={() => setRating(star)}
                      className={`grid h-11 w-11 cursor-pointer place-items-center rounded-2xl border-0 transition active:scale-90 ${
                        active
                          ? 'bg-amber-500/12 text-amber-500'
                          : 'bg-[var(--neutral-3)]/60 text-[var(--ink-3)] hover:text-amber-400 dark:bg-white/[0.05]'
                      }`}
                    >
                      <StarIcon filled={active} size={26} />
                    </button>
                  )
                })}
              </div>
              <div className="mt-2.5 text-[13px] font-semibold text-[var(--ink)]">
                {STAR_LABELS[displayStar]}
              </div>
            </div>

            {/* 可选评语 */}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              maxLength={120}
              placeholder="补充对督导服务的评价（选填）"
              className="mt-4 w-full resize-none rounded-2xl border border-[var(--line)] bg-[var(--neutral-2)] px-3.5 py-2.5 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-3)] outline-none transition focus:border-[var(--primary)] dark:bg-white/[0.04]"
            />

            {/* 底部按钮 */}
            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onDismiss}
                className="h-10 flex-1 cursor-pointer rounded-xl border-0 bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] transition hover:text-[var(--ink)] active:scale-[0.985]"
              >
                稍后再评
              </button>
              <button
                type="button"
                onClick={() =>
                  onSubmit({
                    reportId: item.reportId,
                    rating,
                    comment
                  })
                }
                className="h-10 flex-[1.5] cursor-pointer rounded-xl border-0 bg-[var(--primary)] text-[13px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-92 active:scale-[0.985]"
              >
                提交评分
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

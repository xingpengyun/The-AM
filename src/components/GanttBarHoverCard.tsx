import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'

export interface GanttBarHoverData {
  rect: DOMRect
  title: string
  badge: string
  avatarText: string
  rangeText: string
  description?: string
  traineeText?: string
  metaNote?: string
}

interface GanttBarHoverCardProps {
  data: GanttBarHoverData | null
}

const CARD_WIDTH = 276
const CARD_GAP = 10

export default function GanttBarHoverCard({ data }: GanttBarHoverCardProps) {
  if (typeof document === 'undefined') return null

  const pos = data
    ? (() => {
        const vw = window.innerWidth
        const vh = window.innerHeight
        const rawLeft = data.rect.left + data.rect.width / 2 - CARD_WIDTH / 2
        const left = Math.max(12, Math.min(vw - CARD_WIDTH - 12, rawLeft))
        const preferBelow = data.rect.bottom + CARD_GAP + 148 <= vh
        const top = preferBelow ? data.rect.bottom + CARD_GAP : Math.max(12, data.rect.top - CARD_GAP)
        return { left, top, preferBelow }
      })()
    : null

  return createPortal(
    <AnimatePresence>
      {data && pos ? (
        <motion.div
          key="gantt-hover-card"
          role="tooltip"
          initial={{ opacity: 0, y: pos.preferBelow ? -4 : 4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.preferBelow ? -3 : 3, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            left: pos.left,
            top: pos.top,
            width: CARD_WIDTH,
            transform: pos.preferBelow ? undefined : 'translateY(-100%)',
            zIndex: 9999
          }}
          className="pointer-events-none rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.22),0_4px_10px_-4px_rgba(15,23,42,0.08)] dark:border-white/12 dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.75)]"
        >
          <div className="flex items-start gap-3">
            {/* 左侧圆形徽章（对标参考图 VC 头像） */}
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--bg-surface-subtle)] text-[12px] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border-default)]">
              {data.avatarText}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[13.5px] font-semibold leading-snug text-[var(--text-primary)]">
                  {data.title}
                </span>
                {data.badge ? (
                  <span className="shrink-0 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--accent)]">
                    {data.badge}
                  </span>
                ) : null}
              </div>

              {data.traineeText || data.description || data.metaNote ? (
                <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  {[
                    data.traineeText ? `培训人员：${data.traineeText}` : '',
                    data.description || '',
                    data.metaNote || ''
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : (
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-muted)]">
                  点击右侧更多按钮可编辑排期详情
                </p>
              )}

              <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-medium tabular-nums text-[var(--text-muted)]">
                <Ico name="calendar" size={13} className="shrink-0 opacity-80" />
                <span>{data.rangeText}</span>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

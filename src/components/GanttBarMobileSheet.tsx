import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'

export interface GanttBarSheetData {
  id: string
  title: string
  badge: string
  avatarText: string
  rangeText: string
  description?: string
  traineeText?: string
  metaNote?: string
  locked: boolean
}

interface GanttBarMobileSheetProps {
  data: GanttBarSheetData | null
  readOnly: boolean
  onClose: () => void
  onToggleLock: () => void
  onEdit: () => void
}

export default function GanttBarMobileSheet({
  data,
  readOnly,
  onClose,
  onToggleLock,
  onEdit
}: GanttBarMobileSheetProps) {
  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {data ? (
        <div
          className="fixed inset-0 z-[10000] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={data.title}
        >
          {/* 遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onClose}
          />

          {/* 底部半屏抽屉 */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.7 }}
            className="relative z-10 w-full max-w-md rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 pb-6 pt-3 shadow-[0_-12px_36px_-10px_rgba(15,23,42,0.28)] dark:border-white/12 dark:shadow-[0_-16px_42px_-10px_rgba(0,0,0,0.75)]"
          >
            {/* 顶部拖拽指示条 */}
            <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-[var(--border-strong)]" />

            <div className="flex items-start gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--bg-surface-subtle)] text-[13px] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--border-default)]">
                {data.avatarText}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                    {data.title}
                  </h3>
                  {data.badge ? (
                    <span className="shrink-0 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                      {data.badge}
                    </span>
                  ) : null}
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums text-[var(--text-muted)]">
                  <Ico name="calendar" size={13} className="shrink-0 opacity-85" />
                  <span>{data.rangeText}</span>
                </div>
              </div>

              {!readOnly ? (
                <button
                  type="button"
                  onClick={onToggleLock}
                  aria-pressed={data.locked}
                  aria-label={data.locked ? '解锁排期' : '锁定排期'}
                  className={`grid size-9 shrink-0 place-items-center rounded-full border transition-colors ${
                    data.locked
                      ? 'border-amber-500/45 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Ico name="lock" size={14} />
                </button>
              ) : null}
            </div>

            {data.traineeText || data.description || data.metaNote ? (
              <div className="mt-3.5 rounded-xl bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {[
                  data.traineeText ? `培训人员：${data.traineeText}` : '',
                  data.description || '',
                  data.metaNote || ''
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            ) : null}

            <div className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] py-2.5 text-[13.5px] font-medium text-[var(--text-secondary)] transition-colors active:scale-[0.985]"
              >
                关闭
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEdit()
                }}
                className="flex-1 rounded-xl bg-[var(--cta-bg)] py-2.5 text-[13.5px] font-semibold text-[var(--cta-text)] transition-opacity active:scale-[0.985]"
              >
                {readOnly ? '查看详情' : '编辑排期'}
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

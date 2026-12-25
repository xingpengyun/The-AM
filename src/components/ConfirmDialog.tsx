import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmText?: string
  cancelText?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = '确定',
  cancelText = '取消',
  tone = 'danger',
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onCancel])

  const isDanger = tone === 'danger'

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="confirm-backdrop"
          {...BACKDROP_VARIANTS}
          transition={BACKDROP_TRANSITION}
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
          onClick={onCancel}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[4px]"
        >
          <motion.div
            key="confirm-card"
            {...MODAL_VARIANTS}
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[368px] overflow-hidden rounded-[18px] bg-[var(--neutral-2)] p-6 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22),0_0_0_1px_rgba(15,23,42,0.04)] dark:bg-[var(--neutral-3)] dark:shadow-[0_24px_56px_-12px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isDanger
                    ? 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                    : 'bg-[var(--primary)]/10 text-[var(--primary)]'
                }`}
              >
                <Ico name={isDanger ? 'trash' : 'help'} size={15} />
              </span>
              <h3 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--neutral-12)]">
                {title}
              </h3>
            </div>

            <div className="mt-2.5 text-pretty text-[13px] leading-[1.6] text-[var(--neutral-11)]">
              {description}
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] bg-[var(--neutral-3)] px-4 text-[13px] font-medium text-[var(--neutral-12)] transition-colors hover:bg-[var(--neutral-4)] active:scale-[0.985] dark:bg-[var(--neutral-4)] dark:hover:bg-[var(--neutral-5)]"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`inline-flex h-9.5 cursor-pointer items-center justify-center rounded-[10px] px-4 text-[13px] font-semibold transition-colors active:scale-[0.985] ${
                  isDanger
                    ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C] dark:bg-[#EF4444] dark:hover:bg-[#DC2626]'
                    : 'bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90'
                }`}
              >
                {confirmText}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export interface PatrolDeleteConfirmModalProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onCancel: () => void
  onConfirm: () => void
}

export function PatrolDeleteConfirmModal({
  open,
  title,
  description,
  confirmLabel = '确认删除',
  onCancel,
  onConfirm
}: PatrolDeleteConfirmModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onCancel])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="patrol-delete-confirm-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onCancel}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/48 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="patrol-delete-confirm-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            role="alertdialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[22px] bg-[var(--surface,#ffffff)] p-5 shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)] dark:bg-[#1a1a1d] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.82)]"
          >
            <h3 className="text-[16px] font-bold text-[var(--min-ink,var(--ink))]">
              {title}
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--min-ink-2,var(--ink-2))]">
              {description}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[40px] cursor-pointer rounded-[12px] bg-[var(--neutral-3,#ebebef)] text-[13px] font-semibold text-[var(--min-ink,var(--ink))] transition active:scale-[0.98] dark:bg-[#242428] dark:text-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="min-h-[40px] cursor-pointer rounded-[12px] bg-rose-500 text-[13px] font-semibold text-white transition hover:bg-rose-600 active:scale-[0.98]"
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

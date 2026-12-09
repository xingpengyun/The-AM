import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'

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
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
          onClick={onCancel}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[5px]"
        >
          <motion.div
            key="confirm-card"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[0_24px_60px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                  isDanger
                    ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/18 dark:text-rose-400'
                    : 'bg-blue-500/12 text-blue-600 dark:bg-blue-500/18 dark:text-blue-400'
                }`}
              >
                <Ico name={isDanger ? 'trash' : 'help'} size={18} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-bold tracking-[-0.01em] text-[var(--ink)]">
                  {title}
                </h3>
                <div className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ink-2)]">
                  {description}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-[var(--line-soft)] pt-3.5">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-8.5 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-4 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--line-soft)]"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`inline-flex h-8.5 items-center justify-center rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors ${
                  isDanger
                    ? 'bg-rose-600 shadow-[0_8px_18px_-8px_rgba(225,29,72,0.6)] hover:bg-rose-700'
                    : 'bg-[var(--primary)] hover:opacity-90'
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

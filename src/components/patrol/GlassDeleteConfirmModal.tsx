import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

export interface GlassDeleteConfirmModalProps {
  open: boolean
  title?: string
  itemLabel: string
  onCancel: () => void
  onConfirm: () => void
}

/** 统一毛玻璃删除二次确认弹窗（支持浅/深主题与 ESC 关闭） */
export function GlassDeleteConfirmModal({
  open,
  title = '确认删除该项？',
  itemLabel,
  onCancel,
  onConfirm
}: GlassDeleteConfirmModalProps) {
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
          key="glass-del-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onCancel}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/28 p-4 backdrop-blur-md"
        >
          <motion.div
            key="glass-del-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="w-full max-w-[380px] rounded-[22px] bg-white/78 p-5 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.24)] backdrop-blur-2xl backdrop-saturate-[180%] dark:bg-[#1a1a1f]/78 dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.78)]"
          >
            <h3 className="text-[15.5px] font-bold text-[var(--min-ink)]">{title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--min-ink-2)]">
              「{itemLabel}」删除后需保存生效。
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-9 items-center rounded-full bg-black/[0.06] px-4 text-[12.5px] font-semibold text-[var(--min-ink)] transition hover:bg-black/[0.1] active:scale-[0.98] dark:bg-white/[0.09] dark:hover:bg-white/[0.14]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className="inline-flex h-9 items-center rounded-full bg-rose-500 px-4 text-[12.5px] font-semibold text-white transition hover:bg-rose-600 active:scale-[0.98]"
              >
                确认删除
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

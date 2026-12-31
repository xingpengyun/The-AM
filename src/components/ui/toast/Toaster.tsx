import { AnimatePresence, motion } from 'motion/react'
import { springBouncy } from '@/lib/motion'
import { useToast, type ToastType } from '@/lib/toast'
import { cn } from '@/lib/utils'

const badgeClass: Record<ToastType, string> = {
  info: 'bg-[var(--brand-soft)] text-[var(--primary)]',
  success: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]',
  warning: 'bg-[var(--amber-soft)] text-[var(--amber)]',
  error: 'bg-[rgba(220,38,38,0.12)] text-[#dc2626] dark:bg-[rgba(244,63,94,0.18)] dark:text-[#fda4af]'
}

function ToastIcon({ type }: { type: ToastType }) {
  if (type === 'success') {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    )
  }
  if (type === 'warning') {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    )
  }
  if (type === 'error') {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  )
}

export function Toaster() {
  const { toasts, dismissToast } = useToast()

  return (
    <div className="pointer-events-none fixed inset-x-4 top-[max(16px,env(safe-area-inset-top))] z-[2200] mx-auto flex max-w-[360px] flex-col gap-2 sm:inset-x-auto sm:right-4 sm:mx-0 sm:w-[360px]">
      <AnimatePresence initial={false}>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.94 }}
            transition={springBouncy}
            className="pointer-events-auto flex items-center gap-2.5 rounded-[16px] border-0 bg-white/88 px-3.5 py-2.5 text-[13px] font-medium text-[var(--ink)] shadow-[0_2px_6px_rgba(15,23,42,0.06),0_16px_36px_-10px_rgba(15,23,42,0.2)] backdrop-blur-xl backdrop-saturate-[180%] dark:bg-[#1c1c22]/88 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-10px_rgba(0,0,0,0.85)]"
            role="status"
          >
            <span
              className={cn(
                'grid h-6 w-6 shrink-0 place-items-center rounded-full',
                badgeClass[item.type]
              )}
              aria-hidden="true"
            >
              <ToastIcon type={item.type} />
            </span>
            <span className="min-w-0 flex-1 break-words text-left text-[13px] leading-[1.45]">{item.text}</span>
            <button
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[var(--ink-3)] transition-colors hover:bg-[var(--neutral-3)] hover:text-[var(--ink)] active:scale-95 dark:hover:bg-[var(--neutral-5)]"
              type="button"
              aria-label="关闭提示"
              onClick={() => dismissToast(item.id)}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

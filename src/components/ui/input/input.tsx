import { forwardRef, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends ComponentProps<'input'> {
  onEnter?: () => void
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, onKeyUp, onEnter, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        'flex h-[34px] w-full rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-[13px] text-[var(--text-primary)] shadow-none outline-none transition-colors duration-150 placeholder:text-[var(--text-muted)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      onKeyUp={(event) => {
        if (event.key === 'Enter') onEnter?.()
        onKeyUp?.(event)
      }}
      {...props}
    />
  )
})

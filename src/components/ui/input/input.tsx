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
        'flex h-[36px] w-full rounded-[10px] border border-transparent bg-[var(--neutral-3)] px-3 py-2 text-[13.5px] text-foreground outline-none transition-all duration-150 placeholder:text-muted-foreground hover:bg-[var(--neutral-4)] focus-visible:border-[var(--primary)] focus-visible:bg-[var(--surface)] focus-visible:shadow-[0_0_0_3px_rgba(37,99,235,0.14)] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[var(--neutral-5)] dark:hover:bg-[#24242b] dark:focus-visible:bg-[var(--neutral-4)] dark:focus-visible:shadow-[0_0_0_3px_rgba(94,120,255,0.22)]',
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

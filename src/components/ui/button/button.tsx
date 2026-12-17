import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'link'
export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon'

const base =
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-55'

const variants: Record<ButtonVariant, string> = {
  default:
    'bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgba(37,99,235,0.5)] hover:bg-primary-hover active:bg-primary-active',
  secondary:
    'bg-[var(--neutral-3)] text-foreground hover:bg-[var(--neutral-4)] dark:bg-[var(--neutral-5)] dark:hover:bg-[#26262e]',
  outline:
    'bg-[var(--surface)] text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.06)] hover:bg-[var(--neutral-3)] dark:bg-[var(--neutral-4)] dark:hover:bg-[var(--neutral-5)]',
  ghost: 'text-foreground hover:bg-[var(--neutral-3)] dark:hover:bg-[var(--neutral-5)]',
  link: 'text-primary underline-offset-4 hover:underline'
}

const sizes: Record<ButtonSize, string> = {
  default: 'h-[36px] rounded-full px-4 text-[13px]',
  sm: 'h-8 rounded-full px-3 text-xs',
  lg: 'h-10 rounded-full px-6 text-[13.5px]',
  icon: 'h-9 w-9 rounded-full'
}

/* 无组件库：variant / size 用普通映射组合类名 */
export function buttonVariants(options?: { variant?: ButtonVariant; size?: ButtonSize }): string {
  return cn(base, variants[options?.variant ?? 'default'], sizes[options?.size ?? 'default'])
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  loading?: boolean
}

export function Button({
  variant = 'default',
  size = 'default',
  type = 'button',
  block = false,
  loading = false,
  disabled = false,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size }), block && 'w-full', className)}
      {...props}
    >
      {loading ? (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="3" opacity="0.25" />
          <path d="M21.5 12A9.5 9.5 0 0 0 12 2.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ) : null}
      {children}
    </button>
  )
}

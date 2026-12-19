import type { ComponentProps } from 'react'
import { motion } from 'motion/react'
import { springSnappy } from '@/lib/motion'
import { cn } from '@/lib/utils'

export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'link'
export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon'

const base =
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#165DFF]/25 disabled:pointer-events-none disabled:opacity-55 touch-manipulation'

const variants: Record<ButtonVariant, string> = {
  default:
    'border border-[var(--luminous-blue-border)] [background:var(--luminous-blue-bg)] text-white [box-shadow:var(--luminous-blue-shadow)] hover:brightness-105',
  secondary:
    'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-none hover:bg-[var(--bg-surface-hover)]',
  outline:
    'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-none hover:bg-[var(--bg-surface-hover)]',
  ghost: 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]',
  link: 'text-[var(--accent)] underline-offset-4 hover:underline'
}

const sizes: Record<ButtonSize, string> = {
  default: 'min-h-[40px] md:min-h-0 h-[36px] rounded-md px-4 text-[13px]',
  sm: 'min-h-[40px] md:min-h-0 h-8 rounded-md px-3 text-xs',
  lg: 'h-10 rounded-md px-6 text-[13.5px]',
  icon: 'min-h-[40px] min-w-[40px] md:min-h-0 md:min-w-0 h-9 w-9 rounded-md'
}

/* 无组件库：variant / size 用普通映射组合类名 */
export function buttonVariants(options?: { variant?: ButtonVariant; size?: ButtonSize }): string {
  return cn(base, variants[options?.variant ?? 'default'], sizes[options?.size ?? 'default'])
}

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'> {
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
  const isDisabled = disabled || loading

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : { scale: 0.96 }}
      transition={springSnappy}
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
    </motion.button>
  )
}

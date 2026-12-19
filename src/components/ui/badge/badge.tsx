import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type BadgeVariant =
  | 'default'
  | 'mint'
  | 'peach'
  | 'lemon'
  | 'sakura'
  | 'lavender'
  | 'sky'

const base =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors'

const variants: Record<BadgeVariant, string> = {
  default: 'border-[#DCE1E9] bg-[#F5F7FA] text-[#5E6B80] dark:border-white/15 dark:bg-white/8 dark:text-slate-300',
  mint: 'border-[#B5E5D2] bg-[#E8F7F1] text-[#008A5E] dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300',
  peach: 'border-[#F8D8AE] bg-[#FEF4E6] text-[#C96A00] dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-amber-300',
  lemon: 'border-[#F8D8AE] bg-[#FEF4E6] text-[#C96A00] dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-amber-300',
  sakura: 'border-[#F7C2C7] bg-[#FDECEE] text-[#CB2634] dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-300',
  lavender: 'border-[#BEDAFF] bg-[#EBF2FF] text-[#165DFF] dark:border-blue-400/25 dark:bg-blue-500/15 dark:text-blue-300',
  sky: 'border-[#B6DCFA] bg-[#E8F4FD] text-[#0277BD] dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-sky-300'
}

/* 无组件库：variant 用普通映射组合类名 */
export function badgeVariants(options?: { variant?: BadgeVariant }): string {
  return cn(base, variants[options?.variant ?? 'default'])
}

export interface BadgeProps extends ComponentProps<'span'> {
  variant?: BadgeVariant
}

export function Badge({ variant = 'default', className, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {children}
    </span>
  )
}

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
  'inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] border px-2 py-0.5 text-[10.5px] font-semibold'

const variants: Record<BadgeVariant, string> = {
  default: 'border-border bg-muted text-muted-foreground',
  mint: 'border-transparent bg-candy-mint text-candy-mint-ink',
  peach: 'border-transparent bg-candy-peach text-candy-peach-ink',
  lemon: 'border-transparent bg-candy-lemon text-candy-lemon-ink',
  sakura: 'border-transparent bg-candy-sakura text-candy-sakura-ink',
  lavender: 'border-transparent bg-candy-lavender text-candy-lavender-ink',
  sky: 'border-transparent bg-candy-sky text-candy-sky-ink'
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

import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type CardAccent = 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'accent'

export interface CardProps extends ComponentProps<'div'> {
  /** 开启可交互悬停边框反馈（默认 false） */
  interactive?: boolean
  /** 保留向后兼容 prop（不再渲染单边彩色粗条） */
  accent?: CardAccent
  /** 保留向后兼容 prop */
  accentStyle?: 'bar' | 'glow' | 'both'
}

export function Card({
  interactive = false,
  accent: _accent,
  accentStyle: _accentStyle,
  className,
  children,
  ...props
}: CardProps) {
  void _accent
  void _accentStyle
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-none',
        interactive && [
          'group cursor-pointer transition-colors duration-150',
          'hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-subtle)]'
        ],
        className
      )}
      {...props}
    >
      <div className="relative z-10 flex h-full flex-col">{children}</div>
    </div>
  )
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1.5 px-5 pt-5 pb-3', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      className={cn('text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p className={cn('text-[12.5px] leading-relaxed text-[var(--ink-3)]', className)} {...props} />
  )
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex-1 px-5 pb-5', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'mt-auto flex items-center justify-between gap-2 border-t border-[var(--line-soft)] px-5 py-3',
        className
      )}
      {...props}
    />
  )
}

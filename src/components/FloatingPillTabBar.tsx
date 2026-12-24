import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { SPRING_PILL } from '@/lib/motion'
import { cn } from '@/lib/utils'

export type FloatingPillTabItem = {
  key: string
  label: string
  icon: IconName
}

export interface FloatingPillTabBarProps {
  items: FloatingPillTabItem[]
  activeKey?: string | null
  onSelect: (key: string) => void
  ariaLabel?: string
  size?: 'default' | 'lg'
  tone?: 'auto' | 'dark'
  iconOnly?: boolean
  className?: string
}

export function FloatingPillTabBar({
  items,
  activeKey,
  onSelect,
  ariaLabel = '底部主导航',
  size = 'lg',
  tone = 'auto',
  iconOnly = false,
  className
}: FloatingPillTabBarProps) {
  const isLarge = size === 'lg'
  const isDarkTone = tone === 'dark'

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'brand-floating-dock pointer-events-auto inline-flex items-center rounded-full backdrop-blur-[22px] backdrop-saturate-[180%]',
        isDarkTone
          ? 'bg-[#101014]/45 text-white shadow-[0_14px_34px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_1px_rgba(255,255,255,0.12)]'
          : [
              'bg-white/45 text-[var(--text-primary,#14181F)]',
              'shadow-[0_12px_30px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.85),inset_0_0_0_1px_rgba(255,255,255,0.45)]',
              'dark:bg-[#14161D]/45 dark:text-[var(--text-primary,#F1F3F7)]',
              'dark:shadow-[0_14px_34px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.2),inset_0_0_0_1px_rgba(255,255,255,0.12)]'
            ],
        isLarge
          ? iconOnly
            ? 'h-[60px] w-full max-w-[360px] gap-1 px-2.5'
            : 'w-full max-w-[380px] gap-1 p-1.5'
          : iconOnly
            ? 'h-[54px] w-[calc(100%-24px)] max-w-[320px] gap-0.5 px-2'
            : 'w-[calc(100%-20px)] max-w-[340px] gap-0.5 p-1',
        className
      )}
    >
      {items.map(({ key, label, icon }) => {
        const isActive = activeKey === key
        return (
          <button
            key={key}
            type="button"
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            data-active={isActive ? 'true' : 'false'}
            onClick={() => onSelect(key)}
            className={cn(
              'brand-dock-item relative flex flex-1 min-w-0 flex-col items-center justify-center rounded-full select-none',
              'transition-[color,transform] duration-150 active:scale-[0.94]',
              isDarkTone
                ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70'
                : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#3B5BDB)]',
              iconOnly
                ? 'h-full py-1'
                : isLarge
                  ? 'gap-0.5 px-2.5 py-2'
                  : 'gap-0.5 px-1.5 py-1.5',
              isDarkTone
                ? isActive
                  ? 'text-[#637bff]'
                  : 'text-white/55 hover:text-white/85'
                : isActive
                  ? 'text-[var(--primary,#4f46e5)]'
                  : 'text-[var(--text-primary,#18181b)]/60 hover:text-[var(--text-primary,#18181b)] dark:text-[var(--text-primary,#F1F3F7)]/65 dark:hover:text-[var(--text-primary,#F1F3F7)]'
            )}
          >
            {isActive && !iconOnly ? (
              <motion.span
                layoutId="floating-dock-active-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
                className={cn(
                  'brand-dock-active-pill pointer-events-none absolute inset-0 rounded-full',
                  isDarkTone ? 'bg-white/[0.16]' : 'bg-black/[0.08] dark:bg-white/[0.14]'
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 flex flex-col items-center justify-center',
                iconOnly ? 'gap-1.5' : 'gap-0.5'
              )}
            >
              <Ico
                name={icon}
                size={iconOnly ? (isLarge ? 23 : 22) : isLarge ? 21 : 19}
                strokeWidth={isActive ? 2.1 : 1.7}
                weight={isActive ? 'fill' : 'regular'}
              />
              {iconOnly ? (
                <span className="h-1 w-1" aria-hidden="true">
                  {isActive ? (
                    <motion.span
                      layoutId="floating-dock-active-dot"
                      transition={SPRING_PILL}
                      className={cn(
                        'block h-1 w-1 rounded-full',
                        isDarkTone ? 'bg-[#637bff]' : 'bg-[var(--primary,#4f46e5)]'
                      )}
                    />
                  ) : null}
                </span>
              ) : (
                <span
                  className={cn(
                    'max-w-full truncate leading-tight tracking-tight',
                    isLarge ? 'text-[11px]' : 'text-[10px]',
                    isActive ? 'font-semibold' : 'font-medium'
                  )}
                >
                  {label}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </nav>
  )
}

export default FloatingPillTabBar

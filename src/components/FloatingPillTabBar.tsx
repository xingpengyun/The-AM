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
  className?: string
}

export function FloatingPillTabBar({
  items,
  activeKey,
  onSelect,
  ariaLabel = '底部主导航',
  size = 'lg',
  tone = 'auto',
  className
}: FloatingPillTabBarProps) {
  const isLarge = size === 'lg'
  const isDarkTone = tone === 'dark'

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'brand-floating-dock pointer-events-auto inline-flex items-center rounded-full backdrop-blur-[8px] backdrop-saturate-150',
        isDarkTone
          ? 'bg-[#12151E]/46 text-white shadow-[0_12px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_0_0_1px_rgba(255,255,255,0.12)]'
          : [
              'bg-white/25 text-[var(--text-primary,#14181F)]',
              'shadow-[0_10px_30px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.75),inset_0_0_0_1px_rgba(255,255,255,0.35)]',
              'dark:bg-[#181C26]/35 dark:text-[var(--text-primary,#F1F3F7)]',
              'dark:shadow-[0_12px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_0_0_1px_rgba(255,255,255,0.12)]'
            ],
        isLarge
          ? 'w-full max-w-[380px] gap-1 p-1.5'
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
              'transition-[color,transform] duration-150 active:scale-[0.96]',
              isDarkTone
                ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70'
                : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent,#3B5BDB)]',
              isLarge ? 'gap-0.5 px-2.5 py-2' : 'gap-0.5 px-1.5 py-1.5',
              isDarkTone
                ? isActive
                  ? 'text-white'
                  : 'text-white/65 hover:text-white/90'
                : isActive
                  ? 'text-[var(--accent,#3B5BDB)]'
                  : 'text-[var(--text-primary,#14181F)]/75 hover:text-[var(--text-primary,#14181F)] dark:text-[var(--text-primary,#F1F3F7)]/75 dark:hover:text-[var(--text-primary,#F1F3F7)]'
            )}
          >
            {isActive ? (
              <motion.span
                layoutId="floating-dock-active-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
                className={cn(
                  'brand-dock-active-pill pointer-events-none absolute inset-0 rounded-full',
                  isDarkTone ? 'bg-white/[0.18]' : 'bg-black/[0.08] dark:bg-white/[0.14]'
                )}
              />
            ) : null}
            <span className="relative z-10 flex flex-col items-center justify-center gap-0.5">
              <Ico
                name={icon}
                size={isLarge ? 21 : 19}
                strokeWidth={isActive ? 2.1 : 1.75}
                weight={isActive ? 'fill' : 'regular'}
              />
              <span
                className={cn(
                  'max-w-full truncate leading-tight tracking-tight',
                  isLarge ? 'text-[11px]' : 'text-[10px]',
                  isActive ? 'font-semibold' : 'font-medium'
                )}
              >
                {label}
              </span>
            </span>
          </button>
        )
      })}
    </nav>
  )
}

export default FloatingPillTabBar

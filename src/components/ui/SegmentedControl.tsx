import { useId } from 'react'
import { motion } from 'motion/react'
import { springBouncy, springSnappy } from '@/lib/motion'
import { cn } from '@/lib/utils'

export interface SegmentedOption<T extends string | number> {
  value: T
  label: string
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string | number> {
  options: SegmentedOption<T>[]
  value: T | null | undefined
  onChange: (value: T) => void
  disabled?: boolean
  layoutId?: string
  variant?: 'brand' | 'surface'
  size?: 'sm' | 'md'
  className?: string
  'aria-label'?: string
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
  layoutId,
  variant = 'brand',
  size = 'md',
  className,
  'aria-label': ariaLabel
}: SegmentedControlProps<T>) {
  const autoId = useId()
  const pillId = layoutId ?? `seg-pill-${autoId}`

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'ui-segmented',
        `ui-segmented--${variant}`,
        `ui-segmented--${size}`,
        disabled && 'is-disabled',
        className
      )}
    >
      {options.map((opt) => {
        const isSelected = value === opt.value
        const isBtnDisabled = disabled || opt.disabled
        return (
          <motion.button
            key={String(opt.value)}
            type="button"
            disabled={isBtnDisabled}
            aria-pressed={isSelected}
            whileTap={isBtnDisabled ? undefined : { scale: 0.96 }}
            transition={springSnappy}
            onClick={() => !isBtnDisabled && onChange(opt.value)}
            className={cn('ui-segmented-btn', isSelected && 'is-active')}
          >
            {isSelected ? (
              <motion.span
                layoutId={pillId}
                transition={springBouncy}
                className="ui-segmented-pill"
                aria-hidden="true"
              />
            ) : null}
            <span className="ui-segmented-label">{opt.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

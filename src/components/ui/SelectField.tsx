import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { SPRING_PANEL } from '@/lib/motion'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
  hint?: string
  disabled?: boolean
}

export interface SelectFieldProps {
  id?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  searchable?: boolean
  searchPlaceholder?: string
  emptyText?: string
  className?: string
  'aria-label'?: string
}

interface MenuPos {
  top: number
  left: number
  width: number
  placement: 'bottom' | 'top'
}

export function SelectField({
  id,
  value,
  options,
  onChange,
  placeholder = '请选择',
  disabled = false,
  searchable,
  searchPlaceholder = '搜索选项…',
  emptyText = '无匹配项',
  className,
  'aria-label': ariaLabel
}: SelectFieldProps) {
  const autoId = useId()
  const listboxId = `${id ?? autoId}-listbox`
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [pos, setPos] = useState<MenuPos | null>(null)

  const enableSearch = searchable ?? options.length >= 8

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    if (!enableSearch || !trimmed) return options
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        (opt.hint && opt.hint.toLowerCase().includes(trimmed))
    )
  }, [enableSearch, options, query])

  const updatePosition = () => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const estimatedHeight = Math.min(280, Math.max(120, filteredOptions.length * 36 + (enableSearch ? 52 : 16)))
    const spaceBelow = window.innerHeight - rect.bottom
    const placement: 'bottom' | 'top' =
      spaceBelow < estimatedHeight + 12 && rect.top > spaceBelow ? 'top' : 'bottom'

    const width = Math.max(rect.width, 180)
    const maxLeft = window.innerWidth - width - 12
    const left = Math.max(12, Math.min(rect.left, maxLeft))
    const top = placement === 'bottom' ? rect.bottom + 6 : rect.top - 6

    setPos({ top, left, width, placement })
  }

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    const onReflow = () => updatePosition()
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, filteredOptions.length])

  useEffect(() => {
    if (!open) {
      setQuery('')
      setActiveIndex(-1)
      return
    }
    const idx = filteredOptions.findIndex((opt) => opt.value === value && !opt.disabled)
    setActiveIndex(idx >= 0 ? idx : filteredOptions.findIndex((opt) => !opt.disabled))
    if (enableSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return
      }
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const moveActive = (delta: 1 | -1) => {
    if (filteredOptions.length === 0) return
    let next = activeIndex
    for (let i = 0; i < filteredOptions.length; i += 1) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length
      if (!filteredOptions[next]?.disabled) {
        setActiveIndex(next)
        return
      }
    }
  }

  const commitOption = (opt: SelectOption | undefined) => {
    if (!opt || opt.disabled) return
    onChange(opt.value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveActive(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveActive(-1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      commitOption(filteredOptions[activeIndex])
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={cn(
          'ui-select-trigger',
          open && 'is-open',
          !selectedOption && 'is-placeholder',
          className
        )}
      >
        <span className="ui-select-value">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={cn('ui-select-chevron', open && 'is-open')}
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos ? (
            <motion.div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              initial={{
                opacity: 0,
                scale: 0.98,
                y: pos.placement === 'bottom' ? -4 : 4
              }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{
                opacity: 0,
                scale: 0.98,
                y: pos.placement === 'bottom' ? -3 : 3
              }}
              transition={SPRING_PANEL}
              style={{
                position: 'fixed',
                left: pos.left,
                top: pos.top,
                width: pos.width,
                transform: pos.placement === 'top' ? 'translateY(-100%)' : undefined,
                transformOrigin: pos.placement === 'top' ? 'bottom center' : 'top center'
              }}
              className="ui-select-popover"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              {enableSearch ? (
                <div className="ui-select-search">
                  <svg
                    className="ui-select-search-ico"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    placeholder={searchPlaceholder}
                    onChange={(e) => {
                      setQuery(e.target.value)
                      setActiveIndex(0)
                    }}
                    onKeyDown={handleKeyDown}
                  />
                </div>
              ) : null}

              <div className="ui-select-list">
                {filteredOptions.length === 0 ? (
                  <div className="ui-select-empty">{emptyText}</div>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const isSelected = opt.value === value
                    const isActive = idx === activeIndex
                    return (
                      <button
                        key={opt.value || '__empty__'}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => commitOption(opt)}
                        className={cn(
                          'ui-select-option',
                          isSelected && 'is-selected',
                          isActive && 'is-active'
                        )}
                      >
                        <span className="ui-select-option-label">{opt.label}</span>
                        {opt.hint ? (
                          <span className="ui-select-option-hint">{opt.hint}</span>
                        ) : null}
                        {isSelected ? (
                          <svg
                            className="ui-select-check"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        ) : null}
                      </button>
                    )
                  })
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}

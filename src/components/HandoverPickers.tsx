import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import { CHINA_REGIONS, pinyinInitialOf } from '@/data/china-regions'

const triggerCls =
  'flex min-h-[44px] sm:min-h-0 sm:h-9 w-full items-center justify-between gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--min-pod)] px-3 text-left text-[13px] text-[var(--min-ink)] outline-none transition hover:border-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)]'

const popoverCls =
  'min-pop-in absolute left-0 top-[calc(100%+6px)] z-50 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-2.5 shadow-[var(--elevation-pop)]'

function useClickOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, ref])
}

function fmtDotDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}.${m}.${day}`
}

function fmtIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseDotDate(val: string): Date | null {
  const m = val.trim().match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

export type SelectOption = string | { value: string; label: string }

/* 1. 自定义风格下拉选择器（Portal 定位，避免被 overflow-hidden 卡片或抽屉裁切） */
export function HandoverSelect({
  value,
  options,
  placeholder = '请选择',
  size = 'md',
  className = '',
  ariaLabel,
  disabled = false,
  onChange
}: {
  value: string
  options: SelectOption[]
  placeholder?: string
  size?: 'sm' | 'md'
  className?: string
  ariaLabel?: string
  disabled?: boolean
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{
    left: number
    minWidth: number
    top?: number
    bottom?: number
    maxHeight: number
  } | null>(null)

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string' ? { value: opt, label: opt } : opt
      ),
    [options]
  )
  const selectedLabel = normalized.find((opt) => opt.value === value)?.label ?? ''
  const sizeCls =
    size === 'sm'
      ? 'h-8 rounded-[8px] px-2.5 text-[12px]'
      : 'h-9 rounded-lg px-3 text-[13px]'

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (wrapRef.current?.contains(target) || popRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    const update = () => {
      const rect = wrapRef.current?.getBoundingClientRect()
      if (!rect) return
      const minWidth = Math.min(rect.width, window.innerWidth - 24)
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - minWidth - 12))
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const spaceAbove = rect.top - 12
      const estH = Math.min(Math.max(normalized.length, 1) * 34 + 20, 240)
      const openUpward = spaceBelow < Math.min(estH, 160) && spaceAbove > spaceBelow
      if (openUpward) {
        setPos({
          left,
          minWidth,
          bottom: window.innerHeight - rect.top + 6,
          maxHeight: Math.min(220, Math.max(100, spaceAbove - 12))
        })
      } else {
        setPos({
          left,
          minWidth,
          top: rect.bottom + 6,
          maxHeight: Math.min(220, Math.max(100, spaceBelow - 12))
        })
      }
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, normalized.length])

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        className={`flex w-full items-center justify-between gap-2 border border-[var(--line-strong)] bg-[var(--min-pod)] text-left text-[var(--min-ink)] outline-none transition hover:border-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)] disabled:cursor-not-allowed disabled:opacity-55 ${sizeCls}`}
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((v) => !v)
        }}
      >
        <span className={selectedLabel ? 'truncate text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {selectedLabel || placeholder}
        </span>
        <Ico
          name="chevron-down"
          size={13}
          className={`shrink-0 text-[var(--min-ink-3)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={popRef}
              style={{
                left: pos.left,
                minWidth: pos.minWidth,
                top: pos.top,
                bottom: pos.bottom
              }}
              className="min-pop-in fixed z-[1400] max-w-[calc(100vw-24px)] rounded-xl border-0 bg-[var(--surface)] p-2 shadow-[0_16px_38px_-10px_rgba(15,23,42,0.22),0_4px_12px_-4px_rgba(15,23,42,0.08)] dark:bg-[var(--neutral-3)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.68)]"
            >
              <div
                style={{ maxHeight: pos.maxHeight }}
                className="space-y-0.5 overflow-y-auto"
              >
                {normalized.length > 0 ? (
                  normalized.map((opt) => {
                    const selected = opt.value === value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChange(opt.value)
                          setOpen(false)
                        }}
                        className={`flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition ${
                          selected
                            ? 'bg-[var(--min-blue-soft)] font-semibold text-[var(--min-blue-ink)]'
                            : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {selected ? <Ico name="check" size={12} /> : null}
                      </button>
                    )
                  })
                ) : (
                  <div className="px-2.5 py-2 text-center text-[12px] text-[var(--min-ink-3)]">
                    暂无可选项
                  </div>
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  )
}

/* 2. 自定义单日历选择器（Portal 定位，避免被侧栏/抽屉裁切） */
export function HandoverDatePicker({
  value,
  placeholder = '选择签约日期',
  format = 'dot',
  size = 'md',
  minDate,
  allowClear = true,
  className = '',
  triggerClassName = '',
  onChange
}: {
  value: string
  placeholder?: string
  format?: 'dot' | 'iso'
  size?: 'sm' | 'md'
  minDate?: string
  allowClear?: boolean
  className?: string
  triggerClassName?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const parsed = useMemo(() => parseDotDate(value), [value])
  const [cursor, setCursor] = useState<Date>(() => parsed ?? new Date())

  useEffect(() => {
    if (open && parsed) setCursor(parsed)
  }, [open, parsed])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (wrapRef.current?.contains(target) || popRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    const update = () => {
      const rect = wrapRef.current?.getBoundingClientRect()
      if (!rect) return
      const popW = 264
      const popH = 292
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 12))
      const spaceBelow = window.innerHeight - rect.bottom
      const top =
        spaceBelow < popH + 10 && rect.top > popH + 10
          ? rect.top - popH - 6
          : rect.bottom + 6
      setPos({ top: Math.max(12, top), left })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const todayDate = new Date()
  const todayIsoStr = fmtIsoDate(todayDate)
  const dateSizeCls =
    size === 'sm'
      ? 'h-8 rounded-[8px] px-2.5 text-[12px]'
      : 'h-9 rounded-lg px-3 text-[13px]'

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        className={
          triggerClassName ||
          `flex w-full items-center justify-between gap-2 border border-[var(--line-strong)] bg-[var(--min-pod)] text-left text-[var(--min-ink)] outline-none transition hover:border-[var(--min-ink-3)] focus:border-[var(--min-ink)] focus:shadow-[0_0_0_3px_var(--min-neutral-soft)] ${dateSizeCls}`
        }
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate font-mono text-[12.5px] text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="calendar" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={popRef}
              style={{ top: pos.top, left: pos.left }}
              className="min-pop-in fixed z-[1400] w-[264px] max-w-[calc(100vw-24px)] rounded-2xl border-0 bg-[var(--surface)] p-3 shadow-[0_16px_38px_-10px_rgba(15,23,42,0.22),0_4px_12px_-4px_rgba(15,23,42,0.08)] dark:bg-[var(--neutral-3)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.68)]"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-full text-[var(--ink-2)] transition hover:bg-[var(--neutral-3)] dark:hover:bg-[var(--neutral-4)]"
                  onClick={() => setCursor(new Date(year, month - 1, 1))}
                  aria-label="上个月"
                >
                  <Ico name="chevron-left" size={13} />
                </button>
                <span className="text-[13px] font-semibold text-[var(--ink)]">
                  {year}年{month + 1}月
                </span>
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-full text-[var(--ink-2)] transition hover:bg-[var(--neutral-3)] dark:hover:bg-[var(--neutral-4)]"
                  onClick={() => setCursor(new Date(year, month + 1, 1))}
                  aria-label="下个月"
                >
                  <Ico name="chevron-right" size={13} />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--ink-3)]">
                {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: offset }).map((_, i) => (
                  <span key={`e-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const d = new Date(year, month, idx + 1)
                  const isoStr = fmtIsoDate(d)
                  const formatted = format === 'iso' ? isoStr : fmtDotDate(d)
                  const selected = formatted === value
                  const isToday = isoStr === todayIsoStr
                  const isDisabled = Boolean(minDate && isoStr < minDate)
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        onChange(formatted)
                        setOpen(false)
                      }}
                      className={`grid h-7 place-items-center rounded-lg font-mono text-[11.5px] tabular-nums transition active:scale-95 ${
                        selected
                          ? 'bg-[var(--primary)] font-bold text-[var(--primary-foreground)] shadow-[0_4px_10px_-3px_rgba(79,70,229,0.5)]'
                          : isDisabled
                            ? 'cursor-not-allowed text-[var(--ink-3)]/35'
                            : isToday
                              ? 'bg-[var(--brand-soft)] font-semibold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)]'
                              : 'text-[var(--ink)] hover:bg-[var(--neutral-3)] dark:hover:bg-[var(--neutral-4)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              <div className="mt-2.5 flex items-center justify-between pt-1.5">
                {allowClear && value ? (
                  <button
                    type="button"
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)]"
                    onClick={() => {
                      onChange('')
                      setOpen(false)
                    }}
                  >
                    清除
                  </button>
                ) : (
                  <span />
                )}
                {!minDate || todayIsoStr >= minDate ? (
                  <button
                    type="button"
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)] transition hover:bg-[var(--brand-soft)]"
                    onClick={() => {
                      onChange(format === 'iso' ? todayIsoStr : fmtDotDate(todayDate))
                      setOpen(false)
                    }}
                  >
                    今天
                  </button>
                ) : null}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  )
}

/* 3. 自定义日期范围选择器（合作期限） */
export function HandoverDateRangePicker({
  value,
  placeholder = '选择合作起止日期范围',
  onChange
}: {
  value: string
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  const [startDate, setStartDate] = useState<Date | null>(null)
  const [endDate, setEndDate] = useState<Date | null>(null)
  const [cursor, setCursor] = useState<Date>(() => new Date())

  useEffect(() => {
    if (!open) return
    const parts = value.split('-').map((s) => parseDotDate(s))
    setStartDate(parts[0] ?? null)
    setEndDate(parts[1] ?? null)
    if (parts[0]) setCursor(parts[0])
  }, [open, value])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  const applyRange = (s: Date, e: Date) => {
    const [a, b] = s.getTime() <= e.getTime() ? [s, e] : [e, s]
    onChange(`${fmtDotDate(a)}-${fmtDotDate(b)}`)
    setOpen(false)
  }

  const pickQuickYears = (years: number) => {
    const base = startDate ?? new Date()
    const end = new Date(base.getFullYear() + years, base.getMonth(), base.getDate() - 1)
    applyRange(base, end)
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate font-mono text-[12.5px] text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="calendar" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} w-[272px]`}>
          <div className="mb-2 flex items-center justify-between px-1">
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
            >
              <Ico name="chevron-left" size={13} />
            </button>
            <span className="text-[12.5px] font-bold text-[var(--min-ink)]">
              {year}年{month + 1}月
            </span>
            <button
              type="button"
              className="grid h-6 w-6 place-items-center rounded-md text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
            >
              <Ico name="chevron-right" size={13} />
            </button>
          </div>

          <div className="mb-2 flex items-center gap-1.5 px-0.5">
            {[1, 2, 3].map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => pickQuickYears(yr)}
                className="flex-1 rounded-md border border-[var(--line-soft)] bg-[var(--min-pod-soft)] py-1 text-[11px] font-semibold text-[var(--min-ink-2)] hover:border-[var(--min-blue)] hover:text-[var(--min-blue-ink)]"
              >
                {yr} 年期
              </button>
            ))}
          </div>

          <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--min-ink-3)]">
            {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: offset }).map((_, i) => (
              <span key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const d = new Date(year, month, idx + 1)
              const t = d.getTime()
              const st = startDate?.getTime()
              const et = endDate?.getTime()
              const isEdge = (st !== undefined && t === st) || (et !== undefined && t === et)
              const inRange =
                st !== undefined && et !== undefined && t > Math.min(st, et) && t < Math.max(st, et)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (!startDate || (startDate && endDate)) {
                      setStartDate(d)
                      setEndDate(null)
                    } else {
                      setEndDate(d)
                      applyRange(startDate, d)
                    }
                  }}
                  className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium transition ${
                    isEdge
                      ? 'bg-[var(--min-blue)] font-bold text-white'
                      : inRange
                        ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                        : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                  }`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-[var(--line-soft)] pt-1.5 text-[11px] text-[var(--min-ink-3)]">
            <span>{startDate && !endDate ? '请再点选结束日期' : '点选起止日期或快捷年限'}</span>
            {value ? (
              <button
                type="button"
                className="font-medium hover:text-[var(--min-ink)]"
                onClick={() => {
                  setStartDate(null)
                  setEndDate(null)
                  onChange('')
                  setOpen(false)
                }}
              >
                清除
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* 4. 自定义省市地区选择器（签约区域） */
export function HandoverRegionPicker({
  value,
  placeholder = '请选择签约省市地区',
  onChange
}: {
  value: string
  placeholder?: string
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [activeProvince, setActiveProvince] = useState(CHINA_REGIONS[0].province)
  const [activeProvLetter, setActiveProvLetter] = useState('')
  const [activeCityLetter, setActiveCityLetter] = useState('')
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const provinceListRef = useRef<HTMLDivElement | null>(null)
  const cityListRef = useRef<HTMLDivElement | null>(null)
  useClickOutside(wrapRef, open, () => setOpen(false))

  useEffect(() => {
    if (!open) {
      setKeyword('')
      return
    }
    if (!value) return
    const matched = CHINA_REGIONS.find((r) => value.startsWith(r.province))
    if (matched) setActiveProvince(matched.province)
  }, [open, value])

  const cities = useMemo(
    () => CHINA_REGIONS.find((r) => r.province === activeProvince)?.cities ?? [],
    [activeProvince]
  )

  const provinceLetters = useMemo(() => {
    const seen = new Set<string>()
    for (const r of CHINA_REGIONS) seen.add(pinyinInitialOf(r.province))
    return Array.from(seen)
  }, [])

  const cityLetters = useMemo(() => {
    const seen = new Set<string>()
    for (const c of cities) seen.add(pinyinInitialOf(c))
    return Array.from(seen)
  }, [cities])

  useEffect(() => {
    setActiveCityLetter(cityLetters[0] ?? '')
    if (cityListRef.current) cityListRef.current.scrollTop = 0
  }, [activeProvince, cityLetters])

  const scrollToLetter = (
    container: HTMLDivElement | null,
    letter: string,
    setActive: (l: string) => void
  ) => {
    setActive(letter)
    if (!container) return
    const target = container.querySelector<HTMLElement>(`[data-letter="${letter}"]`)
    if (target) {
      container.scrollTo({ top: target.offsetTop - container.offsetTop, behavior: 'smooth' })
    }
  }

  const searchResults = useMemo(() => {
    const q = keyword.trim()
    if (!q) return []
    const hits: Array<{ province: string; city: string; full: string }> = []
    for (const reg of CHINA_REGIONS) {
      for (const city of reg.cities) {
        if (reg.province.includes(q) || city.includes(q)) {
          hits.push({ province: reg.province, city, full: `${reg.province} · ${city}` })
        }
      }
    }
    return hits
  }, [keyword])

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        className={triggerCls}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={value ? 'truncate text-[var(--min-ink)]' : 'truncate text-[var(--min-ink-3)]'}>
          {value || placeholder}
        </span>
        <Ico name="map" size={13} className="shrink-0 text-[var(--min-ink-3)]" />
      </button>

      {open ? (
        <div className={`${popoverCls} w-[348px]`}>
          <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--min-pod-soft)] px-2 py-1">
            <Ico name="search" size={12} className="shrink-0 text-[var(--min-ink-3)]" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索省/市（如：安阳）"
              className="w-full bg-transparent text-[12px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)]"
            />
            {keyword ? (
              <button
                type="button"
                className="text-[11px] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
                onClick={() => setKeyword('')}
              >
                清除
              </button>
            ) : null}
          </div>

          {keyword.trim() ? (
            <div className="max-h-[220px] space-y-0.5 overflow-y-auto">
              {searchResults.length === 0 ? (
                <div className="py-6 text-center text-[12px] text-[var(--min-ink-3)]">
                  未找到匹配的省市地区
                </div>
              ) : (
                searchResults.map((item) => {
                  const selected = value === item.full
                  return (
                    <button
                      key={item.full}
                      type="button"
                      onClick={() => {
                        onChange(item.full)
                        setOpen(false)
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition ${
                        selected
                          ? 'bg-[var(--min-blue)] font-semibold text-white'
                          : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                      }`}
                    >
                      <span className="truncate">{item.full}</span>
                      {selected ? <Ico name="check" size={11} /> : null}
                    </button>
                  )
                })
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {/* 左侧：省份列表 + 右侧竖向 A-Z 索引条 */}
              <div className="flex min-w-0 border-r border-[var(--line-soft)] pr-1">
                <div
                  ref={provinceListRef}
                  className="max-h-[220px] min-w-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {CHINA_REGIONS.map((reg, idx) => {
                    const active = reg.province === activeProvince
                    const initial = pinyinInitialOf(reg.province)
                    const prevInitial = idx > 0 ? pinyinInitialOf(CHINA_REGIONS[idx - 1].province) : ''
                    const showHeader = initial !== prevInitial
                    return (
                      <div key={reg.province}>
                        {showHeader ? (
                          <div
                            data-letter={initial}
                            className="px-2 pt-1.5 pb-0.5 text-[10px] font-bold tracking-wider text-[var(--min-ink-3)]"
                          >
                            {initial}
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setActiveProvince(reg.province)}
                          className={`w-full truncate rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                            active
                              ? 'bg-[var(--min-blue-soft)] font-semibold text-[var(--min-blue-ink)]'
                              : 'text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]'
                          }`}
                        >
                          {reg.province}
                        </button>
                      </div>
                    )
                  })}
                </div>
                <div
                  className="flex max-h-[220px] w-4 shrink-0 flex-col items-center justify-center gap-px overflow-y-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label="省份拼音索引"
                >
                  {provinceLetters.map((letter) => (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => scrollToLetter(provinceListRef.current, letter, setActiveProvLetter)}
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-[9.5px] font-semibold leading-none transition ${
                        activeProvLetter === letter
                          ? 'bg-[var(--min-blue)] text-white'
                          : 'text-[var(--min-ink-3)] hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {letter}
                    </button>
                  ))}
                </div>
              </div>

              {/* 右侧：城市列表 + 右侧竖向 A-Z 索引条 */}
              <div className="flex min-w-0 pl-0.5">
                <div
                  ref={cityListRef}
                  className="max-h-[220px] min-w-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {cities.map((city, idx) => {
                    const full = `${activeProvince} · ${city}`
                    const selected = value === full
                    const initial = pinyinInitialOf(city)
                    const prevInitial = idx > 0 ? pinyinInitialOf(cities[idx - 1]) : ''
                    const showHeader = initial !== prevInitial
                    return (
                      <div key={city}>
                        {showHeader ? (
                          <div
                            data-letter={initial}
                            className="px-2 pt-1.5 pb-0.5 text-[10px] font-bold tracking-wider text-[var(--min-ink-3)]"
                          >
                            {initial}
                          </div>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            onChange(full)
                            setOpen(false)
                          }}
                          className={`flex w-full items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-left text-[12px] transition ${
                            selected
                              ? 'bg-[var(--min-blue)] font-semibold text-white'
                              : 'text-[var(--min-ink)] hover:bg-[var(--min-pod-soft)]'
                          }`}
                        >
                          <span className="truncate">{city}</span>
                          {selected ? <Ico name="check" size={11} /> : null}
                        </button>
                      </div>
                    )
                  })}
                </div>
                <div
                  className="flex max-h-[220px] w-4 shrink-0 flex-col items-center justify-center gap-px overflow-y-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  aria-label="城市拼音索引"
                >
                  {cityLetters.map((letter) => (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => scrollToLetter(cityListRef.current, letter, setActiveCityLetter)}
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded text-[9.5px] font-semibold leading-none transition ${
                        activeCityLetter === letter
                          ? 'bg-[var(--min-blue)] text-white'
                          : 'text-[var(--min-ink-3)] hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {letter}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

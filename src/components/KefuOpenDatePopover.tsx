import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'

function formatIso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseIso(val: string): Date | null {
  const m = val.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

export interface KefuOpenDatePopoverProps {
  value: string // YYYY-MM-DD
  label: string // e.g. 1月31日
  subLabel: string // e.g. 50 天后
  onChange: (nextIso: string) => void
}

export function KefuOpenDatePopover({
  value,
  label,
  subLabel,
  onChange
}: KefuOpenDatePopoverProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{
    top?: number
    bottom?: number
    left: number
    flipUp: boolean
  } | null>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)

  const parsed = useMemo(() => parseIso(value), [value])
  const [cursor, setCursor] = useState<Date>(() => parsed ?? new Date())

  const syncPosition = useCallback(() => {
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const popWidth = 256
    const spaceBelow = window.innerHeight - rect.bottom
    const flipUp = spaceBelow < 290 && rect.top > 290
    const left = Math.max(12, Math.min(rect.right - popWidth, window.innerWidth - popWidth - 12))
    setPos(
      flipUp
        ? { bottom: window.innerHeight - rect.top + 6, left, flipUp: true }
        : { top: rect.bottom + 6, left, flipUp: false }
    )
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    syncPosition()
  }, [open, syncPosition])

  useEffect(() => {
    if (!open) return
    if (parsed) setCursor(parsed)
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    const onRelayout = () => syncPosition()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onRelayout)
    window.addEventListener('scroll', onRelayout, true)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onRelayout)
      window.removeEventListener('scroll', onRelayout, true)
    }
  }, [open, parsed, syncPosition])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        title="点击修改计划开业时间（同步更新全门店管理与日历）"
        onClick={(e) => {
          e.stopPropagation()
          if (!open) syncPosition()
          setOpen((v) => !v)
        }}
        className={`group/date rounded-lg px-2 py-1 text-right transition-colors ${
          open
            ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
            : 'hover:bg-[var(--min-blue-soft)]'
        }`}
      >
        <div className="inline-flex items-center justify-end gap-1 text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)] group-hover/date:text-[var(--min-blue-ink)]">
          <Ico
            name="calendar"
            size={11}
            className="text-[var(--min-ink-3)] opacity-65 transition-opacity group-hover/date:text-[var(--min-blue-ink)] group-hover/date:opacity-100"
          />
          <span>{label}</span>
        </div>
        <div className="text-[10px] text-[var(--min-ink-3)] group-hover/date:text-[var(--min-blue-ink)]/80">
          {subLabel}
        </div>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos ? (
            <motion.div
              ref={popRef}
              key="kefu-open-date-pop"
              initial={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: pos.top,
                bottom: pos.bottom,
                left: pos.left,
                width: 256
              }}
              className="z-[165] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.72)]"
            >
              <div className="mb-1.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-[var(--ink-3)]">修改计划开业时间</span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--ink-2)]">{value}</span>
              </div>

              <div className="mb-2 flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setCursor(new Date(year, month - 1, 1))}
                  className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                >
                  <Ico name="chevron-left" size={13} />
                </button>
                <span className="text-[12.5px] font-bold text-[var(--ink)]">
                  {year}年{month + 1}月
                </span>
                <button
                  type="button"
                  onClick={() => setCursor(new Date(year, month + 1, 1))}
                  className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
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
                  <span key={`empty-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const d = new Date(year, month, idx + 1)
                  const iso = formatIso(d)
                  const selected = iso === value
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        onChange(iso)
                        setOpen(false)
                      }}
                      className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium tabular-nums transition ${
                        selected
                          ? 'bg-[var(--primary)] font-bold text-white'
                          : 'text-[var(--ink)] hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-[var(--line-soft)] pt-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onChange(formatIso(new Date()))
                    setOpen(false)
                  }}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  今天
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-[var(--ink-3)] hover:text-[var(--ink)]"
                >
                  关闭
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}

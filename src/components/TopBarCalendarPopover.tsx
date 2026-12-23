import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { SPRING_PANEL } from '@/lib/motion'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

interface DayCell {
  date: Date
  inMonth: boolean
}

function buildMonthGrid(year: number, month: number): DayCell[] {
  const firstDay = new Date(year, month, 1)
  /* 周一为一周第一天（0=周一 .. 6=周日） */
  const startOffset = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: DayCell[] = []

  for (let i = startOffset - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month, -i), inMonth: false })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true })
  }
  const trailing = (7 - (cells.length % 7)) % 7
  for (let d = 1; d <= trailing; d++) {
    cells.push({ date: new Date(year, month + 1, d), inMonth: false })
  }
  return cells
}

export default function TopBarCalendarPopover() {
  const today = useMemo(() => new Date(), [])
  const [open, setOpen] = useState(false)
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedDate, setSelectedDate] = useState<Date>(today)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  const labelText = useMemo(() => {
    const m = today.getMonth() + 1
    const d = today.getDate()
    const w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][today.getDay()]
    return `${m}/${d} ${w}`
  }, [today])

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  useLayoutEffect(() => {
    if (!open) return
    const updatePos = () => {
      const el = triggerRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const panelW = 280
      const left = Math.max(12, Math.min(r.left, window.innerWidth - panelW - 12))
      setPos({ top: r.bottom + 8, left })
    }
    updatePos()
    window.addEventListener('resize', updatePos)
    window.addEventListener('scroll', updatePos, true)
    return () => {
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', updatePos, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  function jumpToday() {
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    setSelectedDate(today)
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`top-date-chip${open ? ' is-open' : ''}`}
        aria-label="打开日历"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Ico name="calendar" size={14} />
        <span className="top-date-text">{labelText}</span>
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {open && pos ? (
                <motion.div
                  ref={panelRef}
                  className="top-cal-popover"
                  role="dialog"
                  aria-label="日历"
                  style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={SPRING_PANEL}
                >
                  <div className="top-cal-head">
                    <span className="top-cal-title">
                      {viewYear}年{viewMonth + 1}月
                    </span>
                    <div className="top-cal-nav">
                      <button
                        type="button"
                        className="top-cal-today-btn"
                        onClick={jumpToday}
                      >
                        今天
                      </button>
                      <button
                        type="button"
                        className="top-cal-arrow"
                        aria-label="上个月"
                        onClick={() => shiftMonth(-1)}
                      >
                        <Ico name="chevron-left" size={14} />
                      </button>
                      <button
                        type="button"
                        className="top-cal-arrow"
                        aria-label="下个月"
                        onClick={() => shiftMonth(1)}
                      >
                        <Ico name="chevron-right" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="top-cal-weekdays">
                    {WEEKDAYS.map((w) => (
                      <span key={w}>{w}</span>
                    ))}
                  </div>

                  <div className="top-cal-grid">
                    {cells.map((cell) => {
                      const isToday = isSameDay(cell.date, today)
                      const isSelected = isSameDay(cell.date, selectedDate)
                      return (
                        <button
                          key={cell.date.toISOString()}
                          type="button"
                          className={`top-cal-day${cell.inMonth ? '' : ' is-out'}${isToday ? ' is-today' : ''}${isSelected && !isToday ? ' is-selected' : ''}`}
                          onClick={() => {
                            setSelectedDate(cell.date)
                            if (!cell.inMonth) {
                              setViewYear(cell.date.getFullYear())
                              setViewMonth(cell.date.getMonth())
                            }
                          }}
                        >
                          {cell.date.getDate()}
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  )
}

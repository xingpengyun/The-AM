import { useMemo, useState } from 'react'

export interface MobileGlassDateTimePickerProps {
  date: string // YYYY-MM-DD
  onChangeDate: (nextDate: string) => void
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`
}

function parseIsoDate(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (m) {
    return {
      year: Number(m[1]),
      month: Number(m[2]) - 1,
      day: Number(m[3])
    }
  }
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() }
}

export default function MobileGlassDateTimePicker({
  date,
  onChangeDate
}: MobileGlassDateTimePickerProps) {
  const initial = parseIsoDate(date)
  const [viewYear, setViewYear] = useState(initial.year)
  const [viewMonth, setViewMonth] = useState(initial.month)

  const todayIso = useMemo(() => {
    const now = new Date()
    return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate())
  }, [])

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1)
    const startOffset = (firstDay.getDay() + 6) % 7
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

    const cells: Array<{ iso: string; day: number; inMonth: boolean }> = []
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i
      const dt = new Date(viewYear, viewMonth - 1, d)
      cells.push({
        iso: toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: d,
        inMonth: false
      })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoDate(viewYear, viewMonth, d),
        day: d,
        inMonth: true
      })
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - startOffset - daysInMonth + 1
      const dt = new Date(viewYear, viewMonth + 1, nextIdx)
      cells.push({
        iso: toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        day: dt.getDate(),
        inMonth: false
      })
    }
    return cells
  }, [viewYear, viewMonth])

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(dt.getFullYear())
    setViewMonth(dt.getMonth())
  }

  const jumpToday = () => {
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth())
    onChangeDate(todayIso)
  }

  return (
    <div className="rounded-[18px] border border-[var(--ios-border)] bg-[var(--ios-surface-2)]/70 p-3 backdrop-blur-md">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="上个月"
            onClick={() => shiftMonth(-1)}
            className="grid h-7 w-7 place-items-center rounded-full bg-[var(--ios-surface)] text-[13px] font-bold text-[var(--ios-ink)] transition active:scale-90"
          >
            ‹
          </button>
          <span className="min-w-[84px] text-center text-[13px] font-bold tabular-nums text-[var(--ios-ink)]">
            {viewYear}年{viewMonth + 1}月
          </span>
          <button
            type="button"
            aria-label="下个月"
            onClick={() => shiftMonth(1)}
            className="grid h-7 w-7 place-items-center rounded-full bg-[var(--ios-surface)] text-[13px] font-bold text-[var(--ios-ink)] transition active:scale-90"
          >
            ›
          </button>
        </div>

        <button
          type="button"
          onClick={jumpToday}
          className="rounded-full bg-[var(--ios-surface)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--ios-orange)] transition active:scale-95"
        >
          今天
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--ios-ink-3)]">
        {WEEK_LABELS.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center">
        {calendarCells.map((cell) => {
          const selected = cell.iso === date
          const isToday = cell.iso === todayIso
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => {
                onChangeDate(cell.iso)
                if (!cell.inMonth) {
                  const p = parseIsoDate(cell.iso)
                  setViewYear(p.year)
                  setViewMonth(p.month)
                }
              }}
              className={`relative mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[12px] tabular-nums transition active:scale-90 ${
                selected
                  ? 'bg-[var(--ios-lime)] font-bold text-[var(--ios-lime-ink,#090b14)] shadow-sm'
                  : cell.inMonth
                    ? 'font-medium text-[var(--ios-ink)] hover:bg-[var(--ios-surface)]'
                    : 'text-[var(--ios-ink-3)]/45'
              }`}
            >
              {cell.day}
              {isToday && !selected ? (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[var(--ios-orange)]" />
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

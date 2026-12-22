import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { MOTION_EASE } from '@/lib/motion'

export interface MatrixDateSpan {
  start: string
  end: string
}

export interface MatrixIdlePerson {
  key: string
  name: string
  dept: 'quyu' | 'peixun'
  deptLabel: string
  groupLabel?: string
  laneId?: string
  freeDates: string[]
  freeDateSet: Set<string>
  freeRanges: MatrixDateSpan[]
  freeDateFullLabel: string
  firstFreeDate: string
}

export interface QuyuIdleCalendarMatrixProps<
  T extends MatrixIdlePerson = MatrixIdlePerson
> {
  persons: T[]
  periodDates: string[]
  rangeMode: 'month' | 'week' | 'day'
  todayIso: string
  selectedDate: string
  canDragToTimeline: boolean
  showTeachAction: boolean
  onFocusDate?: (iso: string) => void
  onAssignTeach: (person: T, preferredDate?: string) => void
}

const WEEKDAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'] as const

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(y, (m || 1) - 1, d || 1)
}

function getWeekdayIdx(iso: string): number {
  return (parseIsoLocal(iso).getDay() + 6) % 7
}

function getDayNumber(iso: string): number {
  return Number.parseInt(iso.slice(8, 10), 10)
}

function getMonthNumber(iso: string): number {
  return Number.parseInt(iso.slice(5, 7), 10)
}

interface CalendarCell {
  iso: string | null
  colIdx: number
}

function buildCalendarGrid(
  periodDates: string[],
  rangeMode: 'month' | 'week' | 'day'
): CalendarCell[] {
  if (periodDates.length === 0) return []
  if (rangeMode === 'day') {
    return [{ iso: periodDates[0], colIdx: getWeekdayIdx(periodDates[0]) }]
  }
  const firstOffset = rangeMode === 'month' ? getWeekdayIdx(periodDates[0]) : 0
  const cells: CalendarCell[] = []
  for (let i = 0; i < firstOffset; i += 1) {
    cells.push({ iso: null, colIdx: i })
  }
  for (const iso of periodDates) {
    cells.push({ iso, colIdx: getWeekdayIdx(iso) })
  }
  const rem = cells.length % 7
  if (rem !== 0) {
    for (let i = rem; i < 7; i += 1) {
      cells.push({ iso: null, colIdx: i })
    }
  }
  return cells
}

export default function QuyuIdleCalendarMatrix<T extends MatrixIdlePerson>({
  persons,
  periodDates,
  rangeMode,
  todayIso,
  selectedDate,
  canDragToTimeline,
  showTeachAction,
  onFocusDate,
  onAssignTeach
}: QuyuIdleCalendarMatrixProps<T>) {
  const [activeIso, setActiveIso] = useState<string>(() => {
    if (periodDates.includes(selectedDate)) return selectedDate
    if (periodDates.includes(todayIso)) return todayIso
    return periodDates[0] ?? todayIso
  })
  const [deptFilter, setDeptFilter] = useState<string>('all')

  const safeActiveIso = periodDates.includes(activeIso)
    ? activeIso
    : periodDates.includes(selectedDate)
      ? selectedDate
      : periodDates.includes(todayIso)
        ? todayIso
        : (periodDates[0] ?? todayIso)

  const cells = useMemo(
    () => buildCalendarGrid(periodDates, rangeMode),
    [periodDates, rangeMode]
  )

  const freeCountByDate = useMemo(() => {
    const map = new Map<string, number>()
    for (const iso of periodDates) {
      let count = 0
      for (const p of persons) {
        if (p.freeDateSet.has(iso)) count += 1
      }
      map.set(iso, count)
    }
    return map
  }, [periodDates, persons])

  const freeOnSelectedAll = useMemo(
    () => persons.filter((p) => p.freeDateSet.has(safeActiveIso)),
    [persons, safeActiveIso]
  )

  const groupFilters = useMemo(() => {
    const counts = new Map<string, number>()
    let peixunCount = 0
    for (const p of freeOnSelectedAll) {
      if (p.dept === 'peixun') {
        peixunCount += 1
      } else {
        const g = p.groupLabel || '其他区域'
        counts.set(g, (counts.get(g) ?? 0) + 1)
      }
    }
    const items: Array<{ key: string; label: string; count: number }> = [
      { key: 'all', label: '全部', count: freeOnSelectedAll.length }
    ]
    for (const [label, count] of counts.entries()) {
      items.push({ key: `group:${label}`, label: label.replace(/组$/, ''), count })
    }
    if (peixunCount > 0) {
      items.push({ key: 'dept:peixun', label: '培训部', count: peixunCount })
    }
    return items
  }, [freeOnSelectedAll])

  const visiblePersons = useMemo(() => {
    if (deptFilter === 'all') return freeOnSelectedAll
    if (deptFilter === 'dept:peixun') return freeOnSelectedAll.filter((p) => p.dept === 'peixun')
    if (deptFilter.startsWith('group:')) {
      const target = deptFilter.slice(6)
      return freeOnSelectedAll.filter(
        (p) => p.dept === 'quyu' && (p.groupLabel || '其他区域') === target
      )
    }
    return freeOnSelectedAll
  }, [freeOnSelectedAll, deptFilter])

  const activeMonth = getMonthNumber(safeActiveIso)
  const activeDay = getDayNumber(safeActiveIso)
  const activeWeekday = WEEKDAY_SHORT[getWeekdayIdx(safeActiveIso)]

  return (
    <div className="mt-3 rounded-2xl border border-[var(--border-default)] bg-[var(--surface)] p-4 dark:bg-[var(--neutral-2)]">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* 左列：单一共享日历 + 部门筛选 */}
        <div className="flex flex-col gap-4 lg:border-r lg:border-[var(--border-default)] lg:pr-5">
          {rangeMode === 'day' ? (
            <button
              type="button"
              onClick={() => onFocusDate?.(safeActiveIso)}
              className="flex h-12 items-center justify-between rounded-xl bg-[var(--primary)] px-4 font-mono text-[13px] font-semibold tabular-nums text-[var(--primary-foreground)] transition active:scale-[0.985]"
            >
              <span>
                {activeMonth}月{activeDay}日 · 周{activeWeekday}
              </span>
              <span>{freeOnSelectedAll.length} 人空闲</span>
            </button>
          ) : (
            <div>
              <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-medium text-[var(--text-muted)]">
                {WEEKDAY_SHORT.map((wd) => (
                  <span key={wd} className="py-1">
                    {wd}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((cell, idx) => {
                  if (!cell.iso) {
                    return <span key={`empty-${idx}`} className="h-10" aria-hidden="true" />
                  }
                  const iso = cell.iso
                  const isActive = iso === safeActiveIso
                  const isToday = iso === todayIso
                  const freeCount = freeCountByDate.get(iso) ?? 0
                  const dayNum = getDayNumber(iso)
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        setActiveIso(iso)
                        onFocusDate?.(iso)
                      }}
                      title={`${getMonthNumber(iso)}月${dayNum}日 · ${freeCount} 人空闲`}
                      className={`group flex h-10 cursor-pointer flex-col items-center justify-center rounded-xl transition-all active:scale-95 ${
                        isActive
                          ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                          : isToday
                            ? 'border border-[var(--primary)]/40 bg-[var(--primary)]/10 font-semibold text-[var(--primary)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--neutral-3)] dark:hover:bg-[var(--neutral-4)]'
                      }`}
                    >
                      <span className="font-mono text-[12.5px] leading-none tabular-nums">
                        {dayNum}
                      </span>
                      <span
                        className={`mt-1 font-mono text-[9.5px] leading-none tabular-nums ${
                          isActive
                            ? 'text-[var(--primary-foreground)]/90'
                            : isToday
                              ? 'text-[var(--primary)]/85'
                              : freeCount > 0
                                ? 'text-[var(--text-muted)]'
                                : 'text-[var(--text-muted)]/40'
                        }`}
                      >
                        {freeCount > 0 ? `${freeCount}人` : '—'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* 区域 / 部门筛选（无装饰圆点） */}
          <div className="border-t border-[var(--border-default)] pt-3">
            <div className="mb-2 text-[11px] font-medium text-[var(--text-muted)]">
              按区域 / 部门筛选
            </div>
            <div className="flex flex-wrap gap-1.5">
              {groupFilters.map((item) => {
                const active = deptFilter === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDeptFilter(item.key)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium transition-colors active:scale-[0.98] ${
                      active
                        ? 'bg-[var(--primary)]/12 font-semibold text-[var(--primary)]'
                        : 'bg-[var(--neutral-3)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] dark:bg-[var(--neutral-4)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                      {item.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* 右列：选中日期有空的督导清单（适配三四十人滚动浏览） */}
        <div className="flex min-w-0 flex-col">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h4 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                {activeMonth}月{activeDay}日 · 周{activeWeekday}
              </h4>
              <span className="text-[12px] text-[var(--text-secondary)]">空闲督导</span>
            </div>
            <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--text-muted)]">
              共 {visiblePersons.length} 人空闲
            </span>
          </div>

          {visiblePersons.length === 0 ? (
            <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-[var(--border-default)] py-12 text-center text-[12.5px] text-[var(--text-muted)]">
              该日暂无空闲督导
            </div>
          ) : (
            <div className="grid max-h-[300px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 [scrollbar-width:thin]">
              {visiblePersons.map((person, index) => (
                <motion.div
                  key={person.key}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.14,
                    delay: Math.min(index, 12) * 0.01,
                    ease: MOTION_EASE
                  }}
                  draggable={canDragToTimeline}
                  onDragStart={(e) => {
                    if (!canDragToTimeline) return
                    const ev = e as unknown as React.DragEvent<HTMLDivElement>
                    ev.dataTransfer.effectAllowed = 'move'
                    ev.dataTransfer.setData(
                      'application/x-quyu-idle-staff',
                      JSON.stringify({
                        name: person.name,
                        dept: person.dept,
                        deptLabel: person.deptLabel,
                        laneId: person.laneId,
                        selectedDate: safeActiveIso
                      })
                    )
                  }}
                  className={`flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 px-2.5 py-2 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--neutral-3)]/70 dark:bg-[var(--neutral-3)]/60 dark:hover:bg-[var(--neutral-4)]${
                    canDragToTimeline ? ' cursor-grab select-none active:cursor-grabbing' : ''
                  }`}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--surface)] text-[11.5px] font-semibold text-[var(--text-secondary)] dark:bg-[var(--neutral-4)]">
                    {person.name.slice(0, 1)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
                      {person.name}
                    </div>
                    <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                      {person.groupLabel ? person.groupLabel.replace(/组$/, '') : person.deptLabel}
                    </div>
                  </div>

                  {showTeachAction ? (
                    <button
                      type="button"
                      title="安排去教学"
                      aria-label={`安排 ${person.name} 去教学`}
                      onClick={(e) => {
                        e.stopPropagation()
                        onAssignTeach(person, safeActiveIso)
                      }}
                      className="grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--primary)]/10 text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-95"
                    >
                      <Ico name="send" size={11} />
                    </button>
                  ) : null}
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

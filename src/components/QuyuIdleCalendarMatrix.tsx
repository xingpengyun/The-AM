import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { CARD_ITEM_VARIANTS, MOTION_EASE, SPRING_TACTILE } from '@/lib/motion'
import { useTheme } from '@/lib/theme'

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

/** 图一单色蓝渐变阶（从左列深钴蓝渐变到右列柔冰蓝） */
const SCHEDULED_BLUE_RAMP_LIGHT = [
  { bg: '#2F5EF7', text: '#FFFFFF', hover: '#1D4ED8' },
  { bg: '#4873F7', text: '#FFFFFF', hover: '#2F5EF7' },
  { bg: '#698EF8', text: '#FFFFFF', hover: '#4873F7' },
  { bg: '#8AA8FA', text: '#1E3A8A', hover: '#698EF8' },
  { bg: '#A5BEFC', text: '#1E3A8A', hover: '#8AA8FA' },
  { bg: '#BED1FD', text: '#1E3A8A', hover: '#A5BEFC' },
  { bg: '#D4E1FE', text: '#1E3A8A', hover: '#BED1FD' }
] as const

const SCHEDULED_BLUE_RAMP_DARK = [
  { bg: '#3B6FF5', text: '#FFFFFF', hover: '#5080F7' },
  { bg: '#3761D1', text: '#FFFFFF', hover: '#4772E0' },
  { bg: '#3154AF', text: '#EFF6FF', hover: '#3F65C4' },
  { bg: '#2B4891', text: '#DBEAFE', hover: '#3758A8' },
  { bg: '#253D78', text: '#DBEAFE', hover: '#304C8E' },
  { bg: '#203363', text: '#BFDBFE', hover: '#2A4179' },
  { bg: '#1B2B52', text: '#BFDBFE', hover: '#243766' }
] as const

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

function formatShortMMDD(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`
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
  const cells = buildCalendarGrid(periodDates, rangeMode)
  const isDay = rangeMode === 'day'
  const theme = useTheme()
  const ramp = theme === 'dark' ? SCHEDULED_BLUE_RAMP_DARK : SCHEDULED_BLUE_RAMP_LIGHT

  return (
    <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(268px,1fr))] gap-3">
      {persons.map((person, index) => {
        return (
          <motion.div
            key={person.key}
            layout="position"
            initial={CARD_ITEM_VARIANTS.initial}
            animate={CARD_ITEM_VARIANTS.animate}
            transition={{
              default: {
                ...SPRING_TACTILE,
                delay: Math.min(index, 8) * 0.02
              },
              layout: {
                duration: 0.24,
                ease: MOTION_EASE
              }
            }}
            className="min-w-0"
          >
            <div
              draggable={canDragToTimeline}
              onDragStart={(e) => {
                if (!canDragToTimeline) return
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData(
                  'application/x-quyu-idle-staff',
                  JSON.stringify({
                    name: person.name,
                    dept: person.dept,
                    deptLabel: person.deptLabel,
                    laneId: person.laneId,
                    selectedDate: person.firstFreeDate
                  })
                )
              }}
              className={`flex flex-col gap-2.5 rounded-[14px] bg-[var(--surface)] p-3 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] transition-shadow duration-150 hover:shadow-[0_8px_22px_-6px_rgba(15,23,42,0.13)] dark:bg-[var(--neutral-3)] dark:shadow-[0_4px_16px_-6px_rgba(0,0,0,0.45)]${
                canDragToTimeline
                  ? ' cursor-grab select-none active:cursor-grabbing active:scale-[0.99]'
                  : ''
              }`}
            >
              {/* 卡片头部：督导信息 + 去教学 */}
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--neutral-3)] text-[12.5px] font-semibold text-[var(--ink-2)] dark:bg-[var(--neutral-5)]">
                  {person.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
                      {person.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] font-medium tabular-nums text-[var(--ink-3)]">
                      空闲 {person.freeDates.length}/{periodDates.length}天
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-[var(--neutral-3)] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[var(--ink-2)] dark:bg-[var(--neutral-5)]">
                      {person.deptLabel}
                    </span>
                    {person.groupLabel ? (
                      <span className="truncate text-[10.5px] text-[var(--ink-3)]">
                        {person.groupLabel}
                      </span>
                    ) : null}
                  </div>
                </div>

                {showTeachAction ? (
                  <button
                    type="button"
                    title="安排去教学"
                    aria-label={`安排 ${person.name} 去教学`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onAssignTeach(person)
                    }}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-95"
                  >
                    <Ico name="send" size={13} />
                  </button>
                ) : null}
              </div>

              {/* 个人小日历矩阵（有空=单色蓝渐变，已安排=白色） */}
              <motion.div
                layout="size"
                transition={{ duration: 0.22, ease: MOTION_EASE }}
                className="overflow-hidden"
              >
                {isDay ? (
                  <motion.div
                    key="day"
                    initial={{ opacity: 0.35, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: MOTION_EASE }}
                  >
                    {(() => {
                      const iso = periodDates[0]
                      const isFree = person.freeDateSet.has(iso)
                      const wd = WEEKDAY_SHORT[getWeekdayIdx(iso)]
                      const tone = ramp[0]
                      return (
                        <button
                          type="button"
                          onClick={() => onFocusDate?.(iso)}
                          title={`${person.name} · ${formatShortMMDD(iso)} 周${wd} · ${
                            isFree ? '空闲' : '已安排'
                          }`}
                          style={
                            isFree
                              ? { backgroundColor: tone.bg, color: tone.text }
                              : undefined
                          }
                          className={`flex h-9 w-full items-center justify-between rounded-[4px] px-3 font-mono text-[11.5px] font-semibold tabular-nums transition-transform duration-100 active:scale-[0.98] ${
                            !isFree
                              ? 'bg-white text-[var(--ink-3)] shadow-[inset_0_0_0_1px_rgba(148,163,184,0.28)] dark:bg-[var(--neutral-2)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]'
                              : ''
                          }`}
                        >
                          <span>
                            {formatShortMMDD(iso)} 周{wd}
                          </span>
                          <span>{isFree ? '空闲' : '已安排'}</span>
                        </button>
                      )
                    })()}
                  </motion.div>
                ) : (
                  <motion.div
                    key={rangeMode}
                    initial={{ opacity: 0.35, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: MOTION_EASE }}
                    className="flex flex-col gap-[3px] rounded-[8px] bg-[var(--neutral-2)] p-1.5 dark:bg-[var(--neutral-2)]/70"
                  >
                    {/* 星期表头 */}
                    <div className="grid grid-cols-7 gap-[2px]">
                      {WEEKDAY_SHORT.map((wd) => (
                        <div
                          key={wd}
                          className="py-0.5 text-center font-mono text-[10px] font-medium text-[var(--ink-3)]"
                        >
                          {wd}
                        </div>
                      ))}
                    </div>

                    {/* 日期热力矩阵 */}
                    <div className="grid grid-cols-7 gap-[2px]">
                      {cells.map((cell, cellIdx) => {
                        if (!cell.iso) {
                          return (
                            <div
                              key={`empty-${person.key}-${cellIdx}`}
                              className="h-[26px]"
                              aria-hidden="true"
                            />
                          )
                        }
                        const iso = cell.iso
                        const isFree = person.freeDateSet.has(iso)
                        const isToday = iso === todayIso
                        const isSelected = iso === selectedDate
                        const wd = WEEKDAY_SHORT[cell.colIdx]
                        const tone = ramp[cell.colIdx] ?? ramp[0]
                        return (
                          <button
                            key={`${person.key}-${iso}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onFocusDate?.(iso)
                            }}
                            title={`${person.name} · ${formatShortMMDD(iso)} 周${wd} · ${
                              isFree ? '空闲（无安排）' : '已安排'
                            }`}
                            style={
                              isFree
                                ? { backgroundColor: tone.bg, color: tone.text }
                                : undefined
                            }
                            className={`flex h-[26px] items-center justify-center rounded-[2px] font-mono text-[10.5px] font-semibold tabular-nums leading-none transition-transform duration-100 hover:scale-[1.06] active:scale-[0.94] ${
                              !isFree
                                ? 'bg-white text-[var(--ink-3)] shadow-[inset_0_0_0_1px_rgba(148,163,184,0.22)] hover:bg-slate-50 dark:bg-[var(--neutral-4)]/45 dark:text-[var(--ink-3)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                                : 'hover:brightness-95'
                            }${
                              isToday || (rangeMode === 'week' && isSelected)
                                ? ' ring-1.5 ring-inset ring-[var(--ink)]/55'
                                : ''
                            }`}
                          >
                            {getDayNumber(iso)}
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </motion.div>
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

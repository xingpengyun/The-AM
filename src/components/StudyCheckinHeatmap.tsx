import { useMemo, useState } from 'react'

export interface StudyCheckinHeatmapProps {
  /** 累计学习秒数 */
  totalStudySeconds: number
  /** 今日是否已打卡 */
  checkedToday: boolean
  /** 切换今日打卡状态 */
  onToggleToday: () => void
  /** 课程/考试通过率（0–100） */
  passRate: number
  /** 仅超级管理员预览模式展示 12 周演示热力图；其他账号展示真实学习打卡数据 */
  demoPreview?: boolean
}

interface DayCell {
  dateKey: string
  label: string
  /** 0 = 未学习, 1 = 轻度(15-25m), 2 = 中度(30-50m), 3 = 深度(60m+) */
  level: 0 | 1 | 2 | 3
  minutes: number
  isToday: boolean
}

const WEEKS = 12
const TOTAL_DAYS = WEEKS * 7

/** 生成确定性的 12 周（84 天）学习热力图数据，最后一天与真实「今日打卡」状态联动 */
function buildHeatmapCells(checkedToday: boolean, demoPreview: boolean): DayCell[] {
  const now = new Date()
  const cells: DayCell[] = []

  // 仅超管预览模式使用演示节奏；普通与外部账号完全按真实打卡状态展示
  const pattern = [
    0, 1, 0, 2, 1, 0, 0,
    1, 0, 2, 1, 0, 1, 0,
    0, 1, 1, 3, 2, 0, 1,
    1, 2, 0, 1, 0, 2, 0,
    0, 1, 2, 0, 1, 1, 0,
    1, 0, 1, 2, 3, 0, 1,
    0, 2, 1, 0, 2, 1, 0,
    1, 1, 0, 3, 1, 2, 0,
    0, 2, 1, 2, 0, 1, 1,
    1, 0, 2, 1, 2, 0, 1,
    2, 1, 3, 2, 1, 2, 1,
    2, 3, 1, 2, 2, 3, 0
  ]

  for (let i = 0; i < TOTAL_DAYS; i++) {
    const offset = TOTAL_DAYS - 1 - i
    const d = new Date(now)
    d.setDate(now.getDate() - offset)
    const month = d.getMonth() + 1
    const day = d.getDate()
    const isToday = offset === 0

    let level = (demoPreview ? (pattern[i] ?? 0) : 0) as 0 | 1 | 2 | 3
    if (isToday) {
      level = checkedToday ? 3 : 0
    }

    const minutesMap: Record<0 | 1 | 2 | 3, number> = {
      0: 0,
      1: 20 + ((i * 7) % 10),
      2: 35 + ((i * 11) % 20),
      3: 60 + ((i * 13) % 30)
    }

    cells.push({
      dateKey: `${d.getFullYear()}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      label: `${month}月${day}日`,
      level,
      minutes: demoPreview ? minutesMap[level] : 0,
      isToday
    })
  }

  return cells
}

const LEVEL_CLASS: Record<0 | 1 | 2 | 3, string> = {
  0: 'bg-black/[0.055] dark:bg-white/[0.06]',
  1: 'bg-emerald-500/25 dark:bg-[#4ade80]/[0.20]',
  2: 'bg-emerald-500/52 dark:bg-[#4ade80]/[0.44]',
  3: 'bg-emerald-600/82 dark:bg-[#6ee7a0]/[0.78]'
}

export default function StudyCheckinHeatmap({
  totalStudySeconds,
  checkedToday,
  onToggleToday,
  passRate,
  demoPreview = false
}: StudyCheckinHeatmapProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const cells = useMemo(
    () => buildHeatmapCells(checkedToday, demoPreview),
    [checkedToday, demoPreview]
  )

  // 计算连续学习天数（若今日未打卡，从昨日起算，打卡后自动 +1）
  const streakDays = useMemo(() => {
    let streak = 0
    let idx = cells.length - 1
    if (idx >= 0 && cells[idx].isToday && cells[idx].level === 0) {
      idx -= 1
    }
    while (idx >= 0 && cells[idx].level > 0) {
      streak += 1
      idx -= 1
    }
    return streak
  }, [cells])

  // 合并历史打卡累计学时与本次会话实时学习秒数
  const totalHoursText = useMemo(() => {
    const historyMinutes = cells.reduce((sum, c) => sum + c.minutes, 0)
    const hours = historyMinutes / 60 + totalStudySeconds / 3600
    return hours.toFixed(1)
  }, [cells, totalStudySeconds])

  const selectedCell = useMemo(
    () => (selectedKey ? cells.find((c) => c.dateKey === selectedKey) ?? null : null),
    [cells, selectedKey]
  )

  return (
    <div className="space-y-4">
      {/* 精简 3 列核心数据条（对标高端极简视觉） */}
      <div className="ios-card grid grid-cols-3 divide-x divide-[var(--ios-border)] rounded-[22px] py-4">
        <div className="px-2 text-center">
          <p className="text-[23px] font-semibold leading-none tracking-tight tabular-nums text-[var(--ios-ink)]">
            {totalHoursText}
            <span className="ml-0.5 text-[12.5px] font-normal text-[var(--ios-ink-3)]">h</span>
          </p>
          <p className="mt-2 text-[11px] font-normal text-[var(--ios-ink-3)]">累计学时</p>
        </div>

        <div className="px-2 text-center">
          <p className="text-[23px] font-semibold leading-none tracking-tight tabular-nums text-[var(--ios-ink)]">
            {streakDays}
            <span className="ml-0.5 text-[12.5px] font-normal text-[var(--ios-ink-3)]">d</span>
          </p>
          <p className="mt-2 text-[11px] font-normal text-[var(--ios-ink-3)]">连续学习</p>
        </div>

        <div className="px-2 text-center">
          <p className="text-[23px] font-semibold leading-none tracking-tight tabular-nums text-[var(--ios-ink)]">
            {passRate}
            <span className="ml-0.5 text-[12.5px] font-normal text-[var(--ios-ink-3)]">%</span>
          </p>
          <p className="mt-2 text-[11px] font-normal text-[var(--ios-ink-3)]">通过率</p>
        </div>
      </div>

      {/* 12 周学习打卡热力图 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ios-ink-3)] uppercase">
            02 / 12周学习打卡
          </span>
          <button
            type="button"
            onClick={onToggleToday}
            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition-all active:scale-[0.97] ${
              checkedToday
                ? 'bg-emerald-500/15 text-emerald-600 dark:bg-[#4ade80]/15 dark:text-[#6ee7a0]'
                : 'bg-[var(--primary,#4f46e5)] text-white'
            }`}
          >
            {checkedToday ? '今日已打卡' : '今日打卡'}
          </button>
        </div>

        <div className="ios-card rounded-[22px] p-4">
          <div
            role="grid"
            aria-label="12周学习打卡记录"
            className="grid grid-flow-col grid-rows-7 gap-[4.5px]"
          >
            {cells.map((cell) => {
              const isSelected = selectedKey === cell.dateKey
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedKey(isSelected ? null : cell.dateKey)}
                  title={`${cell.label} · ${cell.minutes > 0 ? `${cell.minutes} 分钟` : '未学习'}`}
                  aria-label={`${cell.label} ${cell.minutes > 0 ? `学习 ${cell.minutes} 分钟` : '未学习'}`}
                  className={`aspect-square w-full rounded-[4.5px] transition-transform duration-150 ${
                    LEVEL_CLASS[cell.level]
                  } ${
                    isSelected
                      ? 'scale-110 ring-[1.5px] ring-[var(--ios-ink)]/70'
                      : cell.isToday
                        ? 'ring-1 ring-emerald-500/55 dark:ring-[#6ee7a0]/60'
                        : 'hover:scale-105'
                  }`}
                />
              )
            })}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2 text-[11px] text-[var(--ios-ink-3)]">
            {selectedCell ? (
              <span className="tabular-nums text-[var(--ios-ink-2)]">
                {selectedCell.isToday ? '今天' : selectedCell.label} ·{' '}
                {selectedCell.minutes > 0 ? `学习 ${selectedCell.minutes} 分钟` : '休整日'}
              </span>
            ) : (
              <span className="tabular-nums">已连续学习 {streakDays} 天</span>
            )}

            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="mr-0.5 text-[10px]">少</span>
              {([0, 1, 2, 3] as const).map((lv) => (
                <span key={lv} className={`h-2.5 w-2.5 rounded-[2.5px] ${LEVEL_CLASS[lv]}`} />
              ))}
              <span className="ml-0.5 text-[10px]">多</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

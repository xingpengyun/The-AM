import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import type { CustomerCase } from '@/data/customer-pipeline'
import { echarts, type EChartsCoreOption } from '@/lib/echarts'
import { useWorkspaceTheme, type Theme } from '@/lib/theme'
import type { DepartmentKey, StandardTask } from '@/types/domain'

export interface DeptCustomerCalendarProps {
  deptKey?: DepartmentKey
  cases: CustomerCase[]
  allDeptTasks: StandardTask[]
  scopeLabel: string
}

type CalendarViewMode = 'calendar' | 'line'

const SIGNED_STAGES = new Set(['s4', 's5', 's6', 's7', 's8', 's9', 's10', 's11'])
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

function toDateKey(iso?: string): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function monthKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function buildLineOption(
  labels: string[],
  values: number[],
  theme: Theme
): EChartsCoreOption {
  const dark = theme === 'dark'
  const lineColor = dark ? '#A78BFA' : '#635BFF'
  const areaTop = dark ? 'rgba(167, 139, 250, 0.28)' : 'rgba(99, 91, 255, 0.20)'
  const areaEnd = dark ? 'rgba(167, 139, 250, 0)' : 'rgba(99, 91, 255, 0)'
  const gridColor = dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(23, 24, 28, 0.06)'
  const inkMuted = dark ? '#B7B3BE' : '#8A8E99'
  const tooltipBg = dark ? 'rgba(13, 14, 23, 0.96)' : 'rgba(255, 255, 255, 0.98)'
  const tooltipBorder = dark ? 'rgba(255, 255, 255, 0.12)' : '#E7E8EE'
  const tooltipInk = dark ? '#F2F0F5' : '#17181C'

  return {
    backgroundColor: 'transparent',
    animationDuration: 450,
    grid: { left: 26, right: 10, top: 14, bottom: 24 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      borderWidth: 1,
      padding: [6, 10],
      textStyle: { color: tooltipInk, fontSize: 11 },
      formatter: (params: unknown) => {
        const list = params as { axisValue: string; value: number }[]
        const first = list[0]
        if (!first) return ''
        return `${first.axisValue} · 签约 <b>${first.value}</b> 位客户`
      }
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: inkMuted, fontSize: 10, interval: 'auto' }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: inkMuted, fontSize: 10 },
      splitLine: { lineStyle: { color: gridColor, type: 'dashed' } }
    },
    series: [
      {
        name: '每日签约',
        type: 'line',
        smooth: 0.32,
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: false,
        data: values,
        itemStyle: { color: lineColor },
        lineStyle: { width: 2.2, color: lineColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: areaTop },
            { offset: 1, color: areaEnd }
          ])
        }
      }
    ]
  }
}

export default function DeptCustomerCalendar({
  deptKey,
  cases,
  allDeptTasks,
  scopeLabel
}: DeptCustomerCalendarProps) {
  const isYingjian = deptKey === 'yingjian'
  const theme = useWorkspaceTheme()
  const [viewMode, setViewMode] = useState<CalendarViewMode>('calendar')
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => {
    return toDateKey(new Date().toISOString()) ?? ''
  })

  const chartBoxRef = useRef<HTMLDivElement | null>(null)

  const taskStageMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of allDeptTasks) {
      map.set(t.id, t.stage)
    }
    return map
  }, [allDeptTasks])

  const stats = useMemo(() => {
    let signed = 0
    let pending = 0
    for (const item of cases) {
      const st = taskStageMap.get(item.currentTaskId)
      if (st && SIGNED_STAGES.has(st)) signed += 1
      else pending += 1
    }
    const total = cases.length
    const signedPct = total > 0 ? Math.round((signed / total) * 100) : 0
    const pendingPct = total > 0 ? 100 - signedPct : 0
    return { total, signed, pending, signedPct, pendingPct }
  }, [cases, taskStageMap])

  const dailyBuckets = useMemo(() => {
    const map = new Map<string, { total: number; signed: number; pending: number }>()
    for (const item of cases) {
      const key =
        toDateKey(item.steps['zhaoshang:s1:L1']?.updatedAt) ??
        toDateKey(item.createdAt)
      if (!key) continue
      const bucket = map.get(key) ?? { total: 0, signed: 0, pending: 0 }
      bucket.total += 1
      const st = taskStageMap.get(item.currentTaskId)
      if (st && SIGNED_STAGES.has(st)) bucket.signed += 1
      else bucket.pending += 1
      map.set(key, bucket)
    }
    return map
  }, [cases, taskStageMap])

  const year = cursorMonth.getFullYear()
  const month = cursorMonth.getMonth()
  const currentMonthKey = monthKeyOf(cursorMonth)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  /* 周一为每周第一天（0=周一 ... 6=周日） */
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7

  const monthDays = useMemo(() => {
    const list: Array<{ day: number; key: string; total: number; signed: number; pending: number }> = []
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = `${currentMonthKey}-${String(d).padStart(2, '0')}`
      const bucket = dailyBuckets.get(key) ?? { total: 0, signed: 0, pending: 0 }
      list.push({ day: d, key, ...bucket })
    }
    return list
  }, [currentMonthKey, dailyBuckets, daysInMonth])

  const monthTotalCount = useMemo(
    () => monthDays.reduce((sum, item) => sum + item.total, 0),
    [monthDays]
  )

  const prevMonthDate = new Date(year, month - 1, 1)
  const prevMonthKey = monthKeyOf(prevMonthDate)
  const prevMonthTotalCount = useMemo(() => {
    let sum = 0
    for (const [key, bucket] of dailyBuckets.entries()) {
      if (key.startsWith(prevMonthKey)) sum += bucket.total
    }
    return sum
  }, [dailyBuckets, prevMonthKey])

  const currentMonthPct = stats.total > 0 ? Math.round((monthTotalCount / stats.total) * 100) : 0
  const prevMonthPct = stats.total > 0 ? Math.round((prevMonthTotalCount / stats.total) * 100) : 0

  const selectedDayInfo = useMemo(() => {
    if (!selectedDayKey.startsWith(currentMonthKey)) {
      const todayKey = toDateKey(new Date().toISOString())
      if (todayKey && todayKey.startsWith(currentMonthKey)) {
        return monthDays.find((d) => d.key === todayKey) ?? monthDays[0] ?? null
      }
      return monthDays[0] ?? null
    }
    return monthDays.find((d) => d.key === selectedDayKey) ?? monthDays[0] ?? null
  }, [currentMonthKey, monthDays, selectedDayKey])

  useEffect(() => {
    if (viewMode !== 'line') return
    const el = chartBoxRef.current
    if (!el) return

    let instance: ReturnType<typeof echarts.init> | null = null
    const labels = monthDays.map((d) => `${month + 1}/${d.day}`)
    const values = monthDays.map((d) => d.total)

    const initOrUpdate = () => {
      if (el.clientWidth === 0 || el.clientHeight === 0) return false
      if (!instance) instance = echarts.init(el)
      instance.setOption(buildLineOption(labels, values, theme))
      return true
    }

    initOrUpdate()
    const ro = new ResizeObserver(() => {
      if (!instance) {
        initOrUpdate()
      } else {
        instance.resize()
      }
    })
    ro.observe(el)

    return () => {
      ro.disconnect()
      instance?.dispose()
    }
  }, [viewMode, monthDays, month, theme])

  const shiftMonth = (delta: number) => {
    setCursorMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  return (
    <aside className="dept-cal-panel" aria-label="客户数据日历看板">
      {/* 顶部三张统计卡：全部客户/本月出图 · 当月 · 上月 */}
      <div className="dept-cal-kpis">
        <div className="dept-cal-kpi">
          <div className="dept-cal-kpi-top">
            <span>{isYingjian ? '本月出图' : '全部客户'}</span>
            <Ico name={isYingjian ? 'file' : 'users'} size={13} />
          </div>
          <div className="dept-cal-kpi-val">
            <b>{isYingjian ? monthTotalCount : stats.total}</b>
            <span className="dept-cal-pill is-neutral">
              {isYingjian ? `总 ${stats.total}` : '累计'}
            </span>
          </div>
        </div>

        <div className="dept-cal-kpi">
          <div className="dept-cal-kpi-top">
            <span>当月</span>
            <Ico name="calendar" size={13} />
          </div>
          <div className="dept-cal-kpi-val">
            <b>{monthTotalCount}</b>
            <span className="dept-cal-pill is-mint">{currentMonthPct}%</span>
          </div>
        </div>

        <div className="dept-cal-kpi">
          <div className="dept-cal-kpi-top">
            <span>上月</span>
            <Ico name="pulse" size={13} />
          </div>
          <div className="dept-cal-kpi-val">
            <b>{prevMonthTotalCount}</b>
            <span className="dept-cal-pill is-amber">{prevMonthPct}%</span>
          </div>
        </div>
      </div>

      {/* 日历 / 线型图主卡片 */}
      <div className="dept-cal-card">
        <div className="dept-cal-head">
          <div className="min-w-0">
            <h3 className="dept-cal-title">{isYingjian ? '每日出图看板' : '每日签约看板'}</h3>
            <p className="dept-cal-sub">{scopeLabel} · {year}年{month + 1}月</p>
          </div>

          <div className="dept-cal-controls">
            <div className="dept-cal-month-nav">
              <button
                type="button"
                aria-label="上一月"
                onClick={() => shiftMonth(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="下一月"
                onClick={() => shiftMonth(1)}
              >
                ›
              </button>
            </div>

            <div className="dept-cal-mode-switch" role="tablist" aria-label="视图切换">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'calendar'}
                className={viewMode === 'calendar' ? 'is-on' : ''}
                onClick={() => setViewMode('calendar')}
              >
                日历
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'line'}
                className={viewMode === 'line' ? 'is-on' : ''}
                onClick={() => setViewMode('line')}
              >
                线型图
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <>
            <div className="dept-cal-legend">
              <span><i className="lvl-0" /> 0</span>
              <span><i className="lvl-1" /> 1</span>
              <span><i className="lvl-2" /> 2+</span>
            </div>

            <div className="dept-cal-weekdays" aria-hidden="true">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="dept-cal-grid" role="grid" aria-label="每日客户分配热力日历">
              {Array.from({ length: firstDayOffset }).map((_, idx) => (
                <span key={`empty-${idx}`} className="dept-cal-cell is-empty" aria-hidden="true" />
              ))}
              {monthDays.map((item) => {
                const level = item.total === 0 ? 0 : item.total === 1 ? 1 : 2
                const isSelected = selectedDayInfo?.key === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedDayKey(item.key)}
                    title={`${item.key}：${isYingjian ? '当日出图' : '当日记录'} ${item.total} ${isYingjian ? '份' : '位'}`}
                    className={`dept-cal-cell is-lvl-${level}${isSelected ? ' is-selected' : ''}`}
                  >
                    <span className="dept-cal-day">{item.day}</span>
                    {item.total > 0 ? (
                      <span className="dept-cal-count">{item.total}</span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            {selectedDayInfo ? (
              <div className="dept-cal-day-detail">
                <span>
                  <b>{month + 1}月{selectedDayInfo.day}日</b>
                </span>
                <span>
                  {selectedDayInfo.total > 0
                    ? `${isYingjian ? '当日出图' : '当日记录'} ${selectedDayInfo.total} ${isYingjian ? '份' : '位'}`
                    : isYingjian
                      ? '当日暂无出图记录'
                      : '当日暂无客户记录'}
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="dept-cal-chart-wrap">
            <div ref={chartBoxRef} className="dept-cal-chart" />
          </div>
        )}

        {/* 底部比例进度条：当月 / 上月 / 全部客户 */}
        <div className="dept-cal-foot">
          <div className="dept-cal-bar" aria-hidden="true">
            <i
              className="is-pending"
              style={{ width: `${stats.total > 0 ? currentMonthPct : 0}%` }}
            />
            <i
              className="is-signed"
              style={{ width: `${stats.total > 0 ? prevMonthPct : 0}%` }}
            />
          </div>
          <div className="dept-cal-foot-stats">
            <div>
              <span>当月</span>
              <b>{currentMonthPct}%</b>
            </div>
            <div>
              <span>上月</span>
              <b>{prevMonthPct}%</b>
            </div>
            <div>
              <span>{isYingjian ? '全部出图' : '全部客户'}</span>
              <b>{stats.total} {isYingjian ? '份' : '位'}</b>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

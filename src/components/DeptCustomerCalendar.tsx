import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_PILL
} from '@/lib/motion'
import type { CustomerCase } from '@/data/customer-pipeline'
import { useStoresStore, type StoreRecord } from '@/data/stores'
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
const KEFU_DOT_COLORS = [
  'var(--min-blue)',
  'var(--min-lavender)',
  'var(--min-mint)',
  'var(--min-amber)',
  'var(--min-coral)'
] as const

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

function parseStoreDateKey(ymd?: string): string | null {
  if (!ymd) return null
  const m = ymd.trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (!m) return null
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

function defaultPlannedOpenDateKey(): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 18)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function buildLineOption(
  labels: string[],
  values: number[],
  theme: Theme,
  seriesName = '每日签约',
  tooltipAction = '签约',
  tooltipUnit = '位客户'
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
        return `${first.axisValue} · ${tooltipAction} <b>${first.value}</b> ${tooltipUnit}`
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
        name: seriesName,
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
  const isKefu = deptKey === 'kefu'
  const stores = useStoresStore()
  const theme = useWorkspaceTheme()
  const [viewMode, setViewMode] = useState<CalendarViewMode>('calendar')
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => {
    return toDateKey(new Date().toISOString()) ?? ''
  })
  const [storeModalDayKey, setStoreModalDayKey] = useState<string | null>(null)

  useEffect(() => {
    if (!storeModalDayKey) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStoreModalDayKey(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [storeModalDayKey])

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
  const yearPrefix = `${year}-`
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  /* 周一为每周第一天（0=周一 ... 6=周日） */
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7

  const prevMonthDate = new Date(year, month - 1, 1)
  const prevMonthKey = monthKeyOf(prevMonthDate)

  /* 客服部专用：基于全门店管理数据计算（当月计划开业[已开业不计入] / 上月已开业 / 本年累计） */
  const kefuStoreStats = useMemo(() => {
    const dailyPlanned = new Map<string, number>()
    const dailyPlannedStores = new Map<string, StoreRecord[]>()
    let yearTotal = 0
    let currentMonthPlanned = 0
    let prevMonthOpened = 0

    if (!isKefu) {
      return { dailyPlanned, dailyPlannedStores, yearTotal, currentMonthPlanned, prevMonthOpened }
    }

    for (const store of stores) {
      const isPreparing = store.status === '筹备中'
      const isOpened = store.status === '营业中'
      /* 筹备中门店若未填具体开业日期，与任务看板保持一致默认按今日 +18 天计入计划开业 */
      const openKey =
        parseStoreDateKey(store.openedAt) ?? (isPreparing ? defaultPlannedOpenDateKey() : null)
      if (!openKey) continue

      if ((isPreparing || isOpened) && openKey.startsWith(yearPrefix)) {
        yearTotal += 1
      }

      if (isPreparing) {
        dailyPlanned.set(openKey, (dailyPlanned.get(openKey) ?? 0) + 1)
        const list = dailyPlannedStores.get(openKey) ?? []
        list.push(store)
        dailyPlannedStores.set(openKey, list)
        if (openKey.startsWith(currentMonthKey)) {
          currentMonthPlanned += 1
        }
      }

      if (isOpened && openKey.startsWith(prevMonthKey)) {
        prevMonthOpened += 1
      }
    }

    return { dailyPlanned, dailyPlannedStores, yearTotal, currentMonthPlanned, prevMonthOpened }
  }, [isKefu, stores, yearPrefix, currentMonthKey, prevMonthKey])

  const monthDays = useMemo(() => {
    const list: Array<{
      day: number
      key: string
      total: number
      signed: number
      pending: number
      plannedStores: StoreRecord[]
    }> = []
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = `${currentMonthKey}-${String(d).padStart(2, '0')}`
      if (isKefu) {
        const plannedStores = kefuStoreStats.dailyPlannedStores.get(key) ?? []
        const planned = plannedStores.length
        list.push({ day: d, key, total: planned, signed: 0, pending: planned, plannedStores })
      } else {
        const bucket = dailyBuckets.get(key) ?? { total: 0, signed: 0, pending: 0 }
        list.push({ day: d, key, ...bucket, plannedStores: [] })
      }
    }
    return list
  }, [currentMonthKey, dailyBuckets, daysInMonth, isKefu, kefuStoreStats.dailyPlannedStores])

  const monthTotalCount = useMemo(
    () => (isKefu ? kefuStoreStats.currentMonthPlanned : monthDays.reduce((sum, item) => sum + item.total, 0)),
    [isKefu, kefuStoreStats.currentMonthPlanned, monthDays]
  )

  const prevMonthTotalCount = useMemo(() => {
    if (isKefu) return kefuStoreStats.prevMonthOpened
    let sum = 0
    for (const [key, bucket] of dailyBuckets.entries()) {
      if (key.startsWith(prevMonthKey)) sum += bucket.total
    }
    return sum
  }, [dailyBuckets, isKefu, kefuStoreStats.prevMonthOpened, prevMonthKey])

  const totalBaseCount = isKefu ? kefuStoreStats.yearTotal : stats.total
  const currentMonthPct = totalBaseCount > 0 ? Math.round((monthTotalCount / totalBaseCount) * 100) : 0
  const prevMonthPct = totalBaseCount > 0 ? Math.round((prevMonthTotalCount / totalBaseCount) * 100) : 0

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
      instance.setOption(
        buildLineOption(
          labels,
          values,
          theme,
          isKefu ? '每日计划开业' : isYingjian ? '每日出图' : '每日签约',
          isKefu ? '计划开业' : isYingjian ? '出图' : '签约',
          isKefu ? '家门店' : isYingjian ? '份' : '位客户'
        )
      )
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
  }, [viewMode, monthDays, month, theme, isKefu, isYingjian])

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
            <b>{isYingjian ? monthTotalCount : totalBaseCount}</b>
            <span className="dept-cal-pill is-neutral">
              {isYingjian ? `总 ${stats.total}` : isKefu ? `${year}年` : '累计'}
            </span>
          </div>
        </div>

        <div className="dept-cal-kpi">
          <div className="dept-cal-kpi-top">
            <span>{isKefu ? '当月计划' : '当月'}</span>
            <Ico name="calendar" size={13} />
          </div>
          <div className="dept-cal-kpi-val">
            <b>{monthTotalCount}</b>
            <span className="dept-cal-pill is-mint">{currentMonthPct}%</span>
          </div>
        </div>

        <div className="dept-cal-kpi">
          <div className="dept-cal-kpi-top">
            <span>{isKefu ? '上月开业' : '上月'}</span>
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
            <h3 className="dept-cal-title">
              {isKefu ? '每日计划开业看板' : isYingjian ? '每日出图看板' : '每日签约看板'}
            </h3>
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
                {viewMode === 'calendar' ? (
                  <motion.span
                    layoutId="dept-cal-mode-pill"
                    className="dept-cal-mode-pill"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="dept-cal-mode-label">日历</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'line'}
                className={viewMode === 'line' ? 'is-on' : ''}
                onClick={() => setViewMode('line')}
              >
                {viewMode === 'line' ? (
                  <motion.span
                    layoutId="dept-cal-mode-pill"
                    className="dept-cal-mode-pill"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="dept-cal-mode-label">线型图</span>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'calendar' ? (
          <>
            {!isKefu ? (
              <div className="dept-cal-legend">
                <span><i className="lvl-0" /> 0</span>
                <span><i className="lvl-1" /> 1</span>
                <span><i className="lvl-2" /> 2+</span>
              </div>
            ) : null}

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
                const maxDots = item.plannedStores.length > 5 ? 4 : item.plannedStores.length
                const overflowCount = item.plannedStores.length - maxDots
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSelectedDayKey(item.key)
                      if (isKefu && item.plannedStores.length > 0) {
                        setStoreModalDayKey(item.key)
                      }
                    }}
                    title={`${item.key}：${
                      isKefu ? '当日计划开业' : isYingjian ? '当日出图' : '当日记录'
                    } ${item.total} ${isKefu ? '家' : isYingjian ? '份' : '位'}`}
                    className={`dept-cal-cell ${
                      isKefu
                        ? item.total > 0
                          ? 'is-has-plan bg-[var(--surface)] text-[var(--min-ink)]'
                          : 'is-lvl-0'
                        : `is-lvl-${level}`
                    }${isSelected ? ' is-selected' : ''}`}
                    style={
                      isKefu && item.total > 0 && !isSelected
                        ? { borderColor: 'var(--line)' }
                        : undefined
                    }
                  >
                    <span className="dept-cal-day">{item.day}</span>
                    {isKefu ? (
                      item.plannedStores.length > 0 ? (
                        <span
                          className="mt-3 flex max-w-full flex-wrap items-center justify-center gap-[3px] px-0.5"
                          aria-hidden="true"
                        >
                          {item.plannedStores.slice(0, maxDots).map((st, dotIdx) => (
                            <span
                              key={st.id}
                              className="h-[6px] w-[6px] shrink-0 rounded-full"
                              style={{
                                backgroundColor:
                                  KEFU_DOT_COLORS[dotIdx % KEFU_DOT_COLORS.length]
                              }}
                            />
                          ))}
                          {overflowCount > 0 ? (
                            <span className="text-[8px] font-bold leading-none text-[var(--min-ink-2)]">
                              +{overflowCount}
                            </span>
                          ) : null}
                        </span>
                      ) : null
                    ) : item.total > 0 ? (
                      <span className="dept-cal-count">{item.total}</span>
                    ) : null}
                  </button>
                )
              })}
            </div>

            {selectedDayInfo ? (
              <div
                className={`dept-cal-day-detail${
                  isKefu && selectedDayInfo.plannedStores.length > 0
                    ? ' cursor-pointer transition-opacity hover:opacity-85'
                    : ''
                }`}
                onClick={() => {
                  if (isKefu && selectedDayInfo.plannedStores.length > 0) {
                    setStoreModalDayKey(selectedDayInfo.key)
                  }
                }}
              >
                <span>
                  <b>{month + 1}月{selectedDayInfo.day}日</b>
                </span>
                <span>
                  {selectedDayInfo.total > 0
                    ? `${isKefu ? '计划开业' : isYingjian ? '当日出图' : '当日记录'} ${selectedDayInfo.total} ${isKefu ? '家' : isYingjian ? '份' : '位'}`
                    : isKefu
                      ? '暂无'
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
              style={{ width: `${totalBaseCount > 0 ? currentMonthPct : 0}%` }}
            />
            <i
              className="is-signed"
              style={{ width: `${totalBaseCount > 0 ? prevMonthPct : 0}%` }}
            />
          </div>
          <div className="dept-cal-foot-stats">
            <div>
              <span>{isKefu ? '当月计划' : '当月'}</span>
              <b>{currentMonthPct}%</b>
            </div>
            <div>
              <span>{isKefu ? '上月开业' : '上月'}</span>
              <b>{prevMonthPct}%</b>
            </div>
            <div>
              <span>{isKefu ? `${year}年累计` : isYingjian ? '全部出图' : '全部客户'}</span>
              <b>
                {totalBaseCount} {isKefu ? '家' : isYingjian ? '份' : '位'}
              </b>
            </div>
          </div>
        </div>
      </div>
      {isKefu
        ? createPortal(
            <AnimatePresence>
              {storeModalDayKey ? (
                <motion.div
                  key="kefu-day-stores-backdrop"
                  {...BACKDROP_VARIANTS}
                  transition={BACKDROP_TRANSITION}
                  role="dialog"
                  aria-modal="true"
                  aria-label="当日计划开业门店"
                  onClick={() => setStoreModalDayKey(null)}
                  className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/40 p-4"
                >
                  <motion.div
                    key="kefu-day-stores-card"
                    {...MODAL_VARIANTS}
                    transition={SPRING_PANEL}
                    onClick={(e) => e.stopPropagation()}
                    className="flex max-h-[80vh] w-full max-w-[400px] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)] will-change-transform dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.7)]"
                  >
                    {(() => {
                      const list = kefuStoreStats.dailyPlannedStores.get(storeModalDayKey) ?? []
                      const parts = storeModalDayKey.split('-')
                      const dateLabel =
                        parts.length === 3
                          ? `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`
                          : storeModalDayKey
                      return (
                        <>
                          <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <h3 className="text-[14.5px] font-bold text-[var(--ink)]">
                                {dateLabel}
                              </h3>
                              <span className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                {list.length} 家
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setStoreModalDayKey(null)}
                              className="rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]"
                            >
                              关闭 ×
                            </button>
                          </div>

                          <div className="space-y-2 overflow-y-auto p-4">
                            {list.map((store, idx) => (
                              <div
                                key={store.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-2)] px-3.5 py-2.5"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor:
                                        ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e'][
                                          idx % 5
                                        ]
                                    }}
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-[13px] font-semibold text-[var(--ink)]">
                                      {store.name}
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">
                                      {[store.province, store.city].filter(Boolean).join(' · ') ||
                                        '-'}
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-md bg-amber-500/12 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                                  筹备中
                                </span>
                              </div>
                            ))}
                          </div>
                        </>
                      )
                    })()}
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </aside>
  )
}

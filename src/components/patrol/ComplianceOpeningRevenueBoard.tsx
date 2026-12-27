import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import {
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { SPRING_PILL } from '@/lib/motion'

type RevenueViewMode = 'store' | 'day'
type PeriodFilter = '14d' | '30d' | '90d' | 'all'
type OpeningDaySlot = 'd1' | 'd2' | 'd3'

interface StoreOpeningRevenue {
  storeKey: string
  storeName: string
  region: string
  inspectorName: string
  firstDate: string
  latestDate: string
  d1: number | null
  d2: number | null
  d3: number | null
  total: number
  filledDays: number
}

const PERIOD_OPTIONS: Array<{ key: PeriodFilter; label: string; days: number | null }> = [
  { key: '14d', label: '近 14 天', days: 14 },
  { key: '30d', label: '近 30 天', days: 30 },
  { key: '90d', label: '近 90 天', days: 90 },
  { key: 'all', label: '全部周期', days: null }
]

const DAY_META: Array<{ key: OpeningDaySlot; label: string; short: string; color: string }> = [
  { key: 'd1', label: '开业第 1 天', short: 'D1', color: '#4F46E5' },
  { key: 'd2', label: '开业第 2 天', short: 'D2', color: '#38BDF8' },
  { key: 'd3', label: '开业第 3 天', short: 'D3', color: '#34D399' }
]

/** 从文本中解析金额（元），支持 "12800元"、"1.28万"、"12,800" */
function parseAmountYuan(raw?: string | null): number | null {
  if (!raw) return null
  const text = raw.replace(/,/g, '').trim()
  if (!text) return null
  const wanMatch = text.match(/(\d+(?:\.\d+)?)\s*万/)
  if (wanMatch) {
    const val = Number(wanMatch[1])
    return Number.isFinite(val) && val > 0 ? Math.round(val * 10000) : null
  }
  const yuanMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:元|块)?/)
  if (yuanMatch) {
    const val = Number(yuanMatch[1])
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null
  }
  return null
}

/** 识别开店报告对应的开业三天槽位（D1 / D2 / D3） */
function resolveOpeningDaySlot(rep: PatrolReportRecord): OpeningDaySlot | null {
  const od = rep.openingData
  if (!od) return null
  const label = od.dayLabel || ''
  if (/第\s*1\s*天|首日/.test(label)) return 'd1'
  if (/第\s*2\s*天|次日/.test(label)) return 'd2'
  if (/第\s*3\s*天|收尾|总结/.test(label)) return 'd3'

  if (od.day === 'day2') return 'd1'
  if (od.day === 'day3') return 'd2'
  if (od.day === 'wrap') return 'd3'
  return null
}

/** 提取单份开店报告中的当日营业额（元） */
function extractOpeningRevenue(rep: PatrolReportRecord): number | null {
  const od = rep.openingData
  if (od) {
    const allItems = [...od.basicItems, ...od.materialItems, ...od.noticeItems]
    const targetItem =
      allItems.find((i) => i.id === 'd2-o1' || i.id === 'd3-o1' || i.id === 'w-o1') ||
      allItems.find((i) => i.title.includes('营业额') && !i.title.includes('预估'))
    if (targetItem?.text) {
      const parsed = parseAmountYuan(targetItem.text)
      if (parsed !== null) return parsed
    }
    if (od.planText) {
      const m = od.planText.match(/营业额[：:]\s*([\d.,]+\s*(?:万|元)?)/)
      if (m) {
        const parsed = parseAmountYuan(m[1])
        if (parsed !== null) return parsed
      }
    }
  }
  if (rep.summary) {
    const m = rep.summary.match(/营业额[：:为]?\s*([\d.,]+\s*(?:万|元)?)/)
    if (m) {
      const parsed = parseAmountYuan(m[1])
      if (parsed !== null) return parsed
    }
  }
  return null
}

function formatMoney(yuan: number): string {
  if (yuan >= 10000) {
    const w = yuan / 10000
    return `¥${w >= 100 ? w.toFixed(0) : w.toFixed(2).replace(/\.?0+$/, '')}万`
  }
  return `¥${yuan.toLocaleString('zh-CN')}`
}

function formatAxisMoney(yuan: number): string {
  if (yuan === 0) return '0'
  if (yuan >= 10000) return `${(yuan / 10000).toFixed(1).replace(/\.0$/, '')}万`
  if (yuan >= 1000) return `${(yuan / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(yuan)
}

function formatIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatDateSpan(first: string, latest: string): string {
  const a = first.slice(5)
  const b = latest.slice(5)
  if (!a) return ''
  return a === b ? a : `${a} ~ ${b}`
}

/** 将门店名拆成最多两行，确保在宽间距 X 轴下完整可读 */
function splitStoreLabel(name: string): [string, string] {
  if (name.length <= 5) return [name, '']
  const mid = Math.ceil(name.length / 2)
  const line1 = name.slice(0, Math.min(6, mid))
  const rest = name.slice(line1.length)
  const line2 = rest.length > 6 ? `${rest.slice(0, 5)}…` : rest
  return [line1, line2]
}

export default function ComplianceOpeningRevenueBoard() {
  const scope = usePatrolAccessScope()
  const patrolReports = usePatrolReports()

  const [viewMode, setViewMode] = useState<RevenueViewMode>('store')
  const [period, setPeriod] = useState<PeriodFilter>('30d')
  const [selectedStoreKey, setSelectedStoreKey] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState<OpeningDaySlot | null>(null)

  /* 计算周期起始日期（按门店开业日期筛选） */
  const periodStartIso = useMemo(() => {
    const opt = PERIOD_OPTIONS.find((p) => p.key === period)
    if (!opt || opt.days === null) return null
    const d = new Date()
    d.setDate(d.getDate() - (opt.days - 1))
    return formatIsoDate(d)
  }, [period])

  /* 按门店聚合开业三天营业额，再按开业周期筛选 */
  const storeRevenues = useMemo<StoreOpeningRevenue[]>(() => {
    const map = new Map<string, StoreOpeningRevenue>()

    for (const rep of patrolReports) {
      if (rep.category !== 'opening') continue
      if (!scope.matchesStoreName(rep.storeName, rep.inspectorName)) continue

      const slot = resolveOpeningDaySlot(rep)
      if (!slot) continue

      const amount = extractOpeningRevenue(rep)
      const storeKey = rep.storeId || rep.storeName
      const dateStr = (rep.patrolDate || rep.submittedAt?.slice(0, 10) || '').slice(0, 10)

      let rec = map.get(storeKey)
      if (!rec) {
        rec = {
          storeKey,
          storeName: rep.storeName,
          region: rep.region,
          inspectorName: rep.inspectorName,
          firstDate: dateStr,
          latestDate: dateStr,
          d1: null,
          d2: null,
          d3: null,
          total: 0,
          filledDays: 0
        }
        map.set(storeKey, rec)
      }

      if (dateStr && (!rec.firstDate || dateStr < rec.firstDate)) rec.firstDate = dateStr
      if (dateStr && dateStr > rec.latestDate) rec.latestDate = dateStr
      if (amount !== null) {
        rec[slot] = amount
      }
    }

    const list: StoreOpeningRevenue[] = []
    for (const rec of map.values()) {
      const vals = [rec.d1, rec.d2, rec.d3].filter((v): v is number => v !== null)
      rec.total = vals.reduce((sum, v) => sum + v, 0)
      rec.filledDays = vals.length
      if (rec.filledDays === 0) continue
      if (periodStartIso && rec.latestDate && rec.latestDate < periodStartIso) continue
      list.push(rec)
    }

    return list.sort((a, b) => b.total - a.total || b.latestDate.localeCompare(a.latestDate))
  }, [patrolReports, scope, periodStartIso])

  /* 按 D1 / D2 / D3 汇总 */
  const dayAggregates = useMemo(() => {
    return DAY_META.map((meta) => {
      const vals = storeRevenues
        .map((s) => s[meta.key])
        .filter((v): v is number => v !== null)
      const total = vals.reduce((sum, v) => sum + v, 0)
      const avg = vals.length > 0 ? Math.round(total / vals.length) : 0
      return {
        ...meta,
        count: vals.length,
        total,
        avg
      }
    })
  }, [storeRevenues])

  /* 汇总 KPI */
  const stats = useMemo(() => {
    const storeCount = storeRevenues.length
    const grandTotal = storeRevenues.reduce((s, r) => s + r.total, 0)
    const avgPerStore = storeCount > 0 ? Math.round(grandTotal / storeCount) : 0
    const topStoreTotal = storeCount > 0 ? storeRevenues[0]!.total : 0
    let maxSingleDay = 0
    for (const r of storeRevenues) {
      if ((r.d1 ?? 0) > maxSingleDay) maxSingleDay = r.d1 ?? 0
      if ((r.d2 ?? 0) > maxSingleDay) maxSingleDay = r.d2 ?? 0
      if ((r.d3 ?? 0) > maxSingleDay) maxSingleDay = r.d3 ?? 0
    }
    return {
      storeCount,
      grandTotal,
      avgPerStore,
      topStoreTotal,
      maxSingleDay
    }
  }, [storeRevenues])

  /* 明细区展示的门店列表 */
  const detailStores = useMemo(() => {
    if (viewMode === 'store' && selectedStoreKey) {
      return storeRevenues.filter((s) => s.storeKey === selectedStoreKey)
    }
    if (viewMode === 'day' && selectedDay) {
      return storeRevenues
        .filter((s) => s[selectedDay] !== null)
        .sort((a, b) => (b[selectedDay] ?? 0) - (a[selectedDay] ?? 0))
    }
    return storeRevenues
  }, [storeRevenues, viewMode, selectedStoreKey, selectedDay])

  /* 竖向堆叠柱状图几何参数（宽间距 + 横向可滚动，确保门店全称清晰不重叠） */
  const chartH = 192
  const padT = 20
  const padB = 42
  const plotH = chartH - padT - padB
  const storeColStep = 82
  const storeSvgW = Math.max(320, storeRevenues.length * storeColStep + 16)
  const daySvgW = 320

  const maxChartValue = useMemo(() => {
    if (viewMode === 'day') {
      return Math.max(1000, ...dayAggregates.map((d) => d.total))
    }
    return Math.max(1000, ...storeRevenues.map((s) => s.total))
  }, [viewMode, dayAggregates, storeRevenues])

  const yTicks = [0, Math.round(maxChartValue / 2), maxChartValue]
  const activePeriodLabel = PERIOD_OPTIONS.find((p) => p.key === period)?.label ?? '近 30 天'

  return (
    <section
      aria-label="开业三日营业额看板"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-[var(--neutral-2)] shadow-[var(--shadow-sm)]"
    >
      {/* 1. 顶栏：图标 + 标题 + 视角切换 */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--neutral-3)] text-[var(--ink)]">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="2" y="8" width="2.4" height="6" rx="1.2" />
              <rect x="6.8" y="3" width="2.4" height="11" rx="1.2" />
              <rect x="11.6" y="6" width="2.4" height="8" rx="1.2" />
            </svg>
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[14px] font-bold tracking-tight text-[var(--ink)]">
              开业三日营业额
            </h3>
            <p className="truncate text-[11px] text-[var(--ink-3)]">
              按开业周期对比各店 D1–D3 营业额
            </p>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 rounded-xl bg-[var(--neutral-3)] p-0.5">
          {(
            [
              { key: 'store', label: '门店' },
              { key: 'day', label: '按天' }
            ] as const
          ).map((item) => {
            const active = viewMode === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setViewMode(item.key)
                  setSelectedStoreKey(null)
                  setSelectedDay(null)
                }}
                className={`relative rounded-[9px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="compliance-opening-rev-mode"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-[9px] bg-[var(--neutral-2)] shadow-xs"
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. 开业周期切换栏 */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] px-4 py-2">
        <span className="shrink-0 text-[11px] font-medium text-[var(--ink-3)]">开业周期</span>
        <div className="flex items-center gap-1 rounded-xl bg-[var(--neutral-3)] p-0.5">
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setPeriod(opt.key)
                  setSelectedStoreKey(null)
                  setSelectedDay(null)
                }}
                className={`relative rounded-[8px] px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="compliance-opening-rev-period"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-[8px] bg-[var(--neutral-2)] shadow-xs"
                  />
                ) : null}
                <span className="relative z-10">{opt.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 3. 核心汇总指标 + 图例 */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[23px] font-bold leading-none tracking-tight tabular-nums text-[var(--ink)]">
              {stats.grandTotal > 0 ? formatMoney(stats.grandTotal) : '¥0'}
            </span>
            <span className="text-[11px] text-[var(--ink-3)]">{activePeriodLabel}合计</span>
          </div>
          <div className="text-right text-[11px] text-[var(--ink-3)]">
            <span className="font-mono font-semibold tabular-nums text-[var(--ink)]">
              {stats.avgPerStore > 0 ? formatMoney(stats.avgPerStore) : '—'}
            </span>{' '}
            店均
          </div>
        </div>

        {/* 图例色块（图表图例） */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--ink-2)]">
          {DAY_META.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                setViewMode('day')
                setSelectedStoreKey(null)
                setSelectedDay((prev) => (prev === d.key ? null : d.key))
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition-opacity ${
                selectedDay && selectedDay !== d.key ? 'opacity-45' : 'opacity-100'
              }`}
            >
              <span
                className="h-2 w-2 rounded-[3px]"
                style={{ backgroundColor: d.color }}
                aria-hidden="true"
              />
              <span>{d.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. 竖向堆叠柱状图（左固定纵轴 + 右宽间距可横向滚动） */}
      <div className="px-3 pt-1 pb-2">
        {storeRevenues.length === 0 ? (
          <div className="flex h-[176px] flex-col items-center justify-center rounded-2xl bg-[var(--neutral-3)]/50 text-center text-[12px] text-[var(--ink-3)]">
            {activePeriodLabel}暂无已填报营业额的开店报告
          </div>
        ) : (
          <div className="flex items-stretch">
            {/* 右侧可横向滚动的柱状图画布 */}
            <div className="min-w-0 flex-1 overflow-x-auto pb-1">
              {viewMode === 'store' ? (
                <svg
                  width={storeSvgW}
                  height={chartH}
                  viewBox={`0 0 ${storeSvgW} ${chartH}`}
                  className="block select-none"
                  role="img"
                  aria-label="各门店开业三日营业额柱状图"
                >
                  {/* 水平参考线 */}
                  {yTicks.map((val, idx) => {
                    const y = padT + plotH - (val / maxChartValue) * plotH
                    return (
                      <line
                        key={idx}
                        x1={4}
                        x2={storeSvgW - 4}
                        y1={y}
                        y2={y}
                        stroke="var(--line-soft)"
                        strokeDasharray={idx === 0 ? undefined : '2 3'}
                      />
                    )
                  })}

                  {storeRevenues.map((st, idx) => {
                    const barW = 24
                    const cx = 8 + storeColStep * idx + storeColStep / 2
                    const x = cx - barW / 2
                    const isSelected = selectedStoreKey === st.storeKey
                    const dimmed = Boolean(selectedStoreKey && !isSelected)

                    let accY = padT + plotH
                    const segments = DAY_META.map((meta) => {
                      const v = st[meta.key] ?? 0
                      const h = v > 0 ? Math.max(4, (v / maxChartValue) * plotH) : 0
                      accY -= h
                      return { key: meta.key, color: meta.color, y: accY, h, v }
                    }).filter((seg) => seg.h > 0)

                    const topY = segments.length > 0 ? segments[segments.length - 1]!.y : padT + plotH
                    const [line1, line2] = splitStoreLabel(st.storeName)

                    return (
                      <g
                        key={st.storeKey}
                        className="cursor-pointer"
                        opacity={dimmed ? 0.32 : 1}
                        onClick={() =>
                          setSelectedStoreKey((prev) =>
                            prev === st.storeKey ? null : st.storeKey
                          )
                        }
                      >
                        <title>
                          {`${st.storeName}（${formatDateSpan(st.firstDate, st.latestDate)}）\nD1: ${st.d1 !== null ? formatMoney(st.d1) : '—'}\nD2: ${st.d2 !== null ? formatMoney(st.d2) : '—'}\nD3: ${st.d3 !== null ? formatMoney(st.d3) : '—'}\n合计: ${formatMoney(st.total)}`}
                        </title>
                        {/* 选中柔和底框 */}
                        {isSelected ? (
                          <rect
                            x={cx - storeColStep / 2 + 6}
                            y={4}
                            width={storeColStep - 12}
                            height={chartH - 6}
                            rx={10}
                            fill="var(--primary)"
                            fillOpacity={0.08}
                          />
                        ) : null}
                        {segments.map((seg) => (
                          <rect
                            key={seg.key}
                            x={x}
                            y={seg.y}
                            width={barW}
                            height={Math.max(2, seg.h - 2)}
                            rx={4}
                            fill={seg.color}
                          />
                        ))}
                        <text
                          x={cx}
                          y={Math.max(12, topY - 5)}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight={600}
                          fontFamily="var(--font-mono, monospace)"
                          fill="var(--ink)"
                        >
                          {formatAxisMoney(st.total)}
                        </text>
                        <text
                          x={cx}
                          y={padT + plotH + 15}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isSelected ? 700 : 500}
                          fill={isSelected ? 'var(--ink)' : 'var(--ink-2)'}
                        >
                          <tspan x={cx} dy="0">
                            {line1}
                          </tspan>
                          {line2 ? (
                            <tspan x={cx} dy="13">
                              {line2}
                            </tspan>
                          ) : null}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              ) : (
                <svg
                  viewBox={`0 0 ${daySvgW} ${chartH}`}
                  className="block h-[192px] w-full select-none"
                  role="img"
                  aria-label="开业三天汇总营业额柱状图"
                >
                  {yTicks.map((val, idx) => {
                    const y = padT + plotH - (val / maxChartValue) * plotH
                    return (
                      <line
                        key={idx}
                        x1={8}
                        x2={daySvgW - 8}
                        y1={y}
                        y2={y}
                        stroke="var(--line-soft)"
                        strokeDasharray={idx === 0 ? undefined : '2 3'}
                      />
                    )
                  })}

                  {dayAggregates.map((day, idx) => {
                    const colStep = (daySvgW - 16) / dayAggregates.length
                    const barW = 36
                    const cx = 8 + colStep * idx + colStep / 2
                    const x = cx - barW / 2
                    const h = day.total > 0 ? Math.max(4, (day.total / maxChartValue) * plotH) : 0
                    const y = padT + plotH - h
                    const isSelected = selectedDay === day.key
                    const dimmed = Boolean(selectedDay && !isSelected)

                    return (
                      <g
                        key={day.key}
                        className="cursor-pointer"
                        opacity={dimmed ? 0.35 : 1}
                        onClick={() =>
                          setSelectedDay((prev) => (prev === day.key ? null : day.key))
                        }
                      >
                        <title>{`${day.label}：合计 ${formatMoney(day.total)}（${day.count} 家，店均 ${formatMoney(day.avg)}）`}</title>
                        <rect x={x} y={y} width={barW} height={h} rx={6} fill={day.color} />
                        {day.total > 0 ? (
                          <text
                            x={cx}
                            y={Math.max(12, y - 6)}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight={600}
                            fontFamily="var(--font-mono, monospace)"
                            fill="var(--ink)"
                          >
                            {formatAxisMoney(day.total)}
                          </text>
                        ) : null}
                        <text
                          x={cx}
                          y={padT + plotH + 17}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight={isSelected ? 700 : 500}
                          fill={isSelected ? 'var(--ink)' : 'var(--ink-2)'}
                        >
                          {day.label}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )}
            </div>

            {/* 右侧固定 Y 轴刻度列 */}
            <svg
              width={36}
              height={chartH}
              viewBox={`0 0 36 ${chartH}`}
              className="shrink-0 select-none"
              aria-hidden="true"
            >
              {yTicks.map((val, idx) => {
                const y = padT + plotH - (val / maxChartValue) * plotH
                return (
                  <text
                    key={idx}
                    x={4}
                    y={y + 3.5}
                    fontSize="9.5"
                    fill="var(--ink-3)"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {formatAxisMoney(val)}
                  </text>
                )
              })}
            </svg>
          </div>
        )}
      </div>

      {/* 5. 下半部分：门店三日营业额明细 */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--line-soft)] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--ink)]">
            <span>
              {selectedDay
                ? `${DAY_META.find((d) => d.key === selectedDay)?.label ?? ''} · 门店营业额`
                : '门店三日营业额明细'}
            </span>
            {selectedStoreKey || selectedDay ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedStoreKey(null)
                  setSelectedDay(null)
                }}
                className="rounded-md bg-[var(--neutral-3)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"
              >
                查看全部
              </button>
            ) : null}
          </div>
          <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
            {detailStores.length} 家
          </span>
        </div>

        {detailStores.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-[12px] text-[var(--ink-3)]">
            暂无开业营业额明细
          </div>
        ) : (
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {detailStores.map((item) => {
              const dateSpan = formatDateSpan(item.firstDate, item.latestDate)
              return (
                <div
                  key={item.storeKey}
                  className="rounded-xl bg-[var(--neutral-3)]/70 px-2.5 py-2 text-[11.5px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-semibold text-[var(--ink)]">
                        {item.storeName}
                      </span>
                      {dateSpan ? (
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--ink-3)]">
                          {dateSpan}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-mono text-[12px] font-bold tabular-nums text-[var(--ink)]">
                      {formatMoney(item.total)}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[10.5px]">
                    {DAY_META.map((d) => {
                      const val = item[d.key]
                      const active = selectedDay === d.key
                      return (
                        <div
                          key={d.key}
                          className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                            active
                              ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                              : 'bg-[var(--neutral-2)]/85 text-[var(--ink-2)]'
                          }`}
                        >
                          <span className="font-medium opacity-75">{d.short}</span>
                          <span className="font-mono font-semibold tabular-nums text-[var(--ink)]">
                            {val !== null ? formatMoney(val) : '—'}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 6. 底部 4 列汇总 KPI */}
      <div className="grid grid-cols-2 divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">统计门店</div>
          <div className="mt-0.5 font-mono text-[14px] font-bold tabular-nums text-[var(--ink)]">
            {stats.storeCount} 家
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">店均三日</div>
          <div className="mt-0.5 font-mono text-[14px] font-bold tabular-nums text-[var(--ink)]">
            {stats.avgPerStore > 0 ? formatMoney(stats.avgPerStore) : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">单店最高</div>
          <div className="mt-0.5 font-mono text-[14px] font-bold tabular-nums text-[var(--ink)]">
            {stats.topStoreTotal > 0 ? formatMoney(stats.topStoreTotal) : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">最高单日</div>
          <div className="mt-0.5 font-mono text-[14px] font-bold tabular-nums text-[var(--ink)]">
            {stats.maxSingleDay > 0 ? formatMoney(stats.maxSingleDay) : '—'}
          </div>
        </div>
      </div>
    </section>
  )
}

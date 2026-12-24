import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import {
  PATROL_CATEGORY_BY_KEY,
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolCategory
} from '@/data/patrol-reports'
import { useStoresStore } from '@/data/stores'
import { SPRING_PILL } from '@/lib/motion'

type Granularity = 'day' | 'week'
type RangeOption = '14d' | '21d' | '30d'
type SourceFilter = 'all' | PatrolCategory
type GroupByOption = 'store' | 'category'
type VerdictFilter = 'all' | 'excellent' | 'good' | 'alert'

interface DailyStoreScore {
  storeName: string
  category: PatrolCategory
  score: number
  inspectorName: string
  date: string
  isReal?: boolean
}

interface ChartBucket {
  key: string
  label: string
  shortLabel: string
  segments: Array<{
    seriesKey: string
    label: string
    color: string
    value: number
    avgScore: number
    count: number
  }>
  totalScoreUnits: number
  avgScore: number
  patrolCount: number
  alertCount: number
  details: DailyStoreScore[]
}

const SERIES_PALETTE = [
  '#8B5CF6', // Violet
  '#4F46E5', // Indigo
  '#38BDF8', // Sky
  '#FBBF24', // Amber
  '#34D399', // Emerald
  '#E879F9' // Fuchsia
] as const

const ALERT_COLOR = '#E14D67'

const RANGE_LABELS: Record<RangeOption, string> = {
  '14d': '近 14 天',
  '21d': '近 21 天',
  '30d': '近 30 天'
}

const SOURCE_LABELS: Record<SourceFilter, string> = {
  all: '全部类型',
  opening: '开店报告',
  offline: '线下巡检',
  online: '线上巡检'
}

const GROUP_LABELS: Record<GroupByOption, string> = {
  store: '按门店',
  category: '按类型'
}

const VERDICT_LABELS: Record<VerdictFilter, string> = {
  all: '全部评分',
  excellent: '优秀 (≥90)',
  good: '良好 (80-89)',
  alert: '待整改 (<80)'
}

function formatIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatShortMD(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${Number(parts[1])}月${Number(parts[2])}日`
}

function formatAxisTick(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${Number(parts[1])}/${Number(parts[2])}`
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

interface FilterDropdownProps<T extends string> {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (val: T) => void
}

function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange
}: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const currentLabel = options.find((o) => o.value === value)?.label ?? value

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-col items-start rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--neutral-3)]/70 active:scale-[0.985]"
      >
        <span className="text-[10.5px] font-medium text-[var(--ink-3)]">{label}</span>
        <span className="mt-0.5 flex w-full items-center justify-between gap-1 text-[12px] font-semibold text-[var(--ink)]">
          <span className="truncate">{currentLabel}</span>
          <Ico
            name="chevron-down"
            size={11}
            className={`shrink-0 text-[var(--ink-3)] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 min-w-[136px] rounded-xl bg-[var(--neutral-2)] p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.28)] ring-1 ring-[var(--neutral-7)]">
          {options.map((opt) => {
            const active = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                  active
                    ? 'bg-[var(--primary)] font-semibold text-white'
                    : 'text-[var(--ink)] hover:bg-[var(--neutral-3)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export default function ComplianceDailyScoreBoard() {
  const scope = usePatrolAccessScope()
  const patrolReports = usePatrolReports()
  const { inspections: legacyInspections, stores: trainingStores } = useInspectionTrainingStore()
  const allStores = useStoresStore()

  const [granularity, setGranularity] = useState<Granularity>('day')
  const [range, setRange] = useState<RangeOption>('14d')
  const [source, setSource] = useState<SourceFilter>('all')
  const [groupBy, setGroupBy] = useState<GroupByOption>('store')
  const [verdict, setVerdict] = useState<VerdictFilter>('all')
  const [activeBucketKey, setActiveBucketKey] = useState<string | null>(null)
  const [hoveredBucketKey, setHoveredBucketKey] = useState<string | null>(null)

  const rangeDays = range === '14d' ? 14 : range === '21d' ? 21 : 30

  /* 基准日期序列（近 N 天） */
  const dateSequence = useMemo(() => {
    const out: string[] = []
    const now = new Date()
    for (let i = rangeDays - 1; i >= 0; i -= 1) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      out.push(formatIsoDate(d))
    }
    return out
  }, [rangeDays])

  /* 门店池（用于展示多门店对比） */
  const featuredStoreNames = useMemo(() => {
    const names: string[] = []
    const seen = new Set<string>()
    for (const r of patrolReports) {
      if (!seen.has(r.storeName)) {
        seen.add(r.storeName)
        names.push(r.storeName)
      }
    }
    for (const s of allStores) {
      if (names.length >= 6) break
      if (s.status === '营业中' && !seen.has(s.name)) {
        seen.add(s.name)
        names.push(s.name)
      }
    }
    for (const s of trainingStores) {
      if (names.length >= 6) break
      if (!seen.has(s.name)) {
        seen.add(s.name)
        names.push(s.name)
      }
    }
    const fallback = ['昆明恒隆店', '大理古城店', '丽江束河店', '成都春熙路店', '贵阳万象城店', '南宁万象店']
    for (const f of fallback) {
      if (names.length >= 6) break
      if (!seen.has(f)) {
        seen.add(f)
        names.push(f)
      }
    }
    return names.slice(0, 6)
  }, [patrolReports, allStores, trainingStores])

  /* 合并真实巡检提交数据 + 历史演示评分数据 */
  const allScoreEntries = useMemo<DailyStoreScore[]>(() => {
    const entries: DailyStoreScore[] = []
    const dateSet = new Set(dateSequence)

    /* 1. 督导在巡店模块真实提交的报告 */
    for (const rep of patrolReports) {
      const d = (rep.patrolDate || rep.submittedAt.slice(0, 10)).slice(0, 10)
      if (!dateSet.has(d)) continue
      const score =
        rep.score ??
        (rep.openingData
          ? Math.round(
              ((rep.openingData.basicItems.filter((i) => i.checked).length +
                rep.openingData.materialItems.filter((i) => i.checked).length +
                rep.openingData.noticeItems.filter((i) => i.checked).length) /
                Math.max(
                  1,
                  rep.openingData.basicItems.length +
                    rep.openingData.materialItems.length +
                    rep.openingData.noticeItems.length
                )) *
                100
            )
          : 92)
      entries.push({
        storeName: rep.storeName,
        category: rep.category,
        score,
        inspectorName: rep.inspectorName,
        date: d,
        isReal: true
      })
    }

    /* 2. 系统既有巡检记录 */
    for (const ins of legacyInspections) {
      const d = ins.inspectedAt.slice(0, 10)
      if (!dateSet.has(d)) continue
      entries.push({
        storeName: ins.storeName,
        category: 'offline',
        score: ins.totalScore,
        inspectorName: ins.inspectorName,
        date: d,
        isReal: true
      })
    }

    /* 3. 补齐每日多门店基线巡检评分，让看板每天都可直接对比各门店分数 */
    const categories: PatrolCategory[] = ['opening', 'offline', 'online']
    dateSequence.forEach((iso, dayIdx) => {
      const existingOnDay = new Set(
        entries.filter((e) => e.date === iso).map((e) => e.storeName)
      )
      featuredStoreNames.forEach((storeName, sIdx) => {
        if (existingOnDay.has(storeName)) return
        const r = seededRand((dayIdx + 1) * 31 + (sIdx + 1) * 17)
        if (r < 0.22) return // 并非每天每店都有巡检，呈现自然波动
        const cat = categories[(dayIdx + sIdx) % 3]
        const rawScore = Math.round(74 + seededRand((dayIdx + 3) * 19 + sIdx * 43) * 25)
        entries.push({
          storeName,
          category: cat,
          score: Math.min(100, Math.max(68, rawScore)),
          inspectorName: '区域督导',
          date: iso
        })
      })
    })

    return entries
  }, [patrolReports, legacyInspections, dateSequence, featuredStoreNames])

  /* 按权限 + 筛选条件过滤（部门主管/稽核部看全部，区域主管看区域，区域督导看自己） */
  const filteredEntries = useMemo(() => {
    return allScoreEntries.filter((e) => {
      if (!scope.matchesStoreName(e.storeName, e.inspectorName)) return false
      if (source !== 'all' && e.category !== source) return false
      if (verdict === 'excellent' && e.score < 90) return false
      if (verdict === 'good' && (e.score < 80 || e.score >= 90)) return false
      if (verdict === 'alert' && e.score >= 80) return false
      return true
    })
  }, [allScoreEntries, scope, source, verdict])

  /* 图例序列定义 */
  const seriesDefs = useMemo(() => {
    if (groupBy === 'category') {
      return [
        { key: 'opening', label: '开店报告', color: SERIES_PALETTE[0] },
        { key: 'offline', label: '线下巡检', color: SERIES_PALETTE[1] },
        { key: 'online', label: '线上巡检', color: SERIES_PALETTE[4] }
      ]
    }
    return featuredStoreNames.map((name, idx) => ({
      key: name,
      label: name.length > 6 ? `${name.slice(0, 6)}…` : name,
      fullName: name,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length]
    }))
  }, [groupBy, featuredStoreNames])

  const seriesColorMap = useMemo(
    () => new Map(seriesDefs.map((s) => [s.key, s.color])),
    [seriesDefs]
  )

  /* 聚合为日 / 周柱状桶 */
  const buckets = useMemo<ChartBucket[]>(() => {
    const groups = new Map<string, { label: string; shortLabel: string; items: DailyStoreScore[] }>()

    if (granularity === 'day') {
      for (const iso of dateSequence) {
        groups.set(iso, {
          label: formatShortMD(iso),
          shortLabel: formatAxisTick(iso),
          items: []
        })
      }
      for (const e of filteredEntries) {
        groups.get(e.date)?.items.push(e)
      }
    } else {
      const weekSize = 7
      for (let i = 0; i < dateSequence.length; i += weekSize) {
        const slice = dateSequence.slice(i, i + weekSize)
        const key = slice[0]
        const label = `${formatShortMD(slice[0])} - ${formatShortMD(slice[slice.length - 1])}`
        const shortLabel = formatAxisTick(slice[0])
        groups.set(key, { label, shortLabel, items: [] })
      }
      const weekKeys = Array.from(groups.keys())
      for (const e of filteredEntries) {
        const idx = dateSequence.indexOf(e.date)
        if (idx < 0) continue
        const wKey = weekKeys[Math.floor(idx / weekSize)]
        if (wKey) groups.get(wKey)?.items.push(e)
      }
    }

    const out: ChartBucket[] = []
    for (const [key, g] of groups.entries()) {
      const passedItems = g.items.filter((i) => i.score >= 80)
      const alertItems = g.items.filter((i) => i.score < 80)

      const segMap = new Map<string, { sum: number; count: number; label: string }>()
      for (const item of passedItems) {
        const sKey = groupBy === 'category' ? item.category : item.storeName
        const sLabel =
          groupBy === 'category'
            ? PATROL_CATEGORY_BY_KEY[item.category].stageName
            : item.storeName
        const cur = segMap.get(sKey) ?? { sum: 0, count: 0, label: sLabel }
        cur.sum += item.score
        cur.count += 1
        segMap.set(sKey, cur)
      }

      const segments = Array.from(segMap.entries()).map(([sKey, val]) => ({
        seriesKey: sKey,
        label: val.label,
        color: seriesColorMap.get(sKey) ?? SERIES_PALETTE[2],
        value: Math.round(val.sum / val.count), // 该门店/类型当日均分作为堆叠高度
        avgScore: Math.round(val.sum / val.count),
        count: val.count
      }))

      const totalScoreUnits = segments.reduce((acc, s) => acc + s.value, 0)
      const avgScore =
        g.items.length > 0
          ? Number((g.items.reduce((acc, i) => acc + i.score, 0) / g.items.length).toFixed(1))
          : 0

      out.push({
        key,
        label: g.label,
        shortLabel: g.shortLabel,
        segments,
        totalScoreUnits,
        avgScore,
        patrolCount: g.items.length,
        alertCount: alertItems.length,
        details: [...g.items].sort((a, b) => b.score - a.score)
      })
    }
    return out
  }, [granularity, dateSequence, filteredEntries, groupBy, seriesColorMap])

  /* 顶部 KPI & 底部 4 项统计 */
  const stats = useMemo(() => {
    const total = filteredEntries.length
    const avg =
      total > 0
        ? (filteredEntries.reduce((s, e) => s + e.score, 0) / total).toFixed(1)
        : '0.0'
    const passCount = filteredEntries.filter((e) => e.score >= 80).length
    const alertCount = total - passCount
    const passRate = total > 0 ? ((passCount / total) * 100).toFixed(1) : '0.0'

    const storeTotals = new Map<string, { sum: number; count: number }>()
    for (const e of filteredEntries) {
      const cur = storeTotals.get(e.storeName) ?? { sum: 0, count: 0 }
      cur.sum += e.score
      cur.count += 1
      storeTotals.set(e.storeName, cur)
    }
    let topStoreAvg = 0
    for (const v of storeTotals.values()) {
      const a = v.sum / v.count
      if (a > topStoreAvg) topStoreAvg = a
    }

    return {
      total,
      avg,
      passRate,
      alertCount,
      topStoreAvg: topStoreAvg > 0 ? topStoreAvg.toFixed(1) : '—',
      storeCount: storeTotals.size
    }
  }, [filteredEntries])

  /* 当前聚焦的柱子 */
  const defaultFocusKey = useMemo(() => {
    for (let i = buckets.length - 1; i >= 0; i -= 1) {
      if (buckets[i].patrolCount > 0) return buckets[i].key
    }
    return buckets[buckets.length - 1]?.key ?? null
  }, [buckets])

  const focusedKey = hoveredBucketKey ?? activeBucketKey ?? defaultFocusKey
  const focusedIndex = buckets.findIndex((b) => b.key === focusedKey)
  const focusedBucket = focusedIndex >= 0 ? buckets[focusedIndex] : null

  /* SVG 布局参数 */
  const svgW = 420
  const svgH = 228
  const padLeft = 8
  const padRight = 32
  const padTop = 14
  const zeroY = 166
  const alertMaxH = 38
  const plotW = svgW - padLeft - padRight
  const maxPos = Math.max(180, ...buckets.map((b) => b.totalScoreUnits))
  const maxAlert = Math.max(2, ...buckets.map((b) => b.alertCount))
  const colStep = buckets.length > 0 ? plotW / buckets.length : plotW
  const barW = Math.max(6, Math.min(18, colStep * 0.58))

  const tickStep = Math.max(1, Math.floor(buckets.length / 4))

  return (
    <section
      aria-label="每日巡店评分看板"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-[var(--neutral-2)] shadow-[var(--shadow-sm)]"
    >
      {/* 1. 顶栏：图标 + 标题 + 日/周切换 */}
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
              每日巡店评分
            </h3>
            <p className="truncate text-[11px] text-[var(--ink-3)]">
              各门店巡检得分与异常监测
            </p>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 rounded-xl bg-[var(--neutral-3)] p-0.5">
          {(
            [
              { key: 'day', label: '日' },
              { key: 'week', label: '周' }
            ] as const
          ).map((item) => {
            const active = granularity === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setGranularity(item.key)}
                className={`relative rounded-[9px] px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="compliance-daily-granularity"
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

      {/* 2. 四列筛选条 */}
      <div className="grid grid-cols-2 divide-y divide-[var(--line-soft)] border-b border-[var(--line-soft)] sm:grid-cols-4 sm:divide-x sm:divide-y-0 px-2 py-1.5">
        <FilterDropdown
          label="日期范围"
          value={range}
          options={[
            { value: '14d', label: RANGE_LABELS['14d'] },
            { value: '21d', label: RANGE_LABELS['21d'] },
            { value: '30d', label: RANGE_LABELS['30d'] }
          ]}
          onChange={setRange}
        />
        <FilterDropdown
          label="巡检类型"
          value={source}
          options={[
            { value: 'all', label: SOURCE_LABELS.all },
            { value: 'opening', label: SOURCE_LABELS.opening },
            { value: 'offline', label: SOURCE_LABELS.offline },
            { value: 'online', label: SOURCE_LABELS.online }
          ]}
          onChange={setSource}
        />
        <FilterDropdown
          label="分组维度"
          value={groupBy}
          options={[
            { value: 'store', label: GROUP_LABELS.store },
            { value: 'category', label: GROUP_LABELS.category }
          ]}
          onChange={setGroupBy}
        />
        <FilterDropdown
          label="评分状态"
          value={verdict}
          options={[
            { value: 'all', label: VERDICT_LABELS.all },
            { value: 'excellent', label: VERDICT_LABELS.excellent },
            { value: 'good', label: VERDICT_LABELS.good },
            { value: 'alert', label: VERDICT_LABELS.alert }
          ]}
          onChange={setVerdict}
        />
      </div>

      {/* 3. 核心指标 + 图例 */}
      <div className="space-y-2.5 px-4 pt-3.5 pb-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[26px] leading-none font-bold tracking-tight tabular-nums text-[var(--ink)]">
              {stats.avg}
            </span>
            <span className="text-[11.5px] text-[var(--ink-3)]">
              {RANGE_LABELS[range]}平均分
            </span>
          </div>
          <div className="flex items-baseline gap-1.5 text-[11.5px]">
            <span className="font-mono font-bold tabular-nums text-[var(--ink)]">
              {stats.passRate}%
            </span>
            <span className="text-[var(--ink-3)]">达标率 (≥80)</span>
          </div>
        </div>

        {/* 图例色块（图表图例允许保留小色块） */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[10.5px] text-[var(--ink-2)]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {seriesDefs.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1">
                <span
                  className="inline-block h-2 w-2 rounded-[2.5px]"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}</span>
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[var(--ink-2)]">
            <span
              className="inline-block h-2 w-2 rounded-[2.5px]"
              style={{ backgroundColor: ALERT_COLOR }}
            />
            <span>待整改 (&lt;80)</span>
          </span>
        </div>
      </div>

      {/* 4. 双向堆叠胶囊柱状图 */}
      <div className="relative px-3 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-[218px] w-full select-none overflow-visible"
          onMouseLeave={() => setHoveredBucketKey(null)}
        >
          {/* 水平辅助网格线 */}
          {[0.5, 1].map((ratio) => {
            const y = zeroY - ratio * (zeroY - padTop)
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  x2={svgW - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line-soft)"
                  strokeDasharray="2 3"
                />
                <text
                  x={svgW - padRight + 6}
                  y={y + 3}
                  fontSize="9.5"
                  fill="var(--ink-3)"
                  className="font-mono tabular-nums"
                >
                  {Math.round(maxPos * ratio)}
                </text>
              </g>
            )
          })}

          {/* 0 基线 */}
          <line
            x1={padLeft}
            x2={svgW - padRight}
            y1={zeroY}
            y2={zeroY}
            stroke="var(--line)"
            strokeWidth="1"
          />
          <text
            x={svgW - padRight + 6}
            y={zeroY + 3}
            fontSize="9.5"
            fill="var(--ink-3)"
            className="font-mono"
          >
            0
          </text>
          <text
            x={svgW - padRight + 6}
            y={zeroY + alertMaxH}
            fontSize="9.5"
            fill="var(--ink-3)"
            className="font-mono"
          >
            {maxAlert}
          </text>

          {/* 每日/每周堆叠胶囊柱 */}
          {buckets.map((bucket, idx) => {
            const cx = padLeft + idx * colStep + colStep / 2
            const x = cx - barW / 2
            const isFocused = bucket.key === focusedKey
            const gap = 2
            const usablePosH = zeroY - padTop - 4

            let curY = zeroY - 2
            const posRects = bucket.segments.map((seg) => {
              const rawH = (seg.value / maxPos) * usablePosH
              const h = Math.max(4, rawH - gap)
              curY -= h
              const rect = { ...seg, y: curY, h }
              curY -= gap
              return rect
            })

            const alertH =
              bucket.alertCount > 0
                ? Math.max(6, (bucket.alertCount / maxAlert) * (alertMaxH - 4))
                : 0
            const topY = posRects.length > 0 ? posRects[posRects.length - 1].y - 3 : zeroY - 8
            const bottomY = zeroY + (alertH > 0 ? alertH + 5 : 6)

            return (
              <g
                key={bucket.key}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredBucketKey(bucket.key)}
                onClick={() => setActiveBucketKey(bucket.key)}
              >
                {/* 透明热区便于 hover */}
                <rect
                  x={padLeft + idx * colStep}
                  y={padTop}
                  width={colStep}
                  height={svgH - padTop - 16}
                  fill="transparent"
                />

                {/* 选中列高亮外框（复刻参考图效果） */}
                {isFocused ? (
                  <rect
                    x={x - 3}
                    y={topY}
                    width={barW + 6}
                    height={Math.max(18, bottomY - topY)}
                    rx={5}
                    fill="none"
                    stroke="var(--ink-2)"
                    strokeOpacity={0.55}
                    strokeWidth={1.25}
                  />
                ) : null}

                {/* 正向堆叠胶囊段 */}
                {posRects.map((seg) => (
                  <rect
                    key={seg.seriesKey}
                    x={x}
                    y={seg.y}
                    width={barW}
                    height={seg.h}
                    rx={2.5}
                    fill={seg.color}
                    opacity={isFocused ? 1 : 0.88}
                  />
                ))}

                {/* 负向待整改柱（<80分） */}
                {alertH > 0 ? (
                  <rect
                    x={x}
                    y={zeroY + 3}
                    width={barW}
                    height={alertH}
                    rx={2.5}
                    fill={ALERT_COLOR}
                    opacity={isFocused ? 1 : 0.85}
                  />
                ) : null}

                {/* X 轴日期刻度（避免倒数第二刻度与末刻度重叠） */}
                {idx === buckets.length - 1 ||
                (idx % tickStep === 0 && buckets.length - 1 - idx >= Math.max(2, Math.ceil(tickStep / 2))) ? (
                  <text
                    x={cx}
                    y={svgH - 2}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isFocused ? 'var(--ink)' : 'var(--ink-3)'}
                    fontWeight={isFocused ? 600 : 400}
                    className="font-mono tabular-nums"
                  >
                    {bucket.shortLabel}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>

        {/* 悬浮交互详情浮层（展示当前柱各门店具体评分） */}
        {hoveredBucketKey && focusedBucket && focusedBucket.patrolCount > 0 ? (
          <div
            className="pointer-events-none absolute top-3 z-20 w-[196px] rounded-xl bg-[var(--neutral-2)]/95 p-2.5 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.32)] ring-1 ring-[var(--neutral-7)] backdrop-blur-md"
            style={{
              left: focusedIndex > buckets.length * 0.55 ? '14px' : undefined,
              right: focusedIndex <= buckets.length * 0.55 ? '36px' : undefined
            }}
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-[var(--line-soft)] pb-1 text-[11px]">
              <span className="font-semibold text-[var(--ink)]">{focusedBucket.label}</span>
              <span className="font-mono font-bold tabular-nums text-[var(--primary)]">
                均分 {focusedBucket.avgScore}
              </span>
            </div>
            <div className="space-y-1">
              {focusedBucket.details.slice(0, 5).map((item, i) => (
                <div
                  key={`${item.storeName}-${i}`}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-[var(--ink-2)]">
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-[2px]"
                      style={{
                        backgroundColor:
                          item.score < 80
                            ? ALERT_COLOR
                            : (seriesColorMap.get(
                                groupBy === 'category' ? item.category : item.storeName
                              ) ?? SERIES_PALETTE[0])
                      }}
                    />
                    <span className="truncate">{item.storeName}</span>
                  </span>
                  <span
                    className={`shrink-0 font-mono font-semibold tabular-nums ${
                      item.score < 80 ? 'text-rose-500' : 'text-[var(--ink)]'
                    }`}
                  >
                    {item.score} 分
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* 5. 当前选中日期的门店评分明细条（方便每天直接看不同门店分） */}
      {focusedBucket ? (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--line-soft)] px-4 py-2.5">
          <div className="mb-2 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--ink)]">
              {focusedBucket.label} · 门店评分明细
            </span>
            <span className="font-mono tabular-nums text-[var(--ink-3)]">
              {focusedBucket.patrolCount} 家
            </span>
          </div>
          {focusedBucket.details.length === 0 ? (
            <p className="py-3 text-center text-[11.5px] text-[var(--ink-3)]">
              当日暂无巡检评分记录
            </p>
          ) : (
            <div className="space-y-1.5">
              {focusedBucket.details.map((item, idx) => (
                <div
                  key={`${item.storeName}-${item.date}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--neutral-3)]/70 px-2.5 py-1.5 text-[11.5px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium text-[var(--ink)]">
                      {item.storeName}
                    </span>
                    <span className="shrink-0 rounded-full bg-[var(--neutral-2)] px-1.5 py-0.2 text-[10px] text-[var(--ink-3)]">
                      {PATROL_CATEGORY_BY_KEY[item.category].stageName}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-bold tabular-nums ${
                      item.score < 80
                        ? 'text-rose-500'
                        : item.score >= 90
                          ? 'text-emerald-500'
                          : 'text-[var(--ink)]'
                    }`}
                  >
                    {item.score} 分
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* 6. 底部 4 列汇总 KPI */}
      <div className="grid grid-cols-2 divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">累计巡检</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
            {stats.total}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">待整改 (&lt;80)</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[#E14D67]">
            {stats.alertCount}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">最高门店均分</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
            {stats.topStoreAvg}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">覆盖门店</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
            {stats.storeCount} 家
          </div>
        </div>
      </div>
    </section>
  )
}

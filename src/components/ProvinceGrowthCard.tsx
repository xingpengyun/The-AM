import { useMemo, useState } from 'react'
import { HandoverSelect } from '@/components/HandoverPickers'
import { useWorkspaceTheme } from '@/lib/theme'
import type { StoreRecord } from '@/data/stores'

export interface ProvinceGrowthCardProps {
  stores: StoreRecord[]
}

interface PeriodStat {
  key: string
  label: string
  opened: number
  closed: number
  cumulative: number
  trend: 'up' | 'down' | 'flat'
  growthRate: number
  closeRate: number
}

function normalizeProv(raw?: string): string {
  return (raw || '')
    .replace(/(省|市|自治区|特别行政区|维吾尔|回族|壮族)/g, '')
    .trim()
}

function parseYm(raw?: string): { year: number; month: number; ym: string } | null {
  if (!raw) return null
  const m = raw.trim().match(/^(\d{4})[-/](\d{1,2})/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null
  return { year, month, ym: `${year}-${String(month).padStart(2, '0')}` }
}

function buildSmoothLine(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const cx = (p0.x + p1.x) * 0.5
    d += ` C ${cx.toFixed(2)} ${p0.y.toFixed(2)}, ${cx.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return d
}

/**
 * 各省门店增长趋势卡片（参考 area chart + 底部联动分格条）：
 * - 右上角支持按省份筛选（默认全国）及年度 / 月度切换
 * - 中部为平滑蓝色面积折线图，铺满容器无左右空边
 * - 底部为周期联动分格条，点击任意格高亮并同步更新汇总数值与增长率
 */
export default function ProvinceGrowthCard({ stores }: ProvinceGrowthCardProps) {
  const theme = useWorkspaceTheme()
  const isDark = theme === 'dark'
  const [selectedProv, setSelectedProv] = useState<string>('ALL')
  const [granularity, setGranularity] = useState<'month' | 'year'>('month')
  const [activeIdx, setActiveIdx] = useState<number | null>(null)

  const provinceOptions = useMemo(() => {
    const map = new Map<string, number>()
    for (const st of stores) {
      if (st.status !== '营业中' && st.status !== '筹备中') continue
      const p = normalizeProv(st.province)
      if (!p) continue
      map.set(p, (map.get(p) ?? 0) + 1)
    }
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1])
    return [
      { value: 'ALL', label: '全部省份' },
      ...sorted.map(([name, count]) => ({ value: name, label: `${name} (${count})` }))
    ]
  }, [stores])

  const { periods, operatingCount, preparingCount, closedCount } = useMemo(() => {
    const scoped =
      selectedProv === 'ALL'
        ? stores
        : stores.filter((s) => normalizeProv(s.province) === selectedProv)

    const operating = scoped.filter((s) => s.status === '营业中').length
    const preparing = scoped.filter((s) => s.status === '筹备中').length
    const closedAll = scoped.filter((s) => s.status === '闭店').length

    const openedRecords: Array<{ year: number; ym: string; isClosed: boolean }> = []
    for (const st of scoped) {
      if (st.status !== '营业中' && st.status !== '闭店') continue
      const parsed = parseYm(st.openedAt || st.signDate)
      if (parsed) {
        openedRecords.push({
          year: parsed.year,
          ym: parsed.ym,
          isClosed: st.status === '闭店'
        })
      }
    }

    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() + 1
    const result: PeriodStat[] = []

    if (granularity === 'year') {
      const minYear = openedRecords.reduce(
        (min, r) => Math.min(min, r.year),
        currentYear - 2
      )
      let running = 0
      let prevOpened = 0
      for (let y = minYear; y <= currentYear; y += 1) {
        const opened = openedRecords.filter((r) => r.year === y).length
        const closed = openedRecords.filter((r) => r.year === y && r.isClosed).length
        const startOp = running
        const base = startOp + opened
        const closeRate = base > 0 ? +((closed / base) * 100).toFixed(1) : 0
        const net = opened - closed
        const growthRate =
          startOp > 0 ? +((net / startOp) * 100).toFixed(1) : net > 0 ? 100 : 0
        const trend: PeriodStat['trend'] =
          y === minYear ? (opened > 0 ? 'up' : 'flat') : opened > prevOpened ? 'up' : opened < prevOpened ? 'down' : 'flat'
        running = Math.max(0, base - closed)
        prevOpened = opened
        result.push({
          key: String(y),
          label: `${y}年`,
          opened,
          closed,
          cumulative: running,
          trend,
          growthRate,
          closeRate
        })
      }
    } else {
      const monthKeys: Array<{ ym: string; label: string }> = []
      for (let i = 4; i >= 0; i -= 1) {
        const d = new Date(currentYear, currentMonth - 1 - i, 1)
        const yy = d.getFullYear()
        const mm = d.getMonth() + 1
        monthKeys.push({
          ym: `${yy}-${String(mm).padStart(2, '0')}`,
          label: `${mm}月`
        })
      }
      const firstYm = monthKeys[0]?.ym ?? ''
      let running = openedRecords.filter((r) => r.ym < firstYm && !r.isClosed).length
      let prevOpened = 0
      monthKeys.forEach((m, idx) => {
        const opened = openedRecords.filter((r) => r.ym === m.ym).length
        const closed = openedRecords.filter((r) => r.ym === m.ym && r.isClosed).length
        const startOp = running
        const base = startOp + opened
        const closeRate = base > 0 ? +((closed / base) * 100).toFixed(1) : 0
        const net = opened - closed
        const growthRate =
          startOp > 0 ? +((net / startOp) * 100).toFixed(1) : net > 0 ? 100 : 0
        const trend: PeriodStat['trend'] =
          idx === 0 ? (opened > 0 ? 'up' : 'flat') : opened > prevOpened ? 'up' : opened < prevOpened ? 'down' : 'flat'
        running = Math.max(0, base - closed)
        prevOpened = opened
        result.push({
          key: m.ym,
          label: m.label,
          opened,
          closed,
          cumulative: running,
          trend,
          growthRate,
          closeRate
        })
      })
    }

    return {
      periods: result,
      operatingCount: operating,
      preparingCount: preparing,
      closedCount: closedAll
    }
  }, [stores, selectedProv, granularity])

  const safeIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < periods.length
      ? activeIdx
      : Math.max(0, periods.length - 1)
  const currentStat = periods[safeIdx]

  const W = 760
  const H = 76
  const PAD_T = 10
  const PAD_B = 6
  const plotH = H - PAD_T - PAD_B

  const { pts, linePath, areaPath } = useMemo(() => {
    const vals = periods.map((p) => p.cumulative)
    const maxV = Math.max(4, ...vals)
    const minV = Math.min(...vals)
    const span = Math.max(2, maxV - Math.max(0, minV - Math.max(1, maxV * 0.25)))
    const floorV = Math.max(0, maxV - span * 1.18)
    const count = Math.max(1, periods.length)
    const computedPts = periods.map((p, i) => ({
      x: count === 1 ? W / 2 : (i / (count - 1)) * W,
      y: PAD_T + plotH - ((p.cumulative - floorV) / Math.max(1, maxV - floorV)) * plotH * 0.85
    }))
    const lp = buildSmoothLine(computedPts)
    const ap =
      computedPts.length > 0
        ? `${lp} L ${computedPts[computedPts.length - 1]!.x.toFixed(2)} ${H} L ${computedPts[0]!.x.toFixed(2)} ${H} Z`
        : ''
    return { pts: computedPts, linePath: lp, areaPath: ap }
  }, [periods, plotH])

  const strokeColor = isDark ? '#4F8EFF' : '#3B5BDB'
  const activePt = pts[safeIdx]
  const gradId = `prov-growth-area-${isDark ? 'd' : 'l'}`

  return (
    <div className="home-surface-card flex flex-col justify-between p-5">
      {/* 顶栏：标题 + 自定义省份下拉 + 年度/月度切换 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--neutral-3)] text-[var(--ink-2)] dark:bg-white/[0.06]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 17l6-6 4 4 8-8" />
              <path d="M17 7h4v4" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
            {selectedProv === 'ALL' ? '全国门店增长' : `${selectedProv}门店增长`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HandoverSelect
            size="sm"
            className="min-w-[124px]"
            ariaLabel="选择查看省份"
            value={selectedProv}
            options={provinceOptions}
            onChange={(val) => {
              setSelectedProv(val)
              setActiveIdx(null)
            }}
          />

          <div
            className="inline-flex shrink-0 overflow-hidden rounded-lg bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-medium dark:bg-white/[0.06]"
            role="tablist"
            aria-label="增长趋势周期"
          >
            {(
              [
                { key: 'month', label: '月度' },
                { key: 'year', label: '年度' }
              ] as const
            ).map((tab) => {
              const active = granularity === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setGranularity(tab.key)
                    setActiveIdx(null)
                  }}
                  className={`cursor-pointer rounded-[6px] px-2.5 py-1 transition-colors ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* 中部：平滑蓝渐变面积折线图（铺满容器宽度） */}
      <div className="relative mt-2 h-[76px] w-full">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="各省门店增长面积趋势图"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isDark ? 'rgba(79, 142, 255, 0.36)' : 'rgba(59, 91, 219, 0.22)'}
              />
              <stop
                offset="100%"
                stopColor={isDark ? 'rgba(79, 142, 255, 0.0)' : 'rgba(59, 91, 219, 0.0)'}
              />
            </linearGradient>
          </defs>

          {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}

          {activePt ? (
            <line
              x1={activePt.x}
              y1={activePt.y}
              x2={activePt.x}
              y2={H}
              stroke={isDark ? 'rgba(147, 197, 253, 0.35)' : 'rgba(59, 91, 219, 0.28)'}
              strokeWidth="1"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>

        {activePt ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--primary)] ring-4 ring-[var(--primary)]/20"
            style={{
              left: `${(activePt.x / W) * 100}%`,
              top: `${(activePt.y / H) * 100}%`
            }}
          />
        ) : null}
      </div>

      {/* 底部周期分格联动条（最多 7 格） */}
      <div
        className="mt-2 grid gap-1 rounded-xl bg-[var(--neutral-3)]/70 p-1 dark:bg-white/[0.04]"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, periods.length)}, minmax(0, 1fr))`
        }}
      >
        {periods.map((p, i) => {
          const isActive = i === safeIdx
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center transition-all ${
                isActive
                  ? 'bg-[var(--surface)] shadow-sm dark:bg-[#1E2430]'
                  : 'hover:bg-[var(--surface)]/60 dark:hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-3)]">
                <span>{p.label}</span>
                {p.trend === 'up' ? (
                  <span className="text-emerald-500">↑</span>
                ) : p.trend === 'down' ? (
                  <span className="text-rose-500">↓</span>
                ) : null}
              </span>
              <span
                className={`mt-1 text-[15px] font-semibold tabular-nums leading-none ${
                  isActive ? 'text-[var(--primary)]' : 'text-[var(--ink)]'
                }`}
              >
                {p.opened}
              </span>
              <span className="mt-1 text-[10.5px] tabular-nums text-[var(--ink-3)]">
                在营 {p.cumulative}
              </span>
            </button>
          )
        })}
      </div>

      {/* 最底部汇总栏 */}
      <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium text-[var(--ink-3)]">
            {selectedProv === 'ALL' ? '全国' : selectedProv}在营与筹备总数
          </div>
          <div className="mt-1 flex items-baseline gap-2.5">
            <b className="text-[24px] font-bold leading-none tabular-nums tracking-[-0.03em] text-[var(--ink)]">
              {operatingCount + preparingCount}
              <span className="ml-1 text-[12px] font-medium text-[var(--ink-3)]">家</span>
            </b>
            <span className="text-[11.5px] text-[var(--ink-3)]">
              营业中 {operatingCount} · 筹备中 {preparingCount} · 闭店 {closedCount}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px] font-medium text-[var(--ink-3)]">
            {currentStat ? `${currentStat.label}表现` : '当前状态'}
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1.5">
            <span className="rounded-full bg-[var(--min-mint-soft)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
              增长率 {currentStat && currentStat.growthRate >= 0 ? '+' : ''}
              {currentStat?.growthRate ?? 0}%
            </span>
            <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--ink-2)] dark:bg-white/[0.06]">
              闭店率 {currentStat?.closeRate ?? 0}%
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

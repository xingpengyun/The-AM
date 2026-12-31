import { useMemo, useState } from 'react'
import { useWorkspaceTheme } from '@/lib/theme'

export interface HomeTrendShaderChartProps {
  labels: string[]
  opened: number[]
  closed: number[]
  cumulative?: number[]
  closeRates?: number[]
  growthRates?: number[]
  granularity: 'year' | 'month'
  onGranularityChange: (next: 'year' | 'month') => void
}

type SeriesKey = 'cumulative' | 'opened' | 'closed'

interface Pt {
  x: number
  y: number
}

/** 平滑三次贝塞尔路径（单调水平控制点，线条顺滑不尖锐） */
function buildSmoothPath(pts: Pt[]): string {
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
 * 极简虚线多曲线趋势图（用图表说话，兼容深浅双主题）：
 * - 累计在营 / 新开门店 / 关闭门店 三条平滑虚线曲线
 * - 顶部可交互胶囊图例（点击显示/隐藏对应曲线）+ 年度/月度分段切换器
 * - 悬停垂直参考线与明细浮层（含当期闭店率）
 */
export default function HomeTrendShaderChart({
  labels,
  opened,
  closed,
  cumulative,
  closeRates,
  growthRates,
  granularity,
  onGranularityChange
}: HomeTrendShaderChartProps) {
  const theme = useWorkspaceTheme()
  const isDark = theme === 'dark'
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [hidden, setHidden] = useState<Record<SeriesKey, boolean>>({
    cumulative: false,
    opened: false,
    closed: false
  })

  const seriesMeta = useMemo(
    () => [
      {
        key: 'cumulative' as SeriesKey,
        label: '累计在营',
        color: isDark ? '#93C5FD' : '#0EA5E9'
      },
      {
        key: 'opened' as SeriesKey,
        label: '新开门店',
        color: isDark ? '#60A5FA' : '#3B5BDB'
      },
      {
        key: 'closed' as SeriesKey,
        label: '关闭门店',
        color: isDark ? '#FB7185' : '#E11D48'
      }
    ],
    [isDark]
  )

  const toggleSeries = (key: SeriesKey) => {
    setHidden((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      // 至少保留一条可见曲线
      if (next.cumulative && next.opened && next.closed) return prev
      return next
    })
  }

  const cumulativeValues = useMemo(() => {
    if (cumulative && cumulative.length === labels.length) return cumulative
    let run = 0
    return labels.map((_, i) => {
      run = Math.max(0, run + (opened[i] ?? 0) - (closed[i] ?? 0))
      return run
    })
  }, [cumulative, labels, opened, closed])

  const W = 820
  const H = 180
  const PAD_L = 40
  const PAD_R = 24
  const PAD_T = 14
  const PAD_B = 26
  const plotW = W - PAD_L - PAD_R
  const plotH = H - PAD_T - PAD_B
  const baseY = PAD_T + plotH

  const { maxVal, yTicks, cumPts, openPts, closePts, xs } = useMemo(() => {
    const visibleValues: number[] = []
    if (!hidden.cumulative) visibleValues.push(...cumulativeValues)
    if (!hidden.opened) visibleValues.push(...opened)
    if (!hidden.closed) visibleValues.push(...closed)

    const rawMax = Math.max(4, ...visibleValues)
    const rawStep = (rawMax * 1.15) / 4
    const step =
      rawStep <= 1
        ? 1
        : rawStep <= 2
          ? 2
          : rawStep <= 5
            ? 5
            : rawStep <= 10
              ? 10
              : rawStep <= 20
                ? 20
                : Math.ceil(rawStep / 10) * 10
    const computedMax = step * 4

    const count = Math.max(1, labels.length)
    const xCoords = labels.map((_, i) =>
      count === 1 ? PAD_L + plotW * 0.5 : PAD_L + (i / (count - 1)) * plotW
    )
    const toPt = (val: number, i: number): Pt => ({
      x: xCoords[i] ?? PAD_L,
      y: baseY - (Math.max(0, val) / computedMax) * plotH
    })

    const ticks = [0, 1, 2, 3, 4].map((i) => ({
      val: step * i,
      y: baseY - (i / 4) * plotH
    }))

    return {
      maxVal: computedMax,
      yTicks: ticks,
      cumPts: cumulativeValues.map(toPt),
      openPts: opened.map(toPt),
      closePts: closed.map(toPt),
      xs: xCoords
    }
  }, [hidden, cumulativeValues, opened, closed, labels, plotW, plotH, baseY])

  const cumPath = useMemo(() => buildSmoothPath(cumPts), [cumPts])
  const openPath = useMemo(() => buildSmoothPath(openPts), [openPts])
  const closePath = useMemo(() => buildSmoothPath(closePts), [closePts])

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (labels.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * W
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < xs.length; i += 1) {
      const dist = Math.abs((xs[i] ?? 0) - svgX)
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    }
    setHoverIdx(best)
  }

  const hovered =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < labels.length
      ? {
          idx: hoverIdx,
          label: labels[hoverIdx]!,
          x: xs[hoverIdx] ?? PAD_L,
          cumulative: cumulativeValues[hoverIdx] ?? 0,
          opened: opened[hoverIdx] ?? 0,
          closed: closed[hoverIdx] ?? 0,
          closeRate: closeRates?.[hoverIdx] ?? 0,
          growthRate: growthRates?.[hoverIdx] ?? 0
        }
      : null

  void maxVal

  return (
    <div className="flex h-full w-full flex-1 flex-col gap-4 select-none">
      {/* 顶部栏：简洁标题 + 可交互虚线图例胶囊 + 年度/月度蓝底分段器 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
          门店增长趋势
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 图例开关胶囊 */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="曲线显示开关">
            {seriesMeta.map((s) => {
              const isOff = hidden[s.key]
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  aria-pressed={!isOff}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-medium transition-all ${
                    isOff
                      ? 'bg-[var(--neutral-3)] text-[var(--ink-3)] opacity-55'
                      : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)] dark:bg-white/[0.06]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-[2.5px] w-3.5 rounded-full"
                    style={{
                      backgroundImage: `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)`
                    }}
                  />
                  <span>{s.label}</span>
                </button>
              )
            })}
          </div>

          {/* 年度 / 月度 分段切换器 */}
          <div
            className="inline-flex shrink-0 overflow-hidden rounded-lg bg-[var(--neutral-3)] p-0.5 text-[12px] font-medium dark:bg-white/[0.06]"
            role="tablist"
            aria-label="门店增长趋势周期"
          >
            {(
              [
                { key: 'year', label: '年度' },
                { key: 'month', label: '月度' }
              ] as const
            ).map((tab) => {
              const active = granularity === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onGranularityChange(tab.key)}
                  className={`cursor-pointer rounded-[6px] px-3.5 py-1 transition-colors ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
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

      {/* 主体：平滑虚线多曲线 SVG（高度适中、横向铺满） */}
      <div className="relative h-[180px] w-full flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="门店增长趋势虚线曲线图"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* 极淡水平网格线与左侧刻度 */}
          {yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={PAD_L}
                y1={t.y}
                x2={W - PAD_R}
                y2={t.y}
                stroke={isDark ? 'rgba(255,255,255,0.055)' : 'rgba(15,23,42,0.055)'}
                strokeWidth="1"
                strokeDasharray={i === 0 ? undefined : '2 6'}
              />
              <text
                x={PAD_L - 12}
                y={t.y + 4}
                textAnchor="end"
                fontSize="11"
                fontWeight="500"
                fill={isDark ? '#6B7280' : '#94A3B8'}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {t.val}
              </text>
            </g>
          ))}

          {/* 悬停垂直参考线 */}
          {hovered ? (
            <line
              x1={hovered.x}
              y1={PAD_T}
              x2={hovered.x}
              y2={baseY}
              stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)'}
              strokeWidth="1"
              strokeDasharray="3 4"
            />
          ) : null}

          {/* 曲线 1：累计在营（虚线） */}
          {!hidden.cumulative ? (
            <path
              d={cumPath}
              fill="none"
              stroke={seriesMeta[0]!.color}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="3.5 6"
            />
          ) : null}

          {/* 曲线 2：新开门店（虚线） */}
          {!hidden.opened ? (
            <path
              d={openPath}
              fill="none"
              stroke={seriesMeta[1]!.color}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeDasharray="3.5 6"
            />
          ) : null}

          {/* 曲线 3：关闭门店（虚线） */}
          {!hidden.closed ? (
            <path
              d={closePath}
              fill="none"
              stroke={seriesMeta[2]!.color}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeDasharray="3.5 6"
            />
          ) : null}

          {/* 悬停数据节点 */}
          {hovered ? (
            <g pointerEvents="none">
              {!hidden.cumulative && cumPts[hovered.idx] ? (
                <circle
                  cx={cumPts[hovered.idx]!.x}
                  cy={cumPts[hovered.idx]!.y}
                  r="4.5"
                  fill={seriesMeta[0]!.color}
                  stroke={isDark ? '#14161C' : '#FFFFFF'}
                  strokeWidth="2"
                />
              ) : null}
              {!hidden.opened && openPts[hovered.idx] ? (
                <circle
                  cx={openPts[hovered.idx]!.x}
                  cy={openPts[hovered.idx]!.y}
                  r="4.5"
                  fill={seriesMeta[1]!.color}
                  stroke={isDark ? '#14161C' : '#FFFFFF'}
                  strokeWidth="2"
                />
              ) : null}
              {!hidden.closed && closePts[hovered.idx] ? (
                <circle
                  cx={closePts[hovered.idx]!.x}
                  cy={closePts[hovered.idx]!.y}
                  r="4"
                  fill={seriesMeta[2]!.color}
                  stroke={isDark ? '#14161C' : '#FFFFFF'}
                  strokeWidth="2"
                />
              ) : null}
            </g>
          ) : null}

          {/* 底部 X 轴周期标签 */}
          {labels.map((label, i) => (
            <text
              key={label}
              x={xs[i] ?? PAD_L}
              y={baseY + 22}
              textAnchor="middle"
              fontSize="11"
              fontWeight={hoverIdx === i ? '600' : '500'}
              fill={
                hoverIdx === i
                  ? isDark
                    ? '#F3F4F6'
                    : '#111827'
                  : isDark
                    ? '#71717A'
                    : '#94A3B8'
              }
            >
              {label}
            </text>
          ))}
        </svg>

        {/* 悬停明细浮层（含闭店率） */}
        {hovered ? (
          <div
            className="pointer-events-none absolute top-2 z-20 -translate-x-1/2 rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-[11.5px] shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)] dark:bg-[#1E222D]"
            style={{
              left: `${Math.min(86, Math.max(14, (hovered.x / W) * 100))}%`
            }}
          >
            <div className="mb-1.5 font-semibold text-[var(--ink)]">{hovered.label}</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums text-[var(--ink-2)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-[2.5px] w-2.5 rounded-full"
                  style={{ background: seriesMeta[0]!.color }}
                />
                累计在营
              </span>
              <b className="text-right text-[var(--ink)]">{hovered.cumulative} 家</b>

              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-[2.5px] w-2.5 rounded-full"
                  style={{ background: seriesMeta[1]!.color }}
                />
                新开门店
              </span>
              <b className="text-right text-[var(--ink)]">{hovered.opened} 家</b>

              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-[2.5px] w-2.5 rounded-full"
                  style={{ background: seriesMeta[2]!.color }}
                />
                关闭门店
              </span>
              <b className="text-right text-[var(--ink)]">{hovered.closed} 家</b>

              <span className="border-t border-[var(--line-soft)] pt-1 text-[var(--ink-3)]">
                增长率
              </span>
              <b className="border-t border-[var(--line-soft)] pt-1 text-right text-[var(--ink)]">
                {hovered.growthRate >= 0 ? '+' : ''}
                {hovered.growthRate}%
              </b>

              <span className="text-[var(--ink-3)]">闭店率</span>
              <b className="text-right text-[var(--ink)]">{hovered.closeRate}%</b>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

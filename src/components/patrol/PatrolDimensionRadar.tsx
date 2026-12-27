export interface RadarAxisItem {
  label: string
  /** 0 - 100 得分率 */
  percent: number
  /** 展示值（如 "43/46" 或 "合规" / "违规"） */
  valueText: string
  /** 异常高亮（如企业红线违规） */
  danger?: boolean
}

export interface PatrolDimensionRadarProps {
  title: string
  axes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]
  accentColor?: string
}

/**
 * 极简 4 维度雷达图（SVG 矢量，自动适配深浅主题）
 * 轴顺序：上(0)、右(1)、下(2)、左(3)
 */
export function PatrolDimensionRadar({
  title,
  axes,
  accentColor = '#4F46E5'
}: PatrolDimensionRadarProps) {
  const cx = 130
  const cy = 112
  const maxR = 68
  const dirs: Array<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0]
  ]

  const ringLevels = [0.25, 0.5, 0.75, 1]

  const polygonPoints = (ratios: number[]) =>
    ratios
      .map((ratio, i) => {
        const clamped = Math.max(0.06, Math.min(1, ratio))
        const [dx, dy] = dirs[i]!
        return `${(cx + dx * maxR * clamped).toFixed(1)},${(cy + dy * maxR * clamped).toFixed(1)}`
      })
      .join(' ')

  const dataRatios = axes.map((a) => Math.max(0, Math.min(100, a.percent)) / 100)
  const hasDanger = axes.some((a) => a.danger)
  const strokeColor = hasDanger ? '#F43F5E' : accentColor

  const labelPos: Array<{ x: number; y: number; anchor: 'middle' | 'start' | 'end' }> = [
    { x: cx, y: cy - maxR - 14, anchor: 'middle' },
    { x: cx + maxR + 10, y: cy + 4, anchor: 'start' },
    { x: cx, y: cy + maxR + 20, anchor: 'middle' },
    { x: cx - maxR - 10, y: cy + 4, anchor: 'end' }
  ]

  return (
    <div className="ios-card rounded-[20px] p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">{title}</h4>
      </div>

      <div className="mt-1 flex justify-center">
        <svg
          viewBox="0 0 260 226"
          className="h-[208px] w-full max-w-[280px] overflow-visible"
          role="img"
          aria-label={title}
        >
          {/* 4 层菱形网格 */}
          {ringLevels.map((lvl) => (
            <polygon
              key={lvl}
              points={polygonPoints([lvl, lvl, lvl, lvl])}
              fill="none"
              stroke="currentColor"
              strokeOpacity={lvl === 1 ? 0.16 : 0.08}
              strokeWidth={1}
              className="text-[var(--ios-ink)]"
            />
          ))}

          {/* 十字坐标轴 */}
          {dirs.map(([dx, dy], i) => (
            <line
              key={i}
              x1={cx}
              y1={cy}
              x2={cx + dx * maxR}
              y2={cy + dy * maxR}
              stroke="currentColor"
              strokeOpacity={0.12}
              strokeWidth={1}
              className="text-[var(--ios-ink)]"
            />
          ))}

          {/* 数据多边形 */}
          <polygon
            points={polygonPoints(dataRatios)}
            fill={strokeColor}
            fillOpacity={0.2}
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* 4 个数据顶点 */}
          {dataRatios.map((r, i) => {
            const clamped = Math.max(0.06, Math.min(1, r))
            const [dx, dy] = dirs[i]!
            const px = cx + dx * maxR * clamped
            const py = cy + dy * maxR * clamped
            return (
              <circle
                key={i}
                cx={px}
                cy={py}
                r={3.5}
                fill={axes[i]!.danger ? '#F43F5E' : strokeColor}
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
            )
          })}

          {/* 4 方位维度名称 */}
          {axes.map((axis, i) => {
            const pos = labelPos[i]!
            return (
              <text
                key={axis.label}
                x={pos.x}
                y={pos.y}
                textAnchor={pos.anchor}
                fontSize={11.5}
                fontWeight={600}
                fill={axis.danger ? '#F43F5E' : 'currentColor'}
                className={axis.danger ? '' : 'text-[var(--ios-ink-2)]'}
              >
                {axis.label}
              </text>
            )
          })}
        </svg>
      </div>

      {/* 底部 4 维度分值明晰格 */}
      <div className="mt-1 grid grid-cols-2 gap-2">
        {axes.map((axis) => (
          <div
            key={axis.label}
            className="flex items-center justify-between rounded-[12px] bg-[var(--ios-surface-2)] px-3 py-2 text-[11.5px]"
          >
            <span className="truncate font-medium text-[var(--ios-ink-2)]">{axis.label}</span>
            <span
              className={`shrink-0 font-mono font-bold tabular-nums ${
                axis.danger
                  ? 'text-rose-500'
                  : axis.percent >= 90
                    ? 'text-emerald-500'
                    : axis.percent >= 75
                      ? 'text-amber-500'
                      : 'text-rose-500'
              }`}
            >
              {axis.valueText}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

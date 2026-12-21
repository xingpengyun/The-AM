import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useWorkspaceTheme } from '@/lib/theme'

export interface HomeTrendShaderChartProps {
  labels: string[]
  opened: number[]
  closed: number[]
}

interface Pt {
  x: number
  y: number
}

/** 单调平滑三次贝塞尔路径（不产生过冲尖角） */
function buildSmoothPath(pts: Pt[]): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const cx = (p0.x + p1.x) * 0.5
    d += ` C ${cx.toFixed(2)} ${p0.y.toFixed(2)}, ${cx.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return d
}

function buildAreaPath(pts: Pt[], baseY: number): string {
  if (pts.length === 0) return ''
  const line = buildSmoothPath(pts)
  const last = pts[pts.length - 1]
  const first = pts[0]
  return `${line} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`
}

/** 在与 buildSmoothPath 完全一致的三次贝塞尔曲线上，按归一化 t (0..1) 精确插值 Y 坐标 */
function sampleSmoothY(pts: Pt[], t: number): number {
  const n = pts.length
  if (n === 0) return 0
  if (n === 1) return pts[0].y
  const clamped = Math.max(0, Math.min(1, t))
  const segFloat = clamped * (n - 1)
  const i = Math.min(n - 2, Math.floor(segFloat))
  const u = segFloat - i
  const y0 = pts[i].y
  const y1 = pts[i + 1].y
  // cx = 0.5*(x0+x1) 时三次贝塞尔的 Y 曲线等价于 smoothstep(u)
  const s = u * u * (3 - 2 * u)
  return y0 + (y1 - y0) * s
}

/**
 * Dashader 风格双线棱镜色散趋势图（仅用于首页看板）：
 * - 平时：钴蓝（新开门店）+ 翠绿（关闭门店）柔和面积渐变 + 左右渐隐虚线网格
 * - 拖拽/悬停：rAF 连续阻尼跟随（无跳格顿挫），白炽紫-粉-橙棱镜光束顺滑沿曲线滑行
 */
export default function HomeTrendShaderChart({
  labels,
  opened,
  closed
}: HomeTrendShaderChartProps) {
  const uid = useId().replace(/:/g, '')
  const theme = useWorkspaceTheme()
  const isDark = theme === 'dark'
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const targetTRef = useRef(0.5)
  const currentTRef = useRef(0.5)
  const targetAlphaRef = useRef(0)
  const currentAlphaRef = useRef(0)
  const rafRef = useRef(0)

  const [renderState, setRenderState] = useState<{
    t: number
    alpha: number
    idx: number
  }>({ t: 0.5, alpha: 0, idx: 0 })

  const W = 680
  const H = 188
  const PAD_L = 12
  const PAD_R = 12
  const PAD_T = 16
  const PAD_B = 26
  const plotW = W - PAD_L - PAD_R
  const plotH = H - PAD_T - PAD_B
  const baseY = PAD_T + plotH

  const { openPts, closePts, maxVal, gridYs } = useMemo(() => {
    const all = [...opened, ...closed]
    const rawMax = Math.max(10, ...all)
    const ceilMax = Math.ceil((rawMax * 1.18) / 5) * 5
    const n = Math.max(1, labels.length - 1)
    const toPt = (val: number, i: number): Pt => ({
      x: PAD_L + (i / n) * plotW,
      y: PAD_T + plotH - (val / ceilMax) * plotH
    })
    return {
      openPts: opened.map(toPt),
      closePts: closed.map(toPt),
      maxVal: ceilMax,
      gridYs: [0, 0.25, 0.5, 0.75, 1].map((t) => PAD_T + t * plotH)
    }
  }, [labels.length, opened, closed, plotH, plotW])

  const openPath = useMemo(() => buildSmoothPath(openPts), [openPts])
  const closePath = useMemo(() => buildSmoothPath(closePts), [closePts])
  const openArea = useMemo(() => buildAreaPath(openPts, baseY), [openPts, baseY])
  const closeArea = useMemo(() => buildAreaPath(closePts, baseY), [closePts, baseY])

  const kickLoop = () => {
    if (rafRef.current) return
    const tick = () => {
      const dt = targetTRef.current - currentTRef.current
      const da = targetAlphaRef.current - currentAlphaRef.current
      currentTRef.current += dt * 0.22
      currentAlphaRef.current += da * 0.20

      const settled = Math.abs(dt) < 0.0008 && Math.abs(da) < 0.004
      if (settled) {
        currentTRef.current = targetTRef.current
        currentAlphaRef.current = targetAlphaRef.current
      }

      const maxIdx = Math.max(0, labels.length - 1)
      setRenderState({
        t: currentTRef.current,
        alpha: currentAlphaRef.current,
        idx: Math.max(0, Math.min(maxIdx, Math.round(currentTRef.current * maxIdx)))
      })

      if (!settled) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = 0
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const updateTarget = (clientX: number, isEnter: boolean) => {
    const el = wrapRef.current
    if (!el || labels.length === 0) return
    const rect = el.getBoundingClientRect()
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W
    const t = Math.max(0, Math.min(1, (relX - PAD_L) / Math.max(1, plotW)))
    if (isEnter && currentAlphaRef.current < 0.04) {
      // 首次进入直接落位，避免从旧位置飞过来
      currentTRef.current = t
    }
    targetTRef.current = t
    targetAlphaRef.current = 1
    kickLoop()
  }

  const handleEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    updateTarget(e.clientX, true)
  }

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updateTarget(e.clientX, false)
  }

  const handleLeave = () => {
    targetAlphaRef.current = 0
    kickLoop()
  }

  const { t, alpha, idx: hoverIdx } = renderState
  const visible = alpha > 0.01 && labels.length > 0
  const hx = PAD_L + t * plotW
  const hyOpen = sampleSmoothY(openPts, t)
  const hyClose = sampleSmoothY(closePts, t)
  const hxPct = (hx / W) * 100
  const beamHalf = W * 0.19
  const placeLeft = hx > W * 0.50

  const blueColor = isDark ? '#60A5FA' : '#2563EB'
  const greenColor = isDark ? '#34D399' : '#10B981'
  const gridColor = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)'

  return (
    <div
      ref={wrapRef}
      onPointerEnter={handleEnter}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className="relative h-full min-h-[168px] w-full cursor-crosshair select-none touch-none"
      aria-label={`新开与关闭门店趋势图（上限 ${maxVal}）`}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-full w-full overflow-visible"
      >
        <defs>
          {/* 网格线左右边缘柔和渐隐蒙版 */}
          <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="10%" stopColor="#fff" stopOpacity="1" />
            <stop offset="90%" stopColor="#fff" stopOpacity="1" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <mask id={`grid-mask-${uid}`}>
            <rect x="0" y="0" width={W} height={H} fill={`url(#fade-${uid})`} />
          </mask>

          {/* 常规面积渐变 */}
          <linearGradient id={`area-open-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={blueColor} stopOpacity={isDark ? 0.24 : 0.16} />
            <stop offset="100%" stopColor={blueColor} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`area-close-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={greenColor} stopOpacity={isDark ? 0.18 : 0.12} />
            <stop offset="100%" stopColor={greenColor} stopOpacity="0" />
          </linearGradient>

          {/* 悬停大范围聚光遮罩（将两侧曲线柔和压淡，凸显中央泛白激光束） */}
          <linearGradient id={`spot-mask-grad-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0.22" />
          </linearGradient>
          <radialGradient
            id={`spot-rad-${uid}`}
            gradientUnits="userSpaceOnUse"
            cx={hx}
            cy={PAD_T + plotH * 0.48}
            r={beamHalf * 1.85}
          >
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="52%" stopColor="#fff" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id={`spot-mask-${uid}`}>
            <rect x="0" y="0" width={W} height={H} fill={`url(#spot-mask-grad-${uid})`} />
            <rect x="0" y="0" width={W} height={H} fill={`url(#spot-rad-${uid})`} />
          </mask>

          {/* 悬停棱镜色散外晕（高饱和橘→玫红→亮紫→电光蓝，浅/深主题同强度） */}
          <linearGradient
            id={`prism-${uid}`}
            gradientUnits="userSpaceOnUse"
            x1={hx - beamHalf * 1.25}
            y1="0"
            x2={hx + beamHalf * 1.25}
            y2="0"
          >
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0" />
            <stop offset="16%" stopColor="#EA580C" stopOpacity="1" />
            <stop offset="30%" stopColor="#E11D48" stopOpacity="1" />
            <stop offset="44%" stopColor="#EC4899" stopOpacity="1" />
            <stop offset="56%" stopColor="#C026D3" stopOpacity="1" />
            <stop offset="72%" stopColor="#7C3AED" stopOpacity="1" />
            <stop offset="86%" stopColor="#2563EB" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
          </linearGradient>

          {/* 纯白炽灯丝核心渐变 */}
          <linearGradient
            id={`white-core-${uid}`}
            gradientUnits="userSpaceOnUse"
            x1={hx - beamHalf * 0.95}
            y1="0"
            x2={hx + beamHalf * 0.95}
            y2="0"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="28%" stopColor="#FFF7ED" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="72%" stopColor="#F5F3FF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>

          {/* 悬停准星线两侧柔和纵向渐隐环境光幕（四边羽化，无圆弧顶边） */}
          <linearGradient
            id={`wash-x-${uid}`}
            gradientUnits="userSpaceOnUse"
            x1={hx - beamHalf * 1.15}
            y1="0"
            x2={hx + beamHalf * 1.15}
            y2="0"
          >
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
            <stop offset="35%" stopColor="#60A5FA" stopOpacity={isDark ? 0.11 : 0.08} />
            <stop offset="50%" stopColor="#818CF8" stopOpacity={isDark ? 0.15 : 0.10} />
            <stop offset="65%" stopColor="#38BDF8" stopOpacity={isDark ? 0.11 : 0.08} />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`wash-y-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#000" stopOpacity="0" />
            <stop offset="22%" stopColor="#fff" stopOpacity="1" />
            <stop offset="78%" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <mask id={`wash-mask-${uid}`}>
            <rect x="0" y="0" width={W} height={H} fill={`url(#wash-y-${uid})`} />
          </mask>

          {/* 双层柔和光晕滤镜（宽幅柔雾 + 紧致亮晕） */}
          <filter id={`glow-wide-${uid}`} x="-25%" y="-60%" width="150%" height="220%">
            <feGaussianBlur stdDeviation="5.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
            </feMerge>
          </filter>
          <filter id={`glow-${uid}`} x="-20%" y="-40%" width="140%" height="180%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* 水平虚线网格 */}
        <g mask={`url(#grid-mask-${uid})`}>
          {gridYs.map((gy) => (
            <line
              key={gy}
              x1={0}
              x2={W}
              y1={gy}
              y2={gy}
              stroke={gridColor}
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          ))}
        </g>

        {/* 悬停纵向柔和环境光幕（四边平滑羽化，无圆弧顶边） */}
        {visible ? (
          <rect
            x={Math.max(0, hx - beamHalf * 1.15)}
            y={PAD_T - 4}
            width={beamHalf * 2.3}
            height={plotH + 8}
            fill={`url(#wash-x-${uid})`}
            mask={`url(#wash-mask-${uid})`}
            opacity={alpha}
          />
        ) : null}

        {/* 面积填充 + 基础曲线（悬停时应用大范围聚光遮罩，两侧柔和压淡） */}
        <g mask={visible ? `url(#spot-mask-${uid})` : undefined}>
          <path d={closeArea} fill={`url(#area-close-${uid})`} />
          <path d={openArea} fill={`url(#area-open-${uid})`} />

          <path
            d={closePath}
            fill="none"
            stroke={greenColor}
            strokeWidth="1.8"
            strokeOpacity={0.92}
            strokeLinecap="round"
          />
          <path
            d={openPath}
            fill="none"
            stroke={blueColor}
            strokeWidth="2.1"
            strokeOpacity={0.96}
            strokeLinecap="round"
          />
        </g>

        {/* Dashader 悬停泛白棱镜激光曲线（宽幅柔雾 + 紧致色散晕 + 纯白炽灯丝芯） */}
        {visible ? (
          <g style={{ pointerEvents: 'none' }} opacity={alpha}>
            <path
              d={closePath}
              fill="none"
              stroke={`url(#prism-${uid})`}
              strokeWidth="9.5"
              strokeOpacity={isDark ? 0.65 : 0.72}
              filter={`url(#glow-wide-${uid})`}
              strokeLinecap="round"
            />
            <path
              d={openPath}
              fill="none"
              stroke={`url(#prism-${uid})`}
              strokeWidth="10.5"
              strokeOpacity={isDark ? 0.76 : 0.82}
              filter={`url(#glow-wide-${uid})`}
              strokeLinecap="round"
            />
            <path
              d={closePath}
              fill="none"
              stroke={`url(#prism-${uid})`}
              strokeWidth="4.2"
              strokeOpacity={0.92}
              filter={`url(#glow-${uid})`}
              strokeLinecap="round"
            />
            <path
              d={openPath}
              fill="none"
              stroke={`url(#prism-${uid})`}
              strokeWidth="4.6"
              strokeOpacity={0.96}
              filter={`url(#glow-${uid})`}
              strokeLinecap="round"
            />
            <path
              d={closePath}
              fill="none"
              stroke={`url(#white-core-${uid})`}
              strokeWidth="2.0"
              strokeLinecap="round"
            />
            <path
              d={openPath}
              fill="none"
              stroke={`url(#white-core-${uid})`}
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* 垂直准星线 */}
            <line
              x1={hx}
              x2={hx}
              y1={PAD_T - 6}
              y2={baseY + 2}
              stroke={isDark ? 'rgba(165,180,252,0.58)' : 'rgba(79,70,229,0.54)'}
              strokeWidth="1.25"
            />

            {/* 连续滑动的同心光晕圆点 */}
            <circle cx={hx} cy={hyClose} r="9.5" fill={greenColor} fillOpacity="0.28" />
            <circle cx={hx} cy={hyClose} r="3.6" fill={greenColor} />
            <circle cx={hx} cy={hyOpen} r="9.5" fill={blueColor} fillOpacity="0.28" />
            <circle cx={hx} cy={hyOpen} r="3.6" fill={blueColor} />
          </g>
        ) : null}
      </svg>

      {/* 底部 X 轴起止标签（悬停时平滑隐去靠近浮标的标签，避免重叠） */}
      <div className="pointer-events-none absolute bottom-0 left-3 right-3 flex items-center justify-between text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
        <span style={{ opacity: visible && hxPct < 14 ? 0 : 1, transition: 'opacity 150ms' }}>
          {labels[0] ?? ''}
        </span>
        <span
          style={{
            opacity: visible && Math.abs(hxPct - 50) < 16 ? 0 : 1,
            transition: 'opacity 150ms'
          }}
        >
          {labels[Math.floor((labels.length - 1) / 2)] ?? ''}
        </span>
        <span style={{ opacity: visible && hxPct > 86 ? 0 : 1, transition: 'opacity 150ms' }}>
          {labels[labels.length - 1] ?? ''}
        </span>
      </div>

      {/* 连续跟随的底部黑/白日期胶囊 */}
      {visible ? (
        <span
          style={{ left: `${hxPct}%`, opacity: alpha }}
          className="pointer-events-none absolute -bottom-0.5 -translate-x-1/2 rounded-full bg-[#09090B] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow-sm dark:bg-[#F4F4F5] dark:text-[#09090B]"
        >
          {labels[hoverIdx]}
        </span>
      ) : null}

      {/* 连续跟随的浮动指标卡 */}
      {visible ? (
        <div
          style={{
            left: placeLeft ? undefined : `calc(${hxPct}% + 14px)`,
            right: placeLeft ? `calc(${100 - hxPct}% + 14px)` : undefined,
            opacity: alpha
          }}
          className="pointer-events-none absolute top-2 z-20 min-w-[144px] rounded-[10px] border border-[var(--border-default)] bg-[var(--surface)]/96 px-3 py-2 text-[12px] shadow-[0_8px_24px_-8px_rgba(9,9,11,0.16)] backdrop-blur-md dark:shadow-[0_12px_28px_-8px_rgba(0,0,0,0.72)]"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <i className="h-2 w-2 rounded-full" style={{ background: blueColor }} />
              新开门店
            </span>
            <b className="font-semibold tabular-nums text-[var(--text-primary)]">
              {opened[hoverIdx]}
            </b>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <i className="h-2 w-2 rounded-full" style={{ background: greenColor }} />
              关闭门店
            </span>
            <b className="font-semibold tabular-nums text-[var(--text-primary)]">
              {closed[hoverIdx]}
            </b>
          </div>
        </div>
      ) : null}
    </div>
  )
}

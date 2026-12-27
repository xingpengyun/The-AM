import type { CSSProperties } from 'react'

export interface ParticleLoaderProps {
  /** 加载器直径（px），默认 52 */
  size?: number
  /** 可选加载文案 */
  label?: string
  /** 是否占满父容器居中 */
  fullHeight?: boolean
  className?: string
}

/* 22 颗错落分布的星尘粒子（3 层轨道：外环 10 + 中环 7 + 内核 5），复刻星团光点聚散呼吸质感 */
const PARTICLES: Array<{
  cx: number
  cy: number
  r: number
  delay: number
  dur: number
  ring: 'outer' | 'mid' | 'inner'
}> = [
  // 外环（10 颗，半径 ~34–40）
  { cx: 50, cy: 11, r: 2.6, delay: 0.0, dur: 2.1, ring: 'outer' },
  { cx: 73, cy: 18, r: 2.1, delay: 0.35, dur: 1.9, ring: 'outer' },
  { cx: 87, cy: 36, r: 2.8, delay: 0.7, dur: 2.3, ring: 'outer' },
  { cx: 88, cy: 59, r: 2.0, delay: 0.2, dur: 2.0, ring: 'outer' },
  { cx: 75, cy: 80, r: 2.7, delay: 0.9, dur: 2.2, ring: 'outer' },
  { cx: 53, cy: 89, r: 2.2, delay: 0.5, dur: 1.8, ring: 'outer' },
  { cx: 29, cy: 83, r: 2.9, delay: 1.1, dur: 2.4, ring: 'outer' },
  { cx: 14, cy: 65, r: 2.0, delay: 0.4, dur: 2.0, ring: 'outer' },
  { cx: 13, cy: 40, r: 2.5, delay: 0.8, dur: 2.1, ring: 'outer' },
  { cx: 27, cy: 20, r: 2.1, delay: 0.15, dur: 1.9, ring: 'outer' },

  // 中环（7 颗，半径 ~21–27）
  { cx: 58, cy: 25, r: 2.4, delay: 0.25, dur: 1.85, ring: 'mid' },
  { cx: 73, cy: 43, r: 2.9, delay: 0.65, dur: 2.15, ring: 'mid' },
  { cx: 68, cy: 66, r: 2.2, delay: 1.0, dur: 1.95, ring: 'mid' },
  { cx: 46, cy: 74, r: 2.6, delay: 0.45, dur: 2.25, ring: 'mid' },
  { cx: 27, cy: 61, r: 2.3, delay: 0.85, dur: 1.9, ring: 'mid' },
  { cx: 28, cy: 38, r: 2.7, delay: 0.1, dur: 2.1, ring: 'mid' },
  { cx: 42, cy: 27, r: 1.9, delay: 0.55, dur: 1.8, ring: 'mid' },

  // 内核（5 颗，半径 ~8–14）
  { cx: 49, cy: 40, r: 3.1, delay: 0.3, dur: 1.75, ring: 'inner' },
  { cx: 60, cy: 49, r: 2.3, delay: 0.75, dur: 2.0, ring: 'inner' },
  { cx: 53, cy: 60, r: 2.6, delay: 0.15, dur: 1.9, ring: 'inner' },
  { cx: 40, cy: 55, r: 2.1, delay: 0.6, dur: 1.85, ring: 'inner' },
  { cx: 42, cy: 45, r: 2.5, delay: 0.95, dur: 2.1, ring: 'inner' }
]

export function ParticleLoader({
  size = 52,
  label,
  fullHeight = false,
  className = ''
}: ParticleLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || '正在加载'}
      className={`particle-loader-wrap ${fullHeight ? 'min-h-[240px] w-full' : ''} ${className}`}
    >
      <div
        className="particle-loader"
        style={{ width: size, height: size } as CSSProperties}
      >
        <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <filter id="particle-soft-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g className="particle-ring-outer" filter="url(#particle-soft-glow)">
            {PARTICLES.filter((p) => p.ring === 'outer').map((p, idx) => (
              <circle
                key={`o-${idx}`}
                cx={p.cx}
                cy={p.cy}
                r={p.r}
                className="particle-dot"
                style={
                  {
                    animationDelay: `${p.delay}s`,
                    animationDuration: `${p.dur}s`
                  } as CSSProperties
                }
              />
            ))}
          </g>

          <g className="particle-ring-mid" filter="url(#particle-soft-glow)">
            {PARTICLES.filter((p) => p.ring === 'mid').map((p, idx) => (
              <circle
                key={`m-${idx}`}
                cx={p.cx}
                cy={p.cy}
                r={p.r}
                className="particle-dot"
                style={
                  {
                    animationDelay: `${p.delay}s`,
                    animationDuration: `${p.dur}s`
                  } as CSSProperties
                }
              />
            ))}
          </g>

          <g className="particle-ring-inner" filter="url(#particle-soft-glow)">
            {PARTICLES.filter((p) => p.ring === 'inner').map((p, idx) => (
              <circle
                key={`i-${idx}`}
                cx={p.cx}
                cy={p.cy}
                r={p.r}
                className="particle-dot"
                style={
                  {
                    animationDelay: `${p.delay}s`,
                    animationDuration: `${p.dur}s`
                  } as CSSProperties
                }
              />
            ))}
          </g>
        </svg>
      </div>
      {label ? <span className="particle-loader-label">{label}</span> : null}
    </div>
  )
}

export default ParticleLoader

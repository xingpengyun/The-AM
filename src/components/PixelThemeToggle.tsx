import { useEffect, useRef, useState, type CSSProperties } from 'react'
import './PixelThemeToggle.css'

interface PixelPoint {
  sx: number
  sy: number
  mx: number
  my: number
  dx: number
  dy: number
  delay: number
  dimMoon?: boolean
}

/* 13×13 点阵：41 颗像素一一对应（太阳 ↔ 弯月+星点），切换时先破碎飞散再重组 */
const SUN_COORDS: [number, number][] = [
  /* 太阳中心圆盘（21） */
  [5, 4], [6, 4], [7, 4],
  [4, 5], [5, 5], [6, 5], [7, 5], [8, 5],
  [4, 6], [5, 6], [6, 6], [7, 6], [8, 6],
  [4, 7], [5, 7], [6, 7], [7, 7], [8, 7],
  [5, 8], [6, 8], [7, 8],
  /* 四正方向光芒（12） */
  [6, 0], [6, 1], [6, 2],
  [6, 10], [6, 11], [6, 12],
  [0, 6], [1, 6], [2, 6],
  [10, 6], [11, 6], [12, 6],
  /* 四斜角光芒（8） */
  [2, 2], [3, 3],
  [10, 2], [9, 3],
  [2, 10], [3, 9],
  [10, 10], [9, 9]
]

const MOON_COORDS: [number, number, boolean?][] = [
  /* 弯月主体亮像素（33） */
  [4, 2], [5, 2], [6, 2],
  [3, 3], [4, 3], [5, 3],
  [2, 4], [3, 4], [4, 4],
  [2, 5], [3, 5], [4, 5],
  [2, 6], [3, 6], [4, 6],
  [2, 7], [3, 7], [4, 7], [5, 7],
  [2, 8], [3, 8], [4, 8], [5, 8], [6, 8],
  [3, 9], [4, 9], [5, 9], [6, 9], [7, 9], [8, 9],
  [4, 10], [5, 10], [6, 10], [7, 10],
  /* 暗面微弱点阵纹理（2） */
  [7, 5, true], [8, 6, true],
  /* 右上星点（5） */
  [10, 1], [10, 2], [10, 3], [9, 2], [11, 2]
]

const PIXELS: PixelPoint[] = SUN_COORDS.map(([sx, sy], i) => {
  const [mx, my, dimMoon] = MOON_COORDS[i]
  const angle = ((i * 137.5) % 360) * (Math.PI / 180)
  const radius = 3.2 + (i % 4) * 1.15
  return {
    sx,
    sy,
    mx,
    my,
    dx: Number((Math.cos(angle) * radius).toFixed(2)),
    dy: Number((Math.sin(angle) * radius).toFixed(2)),
    delay: (i % 6) * 16,
    dimMoon
  }
})

export interface PixelThemeToggleProps {
  theme: 'light' | 'dark'
  onToggle: () => void
}

export default function PixelThemeToggle({ theme, onToggle }: PixelThemeToggleProps) {
  const isDark = theme === 'dark'
  const [shattering, setShattering] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  function handleClick(): void {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    setShattering(true)
    onToggle()
    timerRef.current = window.setTimeout(() => {
      setShattering(false)
      timerRef.current = null
    }, 220)
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
      className={`px-theme-toggle${isDark ? ' is-dark' : ' is-light'}${
        shattering ? ' is-shattering' : ''
      }`}
      onClick={handleClick}
    >
      {/* 外轨道流光束：切换晚上时沿左弯角亮起纯白冷光流光，切换白天时沿右上角亮起暖黄流光 */}
      <svg
        key={theme}
        className="px-theme-track-beam"
        viewBox="0 0 64 34"
        fill="none"
        aria-hidden="true"
      >
        <rect
          className="px-beam-glow"
          x="1"
          y="1"
          width="62"
          height="32"
          rx="12"
          pathLength={100}
        />
        <rect
          className="px-beam-core"
          x="1"
          y="1"
          width="62"
          height="32"
          rx="12"
          pathLength={100}
        />
      </svg>

      <span className="px-theme-thumb" aria-hidden="true">
        {/* 13×13 像素粒子矩阵：点击时先破碎飞散再聚合成太阳/弯月 */}
        <svg className="px-theme-matrix" viewBox="-4 -4 21 21" fill="none">
          {PIXELS.map((p, idx) => {
            const tx = isDark ? p.mx : p.sx
            const ty = isDark ? p.my : p.sy
            const style = {
              '--tx': `${tx}px`,
              '--ty': `${ty}px`,
              '--sx': `${tx + p.dx}px`,
              '--sy': `${ty + p.dy}px`,
              '--delay': `${p.delay}ms`
            } as CSSProperties

            return (
              <rect
                key={idx}
                className={`px-dot${isDark && p.dimMoon ? ' is-dim' : ''}`}
                x={0}
                y={0}
                width={0.86}
                height={0.86}
                rx={0.14}
                style={style}
              />
            )
          })}
        </svg>
      </span>
    </button>
  )
}

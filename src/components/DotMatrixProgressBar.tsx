import { useLayoutEffect, useRef } from 'react'
import { hashGrid } from '@/lib/pixel-sparkle'

export interface DotMatrixProgressBarProps {
  /** 进度百分比 0..100 */
  percent: number
  /** 高度（px），默认 20 */
  height?: number
  className?: string
}

/**
 * 点阵波纹进度条（参考 bun install / vibrant.design 风格）：
 * 左侧已达比例区域呈现玫瑰粉/洋红干涉波纹点阵与亮前沿线，右侧未达区域呈现微弱底点与随机闪烁星点。
 */
export default function DotMatrixProgressBar({
  percent,
  height = 20,
  className = ''
}: DotMatrixProgressBarProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const clamped = Math.max(0, Math.min(100, percent))

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = wrap.clientWidth || 240
    let h = height
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      w = Math.max(40, wrap.clientWidth || 240)
      h = height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    resize()

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(wrap)

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const step = 3
    const dotSize = 1.6
    let rafId = 0
    const start = performance.now()

    const renderFrame = (now: number) => {
      const t = (now - start) / 1000
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
      const fillX = (w * clamped) / 100

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const cols = Math.floor((w - 6) / step)
      const rows = Math.floor((h - 4) / step)
      const offsetX = (w - cols * step) / 2
      const offsetY = (h - rows * step) / 2

      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * step
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * step
          const seed = hashGrid(c, r)

          if (x <= fillX && clamped > 0) {
            // 干涉波纹亮度调制
            const wave1 = Math.sin(c * 0.24 - t * 3.4 + r * 0.35)
            const wave2 = Math.cos(c * 0.16 + t * 2.2 - r * 0.55)
            const pattern = 0.5 + 0.5 * (wave1 * 0.55 + wave2 * 0.45)
            const edgeBoost = fillX - x < 6 ? 0.32 : 0
            const alpha = Math.min(1, 0.24 + pattern * 0.68 + edgeBoost)

            ctx.globalAlpha = alpha
            ctx.fillStyle =
              seed > 0.85
                ? isDark
                  ? '#fbcfe8'
                  : '#db2777'
                : pattern > 0.62
                  ? '#f472b6'
                  : '#ec4899'
            ctx.fillRect(x, y, dotSize, dotSize)
          } else {
            // 未填充区域：微弱底点 + 偶发闪烁星点
            const sparkle = Math.sin(t * 4.2 + seed * 42) > 0.965
            if (sparkle) {
              ctx.globalAlpha = isDark ? 0.85 : 0.72
              ctx.fillStyle = isDark ? '#f9a8d4' : '#ec4899'
            } else {
              ctx.globalAlpha = isDark ? 0.16 : 0.2
              ctx.fillStyle = isDark ? '#94a3b8' : '#64748b'
            }
            ctx.fillRect(x, y, dotSize, dotSize)
          }
        }
      }

      // 进度前沿亮线
      if (clamped > 0 && clamped < 100) {
        ctx.globalAlpha = 0.9
        ctx.fillStyle = '#f472b6'
        ctx.fillRect(Math.max(2, fillX - 1), 2, 1.5, h - 4)
      }

      ctx.globalAlpha = 1
      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame(start)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      ro?.disconnect()
    }
  }, [clamped, height])

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className={`relative w-full overflow-hidden rounded-[7px] border border-[var(--line-soft)] bg-[#0f1117]/95 dark:bg-[#0b0d13] ${className}`}
      style={{ height: `${height}px` }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}

import { useLayoutEffect, useRef, useState } from 'react'
import { hashGrid } from '@/lib/pixel-sparkle'

interface ConnectorSegment {
  x: number
  y0: number
  y1: number
  path: string
}

interface TrackGeometry {
  w: number
  h: number
  segments: ConnectorSegment[]
}

/**
 * 时间线连接线点阵波纹流光叠加层（参考 bun install / vibrant.design 风格）：
 * 在卡片间的竖向连接线上渲染细密玫瑰粉/洋红点阵干涉波纹与闪烁星点。
 */
export default function FlowTrackBeamOverlay({ depsKey }: { depsKey: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [geom, setGeom] = useState<TrackGeometry | null>(null)

  useLayoutEffect(() => {
    const svg = svgRef.current
    const track = svg?.parentElement
    if (!track) return

    const measure = () => {
      const trackRect = track.getBoundingClientRect()
      if (trackRect.width <= 0 || trackRect.height <= 0) return

      const nodes = Array.from(track.querySelectorAll<HTMLElement>('.min-single-pod'))
      if (nodes.length < 2) {
        setGeom(null)
        return
      }

      const pad = 0.75
      const segments: ConnectorSegment[] = []

      nodes.forEach((el, idx) => {
        if (idx === 0) return
        const rect = el.getBoundingClientRect()
        const y1 = rect.top - trackRect.top + pad
        const cx = rect.left - trackRect.left + rect.width / 2

        const prevEl = nodes[idx - 1]
        const prevGroup = prevEl?.closest('.min-stage-group')
        const branchEl = prevGroup?.querySelector<HTMLElement>('.min-child-pod')

        let y0 = 0
        let startX = cx
        if (branchEl) {
          const branchRect = branchEl.getBoundingClientRect()
          y0 = branchRect.bottom - trackRect.top - pad
        } else {
          const prevRect = prevEl.getBoundingClientRect()
          startX = prevRect.left - trackRect.left + prevRect.width / 2
          y0 = prevRect.bottom - trackRect.top - pad
        }

        const midX = (startX + cx) / 2
        segments.push({
          x: midX,
          y0,
          y1,
          path: `M ${startX} ${y0} L ${cx} ${y1}`
        })
      })

      setGeom({
        w: Math.ceil(trackRect.width),
        h: Math.ceil(trackRect.height),
        segments
      })
    }

    measure()
    const raf = requestAnimationFrame(measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(track)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
    }
  }, [depsKey])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !geom) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(geom.w * dpr))
    canvas.height = Math.max(1, Math.round(geom.h * dpr))

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const step = 2.6
    const dotSize = 1.6
    const colOffsets = [-step, 0, step]
    let rafId = 0
    const start = performance.now()

    const renderFrame = (now: number) => {
      const t = (now - start) / 1000
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark'

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, geom.w, geom.h)

      for (let s = 0; s < geom.segments.length; s++) {
        const seg = geom.segments[s]!
        const len = Math.max(1, seg.y1 - seg.y0)
        const rows = Math.floor(len / step)
        // 自上而下依次推进的流光波前（0 -> 1 向下流动，带拖尾）
        const cycle = (((t * 0.9 - s * 0.24) % 1.5) + 1.5) % 1.5
        const pulseCenter = cycle - 0.25

        for (let r = 0; r <= rows; r++) {
          const y = seg.y0 + r * step
          const norm = rows > 0 ? r / rows : 0
          const delta = norm - pulseCenter
          const rawWave =
            delta > 0
              ? Math.max(0, 1 - delta / 0.18)
              : Math.max(0, 1 + delta / 0.52)
          const flow = rawWave * rawWave * (3 - 2 * rawWave)

          for (let ci = 0; ci < colOffsets.length; ci++) {
            const x = seg.x + colOffsets[ci]! - dotSize / 2
            const seed = hashGrid(ci + s * 7, r)
            const isCenter = ci === 1

            // 侧列仅在流光波峰经过时按伪随机密度散开，形成明显向下流动的粒子束
            if (!isCenter && flow < 0.18 + seed * 0.35) continue

            const sparkle = flow > 0.45 && Math.sin(t * 7.5 + seed * 37) > 0.72
            const baseAlpha = isCenter ? 0.14 : 0
            const alpha = sparkle
              ? 0.98
              : Math.min(1, baseAlpha + flow * (isCenter ? 0.86 : 0.78))

            if (alpha < 0.06) continue

            ctx.globalAlpha = alpha
            ctx.fillStyle = sparkle
              ? isDark
                ? '#fdf2f8'
                : '#be185d'
              : flow > 0.65
                ? '#f472b6'
                : flow > 0.3
                  ? '#ec4899'
                  : '#c084fc'
            ctx.fillRect(x, y, dotSize, dotSize)
          }
        }
      }

      ctx.globalAlpha = 1
      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame(start)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [geom])

  return (
    <>
      <svg
        ref={svgRef}
        className="min-track-beam-svg"
        viewBox={geom ? `0 0 ${geom.w} ${geom.h}` : '0 0 360 400'}
        width={geom?.w ?? 360}
        height={geom?.h ?? 400}
        fill="none"
        aria-hidden="true"
      >
        {geom
          ? geom.segments.map((seg, i) => (
              <path key={i} className="min-card-lead-track" d={seg.path} />
            ))
          : null}
      </svg>
      <canvas
        ref={canvasRef}
        className="min-track-beam-svg"
        style={{ width: geom?.w ?? 0, height: geom?.h ?? 0, zIndex: 4 }}
        aria-hidden="true"
      />
    </>
  )
}

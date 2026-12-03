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
        const phaseOffset = s * 0.7

        for (let r = 0; r <= rows; r++) {
          const y = seg.y0 + r * step
          for (let ci = 0; ci < colOffsets.length; ci++) {
            const x = seg.x + colOffsets[ci]! - dotSize / 2
            const seed = hashGrid(ci + s * 7, r)

            // 玫瑰粉/洋红干涉波纹沿连线向下流动
            const wave1 = Math.sin(r * 0.34 - t * 3.8 + phaseOffset + ci * 0.55)
            const wave2 = Math.cos(r * 0.21 + t * 2.3 - ci * 0.4)
            const pattern = 0.5 + 0.5 * (wave1 * 0.6 + wave2 * 0.4)

            // 中心列更亮更密，左右两列呈现波纹散落
            const isCenter = ci === 1
            const sparkle = Math.sin(t * 4.8 + seed * 37) > 0.94

            if (!isCenter && pattern < 0.34 && !sparkle) continue

            const alpha = sparkle
              ? 0.95
              : isCenter
                ? Math.min(1, 0.28 + pattern * 0.68)
                : Math.min(0.88, pattern * 0.78)

            ctx.globalAlpha = alpha
            ctx.fillStyle = sparkle
              ? isDark
                ? '#fdf2f8'
                : '#be185d'
              : pattern > 0.68
                ? '#f472b6'
                : pattern > 0.42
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

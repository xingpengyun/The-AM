import { useLayoutEffect, useRef, useState } from 'react'

interface TrackGeometry {
  w: number
  h: number
  connectors: string[]
}

/**
 * 时间线连接线流光叠加层：
 * 仅在卡片间的灰色连接线上呈现柔和的蓝色流光，不包裹卡片边框。
 */
export default function FlowTrackBeamOverlay({ depsKey }: { depsKey: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [geom, setGeom] = useState<TrackGeometry | null>(null)

  useLayoutEffect(() => {
    const svg = svgRef.current
    const track = svg?.parentElement
    if (!track) return

    const measure = () => {
      const trackRect = track.getBoundingClientRect()
      if (trackRect.width <= 0 || trackRect.height <= 0) return

      const nodes = Array.from(
        track.querySelectorAll<HTMLElement>('.min-single-pod')
      )
      if (nodes.length < 2) {
        setGeom(null)
        return
      }

      const pad = 0.75
      const connectors: string[] = []

      nodes.forEach((el, idx) => {
        if (idx === 0) return
        const rect = el.getBoundingClientRect()
        const y0 = rect.top - trackRect.top + pad
        const cx = rect.left - trackRect.left + rect.width / 2

        const prevEl = nodes[idx - 1]
        const prevGroup = prevEl?.closest('.min-stage-group')
        const branchEl = prevGroup?.querySelector<HTMLElement>('.min-child-pod')

        if (branchEl) {
          const branchRect = branchEl.getBoundingClientRect()
          const branchBottom = branchRect.bottom - trackRect.top - pad
          connectors.push(`M ${cx} ${branchBottom} L ${cx} ${y0}`)
        } else {
          const prevRect = prevEl.getBoundingClientRect()
          const prevCx = prevRect.left - trackRect.left + prevRect.width / 2
          const prevBottom = prevRect.bottom - trackRect.top - pad
          connectors.push(`M ${prevCx} ${prevBottom} L ${cx} ${y0}`)
        }
      })

      setGeom({
        w: Math.ceil(trackRect.width),
        h: Math.ceil(trackRect.height),
        connectors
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

  return (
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
        ? geom.connectors.map((d, i) => (
            <g key={i}>
              <path className="min-card-lead-track" d={d} />
              <path
                className="min-track-beam-glow"
                d={d}
                pathLength={100}
                style={{ animationDelay: `${i * 0.45}s` }}
              />
            </g>
          ))
        : null}
    </svg>
  )
}

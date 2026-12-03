import { useLayoutEffect, useRef, useState } from 'react'

interface DockGeom {
  w: number
  h: number
  lines: string[]
  topChain: string
  bottomChain: string
}

/**
 * 顶部阶段切换栏一体化流光叠加层：
 * 使用原登录框的紫→青→浅青渐变平滑光束，自适应每个阶段按钮的实际宽度。
 */
export default function StageDockChainOverlay({ depsKey }: { depsKey: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [geom, setGeom] = useState<DockGeom | null>(null)

  useLayoutEffect(() => {
    const svg = svgRef.current
    const dock = svg?.parentElement
    if (!dock) return

    const measure = () => {
      const dockRect = dock.getBoundingClientRect()
      if (dockRect.width <= 0 || dockRect.height <= 0) return

      const nodes = Array.from(dock.querySelectorAll<HTMLElement>('.min-dock-circle'))
      if (nodes.length === 0) {
        setGeom(null)
        return
      }

      const pad = 0.75
      const r = 6.25
      const topSegs: string[] = []
      const bottomSegs: string[] = []
      const lines: string[] = []

      let prevRight = 0
      let midY = 19

      nodes.forEach((el, idx) => {
        const rect = el.getBoundingClientRect()
        const x0 = rect.left - dockRect.left + pad
        const x1 = rect.right - dockRect.left - pad
        const y0 = rect.top - dockRect.top + pad
        const y1 = rect.bottom - dockRect.top - pad
        midY = (y0 + y1) / 2

        if (idx === 0) {
          topSegs.push(`M ${x0} ${midY}`)
          bottomSegs.push(`M ${x0} ${midY}`)
        } else {
          lines.push(`M ${prevRight} ${midY} H ${x0}`)
          topSegs.push(`H ${x0}`)
          bottomSegs.push(`H ${x0}`)
        }

        topSegs.push(
          `V ${y0 + r} A ${r} ${r} 0 0 1 ${x0 + r} ${y0} H ${x1 - r} A ${r} ${r} 0 0 1 ${x1} ${y0 + r} V ${midY}`
        )
        bottomSegs.push(
          `V ${y1 - r} A ${r} ${r} 0 0 0 ${x0 + r} ${y1} H ${x1 - r} A ${r} ${r} 0 0 0 ${x1} ${y1 - r} V ${midY}`
        )
        prevRight = x1
      })

      setGeom({
        w: Math.ceil(dockRect.width),
        h: Math.ceil(dockRect.height),
        lines,
        topChain: topSegs.join(' '),
        bottomChain: bottomSegs.join(' ')
      })
    }

    measure()
    const raf = requestAnimationFrame(measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(dock)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
    }
  }, [depsKey])

  return (
    <svg
      ref={svgRef}
      className="min-dock-chain-svg"
      viewBox={geom ? `0 0 ${geom.w} ${geom.h}` : '0 0 320 46'}
      width={geom?.w ?? 320}
      height={geom?.h ?? 46}
      fill="none"
      aria-hidden="true"
    >
      {geom ? (
        <>
          <defs>
            <linearGradient id="stageBeamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7c3aed" />
              <stop offset="50%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#67e8f9" />
            </linearGradient>
          </defs>
          {geom.lines.map((d, i) => (
            <path key={i} className="min-dock-line-base" d={d} />
          ))}
          <path
            className="min-dock-chain-glow"
            stroke="url(#stageBeamGrad)"
            d={geom.topChain}
            pathLength={1000}
          />
          <path
            className="min-dock-chain-glow"
            stroke="url(#stageBeamGrad)"
            d={geom.bottomChain}
            pathLength={1000}
          />
        </>
      ) : null}
    </svg>
  )
}

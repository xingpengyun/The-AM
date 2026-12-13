import { useLayoutEffect, useRef, useState } from 'react'

interface DockGeom {
  w: number
  h: number
  lines: string[]
  connectorsChain: string
  topChain: string
  bottomChain: string
}

/**
 * 顶部阶段切换栏一体化流光叠加层：
 * 沿每个阶段卡片外围对称分叉（上下包绕），在右侧中间汇合后通过水平连线流向下一阶段。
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

      const outset = 3
      const r = 9
      const topSegs: string[] = []
      const bottomSegs: string[] = []
      const lines: string[] = []

      let prevRight = 0
      let midY = 19

      nodes.forEach((el, idx) => {
        const rect = el.getBoundingClientRect()
        const x0 = rect.left - dockRect.left - outset
        const x1 = rect.right - dockRect.left + outset
        const y0 = rect.top - dockRect.top - outset
        const y1 = rect.bottom - dockRect.top + outset
        midY = (y0 + y1) / 2

        if (idx > 0) {
          lines.push(`M ${prevRight} ${midY} H ${x0}`)
        }

        topSegs.push(
          `M ${x0} ${midY} V ${y0 + r} A ${r} ${r} 0 0 1 ${x0 + r} ${y0} H ${x1 - r} A ${r} ${r} 0 0 1 ${x1} ${y0 + r} V ${midY}`
        )
        bottomSegs.push(
          `M ${x0} ${midY} V ${y1 - r} A ${r} ${r} 0 0 0 ${x0 + r} ${y1} H ${x1 - r} A ${r} ${r} 0 0 0 ${x1} ${y1 - r} V ${midY}`
        )
        prevRight = x1
      })

      setGeom({
        w: Math.ceil(dockRect.width),
        h: Math.ceil(dockRect.height),
        lines,
        connectorsChain: lines.join(' '),
        topChain: topSegs.join(' '),
        bottomChain: bottomSegs.join(' '),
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

  const dur = geom ? `${Math.max(2.6, Math.min(6.0, (geom.w + 200) / 115)).toFixed(2)}s` : '3.8s'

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
          <defs key={geom.w}>
            <linearGradient
              id="stageBeamCometLight"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="150"
              y2="0"
              spreadMethod="pad"
            >
              <stop offset="0%" stopColor="#94A3B8" stopOpacity="0" />
              <stop offset="20%" stopColor="#94A3B8" stopOpacity="0.16" />
              <stop offset="48%" stopColor="#A78BFA" stopOpacity="0.48" />
              <stop offset="76%" stopColor="#8B5CF6" stopOpacity="0.88" />
              <stop offset="93%" stopColor="#7C3AED" stopOpacity="1" />
              <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                from="-160 0"
                to={`${geom.w + 40} 0`}
                dur={dur}
                repeatCount="indefinite"
              />
            </linearGradient>
            <linearGradient
              id="stageBeamCometDark"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="150"
              y2="0"
              spreadMethod="pad"
            >
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="20%" stopColor="#E2E8F0" stopOpacity="0.14" />
              <stop offset="48%" stopColor="#F1F5F9" stopOpacity="0.42" />
              <stop offset="76%" stopColor="#FFFFFF" stopOpacity="0.84" />
              <stop offset="93%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              <animateTransform
                attributeName="gradientTransform"
                type="translate"
                from="-160 0"
                to={`${geom.w + 40} 0`}
                dur={dur}
                repeatCount="indefinite"
              />
            </linearGradient>
          </defs>
          {geom.lines.map((d, i) => (
            <path key={i} className="min-dock-line-base" d={d} />
          ))}
          <g className="min-dock-chain-glow">
            {geom.connectorsChain ? <path d={geom.connectorsChain} /> : null}
            <path d={geom.topChain} />
            <path d={geom.bottomChain} />
          </g>
        </>
      ) : null}
    </svg>
  )
}

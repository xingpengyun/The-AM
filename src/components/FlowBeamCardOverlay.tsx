import { useLayoutEffect, useRef, useState } from 'react'

export interface FlowBeamCardOverlayProps {
  /** 动画相位延迟（秒），让多张卡片形成自上而下的流水波 */
  delaySec?: number
  /** 卡片圆角（px），与 CSS border-radius 保持一致 */
  radius?: number
  /** 上方传入连线的高度（px），与连线间距一致，使光束从连线无缝进入卡片边框 */
  incomingLineHeight?: number
}

/**
 * 节点与连线一体化流光叠加层：
 * 光束沿上方灰色连线进入卡片顶部中点，分左右两路包绕卡片圆角边框，并在底部中点汇聚消散。
 */
export default function FlowBeamCardOverlay({
  delaySec = 0,
  radius = 11,
  incomingLineHeight = 0
}: FlowBeamCardOverlayProps) {
  const hostRef = useRef<SVGSVGElement | null>(null)
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 360, h: 110 })

  useLayoutEffect(() => {
    const svg = hostRef.current
    const parent = svg?.parentElement
    if (!parent) return

    const update = () => {
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
      }
    }

    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])

  const { w, h } = size
  const lead = Math.max(0, incomingLineHeight)
  const totalH = h + lead
  const pad = 0.75
  const r = Math.min(radius, Math.max(4, (w - pad * 2) / 4), Math.max(4, (h - pad * 2) / 2))
  const cx = w / 2
  const left = pad
  const right = w - pad
  const top = lead + pad
  const bottom = lead + h - pad

  const leadSegment = lead > 0 ? `M ${cx} 0 V ${top}` : `M ${cx} ${top}`
  const leftPath = `${leadSegment} H ${left + r} A ${r} ${r} 0 0 0 ${left} ${top + r} V ${bottom - r} A ${r} ${r} 0 0 0 ${left + r} ${bottom} H ${cx}`
  const rightPath = `${leadSegment} H ${right - r} A ${r} ${r} 0 0 1 ${right} ${top + r} V ${bottom - r} A ${r} ${r} 0 0 1 ${right - r} ${bottom} H ${cx}`

  return (
    <svg
      ref={hostRef}
      className="min-card-beam-svg"
      viewBox={`0 0 ${w} ${totalH}`}
      width={w}
      height={totalH}
      style={{ top: lead > 0 ? `${-lead}px` : '0px', height: `${totalH}px` }}
      fill="none"
      aria-hidden="true"
    >
      {lead > 0 ? (
        <path className="min-card-lead-track" d={`M ${cx} 0 V ${top}`} />
      ) : null}
      <path
        className="min-card-beam-glow"
        d={leftPath}
        pathLength={100}
        style={{ animationDelay: `${delaySec}s` }}
      />
      <path
        className="min-card-beam-glow"
        d={rightPath}
        pathLength={100}
        style={{ animationDelay: `${delaySec}s` }}
      />
    </svg>
  )
}

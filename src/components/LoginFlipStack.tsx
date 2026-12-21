import { useEffect, useState } from 'react'

/* 14 片高密度渐变玻璃色片：围绕水平中轴持续向下翻折滚动，
   再现 PaceUI 标志性的窄幅双扇蝶翼 / 沙漏透视层次 */
const BLADE_GRADIENTS = [
  'linear-gradient(180deg, rgba(251, 191, 36, 0.78) 0%, rgba(245, 158, 11, 0.92) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.80) 0%, rgba(234, 88, 12, 0.90) 100%)',
  'linear-gradient(180deg, rgba(239, 68, 68, 0.74) 0%, rgba(217, 70, 239, 0.62) 100%)',
  'linear-gradient(180deg, rgba(129, 140, 248, 0.72) 0%, rgba(99, 102, 241, 0.88) 100%)',
  'linear-gradient(180deg, rgba(99, 102, 241, 0.78) 0%, rgba(124, 58, 237, 0.92) 100%)',
  'linear-gradient(180deg, rgba(79, 70, 229, 0.75) 0%, rgba(168, 85, 247, 0.92) 100%)',
  'linear-gradient(180deg, rgba(192, 132, 252, 0.82) 0%, rgba(236, 72, 153, 0.92) 100%)',
  'linear-gradient(180deg, rgba(244, 114, 182, 0.80) 0%, rgba(251, 191, 36, 0.92) 100%)',
  'linear-gradient(180deg, rgba(250, 204, 21, 0.82) 0%, rgba(249, 115, 22, 0.94) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.82) 0%, rgba(220, 38, 38, 0.82) 100%)',
  'linear-gradient(180deg, rgba(244, 63, 94, 0.74) 0%, rgba(168, 85, 247, 0.74) 100%)',
  'linear-gradient(180deg, rgba(96, 165, 250, 0.74) 0%, rgba(99, 102, 241, 0.86) 100%)',
  'linear-gradient(180deg, rgba(109, 40, 217, 0.76) 0%, rgba(59, 130, 246, 0.72) 100%)',
  'linear-gradient(180deg, rgba(245, 158, 11, 0.68) 0%, rgba(234, 88, 12, 0.74) 100%)'
] as const

const COUNT = BLADE_GRADIENTS.length

export default function LoginFlipStack() {
  const [phase, setPhase] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reduced) return

    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // 持续丝滑向下翻页滚动
      setPhase((p) => (p + dt * 0.55) % COUNT)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-y-0 left-0 z-0 hidden items-center justify-center overflow-hidden md:flex"
      style={{ width: 'var(--auth-split, 52%)' }}
    >
      <div
        className="relative"
        style={{
          width: '260px',
          height: '460px',
          perspective: '420px',
          perspectiveOrigin: '50% 50%'
        }}
      >
        {BLADE_GRADIENTS.map((bg, i) => {
          // norm ∈ [0, 1)：0 = 顶部最远端，0.5 = 水平中轴最前景，1 = 底部最远端
          let norm = (i - phase) % COUNT
          if (norm < 0) norm += COUNT
          const t = norm / COUNT

          // dist ∈ [-1, 1]：-1 顶部，0 正中，+1 底部
          const dist = t * 2 - 1
          const absDist = Math.abs(dist)

          // 双扇沙漏透视：越靠近中轴越宽且越向前突出，越远离中轴越窄且向后倾斜
          const widthScale = 0.62 + Math.pow(1 - absDist, 0.85) * 0.42
          const heightPx = 158
          const yPx = dist * 162
          const tiltDeg = dist < 0 ? -18 - absDist * 46 : 18 + absDist * 46
          const opacity = Math.max(0.08, Math.pow(1 - absDist, 0.55) * 0.86)
          const zIndex = Math.round((1 - absDist) * 100)

          // 外边缘略微收窄成锐利梯形，复刻镜头透视感
          const pinchPct = 6 + absDist * 10
          const clipPath =
            dist < 0
              ? `polygon(${pinchPct}% 100%, ${100 - pinchPct}% 100%, 100% 0%, 0% 0%)`
              : `polygon(0% 100%, 100% 100%, ${100 - pinchPct}% 0%, ${pinchPct}% 0%)`

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: `${Math.round(widthScale * 100)}%`,
                height: `${heightPx}px`,
                transform: `translate(-50%, ${yPx - heightPx / 2}px) rotateX(${tiltDeg.toFixed(1)}deg)`,
                transformOrigin: 'center center',
                background: bg,
                clipPath,
                opacity,
                zIndex,
                borderRadius: '1px',
                mixBlendMode: 'screen'
              }}
            />
          )
        })}
        {/* 中轴暗缝阴影线 */}
        <div
          style={{
            position: 'absolute',
            left: '6%',
            right: '6%',
            top: '50%',
            height: '4px',
            marginTop: '-2px',
            background:
              'linear-gradient(90deg, transparent 0%, rgba(10,10,10,0.95) 18%, rgba(10,10,10,0.95) 82%, transparent 100%)',
            filter: 'blur(1px)',
            zIndex: 120
          }}
        />
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'

const BLADES = [
  'linear-gradient(180deg, rgba(251, 191, 36, 0.72) 0%, rgba(249, 115, 22, 0.88) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.72) 0%, rgba(239, 68, 68, 0.84) 100%)',
  'linear-gradient(180deg, rgba(236, 72, 153, 0.68) 0%, rgba(168, 85, 247, 0.88) 100%)',
  'linear-gradient(180deg, rgba(99, 102, 241, 0.78) 0%, rgba(56, 189, 248, 0.82) 100%)',
  'linear-gradient(180deg, rgba(139, 92, 246, 0.82) 0%, rgba(232, 121, 249, 0.90) 100%)',
  'linear-gradient(180deg, rgba(245, 158, 11, 0.78) 0%, rgba(251, 191, 36, 0.92) 100%)',
  'linear-gradient(180deg, rgba(239, 68, 68, 0.72) 0%, rgba(244, 114, 182, 0.86) 100%)',
  'linear-gradient(180deg, rgba(59, 130, 246, 0.74) 0%, rgba(129, 140, 248, 0.88) 100%)'
] as const

const COUNT = BLADES.length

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
      // 持续平滑向下翻页滚动
      setPhase((p) => (p + dt * 0.42) % COUNT)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      style={{ perspective: '920px' }}
    >
      <div
        className="relative"
        style={{
          width: 'min(420px, 76vw)',
          height: 'min(360px, 56vh)',
          transformStyle: 'preserve-3d'
        }}
      >
        {BLADES.map((bg, i) => {
          // 将每张色片映射到 [-COUNT/2, COUNT/2) 区间，从上方平滑翻折滚动至下方
          let rel = (i - phase) % COUNT
          if (rel < -COUNT / 2) rel += COUNT
          if (rel >= COUNT / 2) rel -= COUNT

          const angleDeg = rel * 20 // 围绕水平中轴向下扇形翻折
          const depthRatio = Math.max(0, 1 - Math.abs(rel) / (COUNT / 2))
          const opacity = Math.pow(depthRatio, 0.82) * 0.88
          const scaleX = 0.84 + depthRatio * 0.22
          const zOffset = Math.round(depthRatio * 48)

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: '100%',
                height: '46%',
                marginLeft: '-50%',
                transformOrigin: 'center top',
                transform: `translateZ(${zOffset}px) rotateX(${angleDeg}deg) scaleX(${scaleX})`,
                background: bg,
                opacity,
                zIndex: Math.round(depthRatio * 100),
                borderRadius: '2px',
                boxShadow:
                  Math.abs(rel) < 0.7
                    ? '0 0 28px rgba(168, 85, 247, 0.35)'
                    : 'none',
                WebkitMaskImage:
                  'linear-gradient(90deg, transparent 0%, #000 10%, #000 90%, transparent 100%)',
                maskImage:
                  'linear-gradient(90deg, transparent 0%, #000 10%, #000 90%, transparent 100%)'
              }}
            />
          )
        })}
      </div>
    </div>
  )
}

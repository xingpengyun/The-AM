import { useEffect, useState } from 'react'

const BLADES = [
  'linear-gradient(180deg, rgba(251, 191, 36, 0.85) 0%, rgba(217, 119, 6, 0.55) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.88) 0%, rgba(194, 65, 12, 0.55) 100%)',
  'linear-gradient(180deg, rgba(239, 68, 68, 0.82) 0%, rgba(190, 24, 93, 0.55) 100%)',
  'linear-gradient(180deg, rgba(168, 85, 247, 0.88) 0%, rgba(99, 102, 241, 0.62) 100%)',
  'linear-gradient(180deg, rgba(99, 102, 241, 0.86) 0%, rgba(56, 189, 248, 0.55) 100%)',
  'linear-gradient(180deg, rgba(232, 121, 249, 0.90) 0%, rgba(124, 58, 237, 0.60) 100%)',
  'linear-gradient(180deg, rgba(245, 158, 11, 0.90) 0%, rgba(234, 88, 12, 0.58) 100%)',
  'linear-gradient(180deg, rgba(129, 140, 248, 0.84) 0%, rgba(67, 56, 202, 0.52) 100%)'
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
      // 持续平滑向下翻页滚动（类似 3D 翻页钟 / Rolodex 扇形书页）
      setPhase((p) => (p + dt * 0.45) % COUNT)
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
          width: 'min(420px, 72vw)',
          height: 'min(520px, 78vh)',
          perspective: '520px',
          perspectiveOrigin: '50% 50%'
        }}
      >
        {BLADES.map((bg, i) => {
          // norm ∈ [0, COUNT)：0 → COUNT/2 在上半扇区向下翻折到水平中轴，COUNT/2 → COUNT 在下半扇区继续向下展开
          let norm = (i - phase) % COUNT
          if (norm < 0) norm += COUNT
          const t = norm / COUNT // [0, 1)

          // t=0 在正上方 (-172°)，t=0.5 经过水平中轴向镜头翻过 (-90°→+90°)，t=1 在正下方 (-8°)
          // 采用真实翻页书本的上下对称扇形角度：0° = 向下垂直，-180° = 向上垂直
          const angleDeg = -168 + t * 156
          const rad = (angleDeg * Math.PI) / 180
          const ySpread = Math.sin(rad + Math.PI / 2)
          const depth = Math.max(0, 1 - Math.abs(t - 0.5) * 1.9)
          const opacity = Math.max(0.14, 0.24 + depth * 0.68)
          const translateZ = Math.round(depth * 90 - 40)

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '50%',
                width: '100%',
                height: '44%',
                marginLeft: '-50%',
                transformOrigin: 'center bottom',
                transform: `translate3d(0, ${Math.round(ySpread * 6)}px, ${translateZ}px) rotateX(${angleDeg}deg)`,
                background: bg,
                opacity,
                borderRadius: '1px',
                boxShadow:
                  Math.abs(t - 0.5) < 0.08
                    ? '0 0 36px rgba(192, 132, 252, 0.48)'
                    : 'none',
                backfaceVisibility: 'visible'
              }}
            />
          )
        })}
        {/* 中轴暗缝阴影线，增强真实书脊折页层次 */}
        <div
          style={{
            position: 'absolute',
            left: '4%',
            right: '4%',
            top: '50%',
            height: '2px',
            marginTop: '-1px',
            background: 'linear-gradient(90deg, transparent, rgba(0,0,0,0.92), transparent)',
            zIndex: 50
          }}
        />
      </div>
    </div>
  )
}

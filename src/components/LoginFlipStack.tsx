import { useEffect, useState } from 'react'

/* 16 片纯物理 CSS 3D 翻页色片（无 mixBlendMode 过曝，无 clip-path 伪造）：
   以水平中轴为书脊，rotateX 从 12°（上方）连续翻折经 90°（水平最宽）滚动至 168°（下方），
   由真实透视 perspective(420px) 自然产生 Image 2 同款锐利梯形扇叶层次 */
const BLADE_GRADIENTS = [
  'linear-gradient(180deg, rgba(251, 191, 36, 0.94) 0%, rgba(245, 158, 11, 0.65) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.95) 0%, rgba(234, 88, 12, 0.68) 100%)',
  'linear-gradient(180deg, rgba(239, 68, 68, 0.92) 0%, rgba(220, 38, 38, 0.62) 100%)',
  'linear-gradient(180deg, rgba(96, 165, 250, 0.92) 0%, rgba(99, 102, 241, 0.72) 100%)',
  'linear-gradient(180deg, rgba(124, 58, 237, 0.94) 0%, rgba(79, 70, 229, 0.68) 100%)',
  'linear-gradient(180deg, rgba(217, 70, 239, 0.95) 0%, rgba(139, 92, 246, 0.72) 100%)',
  'linear-gradient(180deg, rgba(244, 114, 182, 0.94) 0%, rgba(192, 132, 252, 0.68) 100%)',
  'linear-gradient(180deg, rgba(251, 191, 36, 0.94) 0%, rgba(249, 115, 22, 0.70) 100%)',
  'linear-gradient(180deg, rgba(249, 115, 22, 0.94) 0%, rgba(239, 68, 68, 0.68) 100%)',
  'linear-gradient(180deg, rgba(244, 63, 94, 0.90) 0%, rgba(168, 85, 247, 0.64) 100%)',
  'linear-gradient(180deg, rgba(99, 102, 241, 0.92) 0%, rgba(56, 189, 248, 0.66) 100%)',
  'linear-gradient(180deg, rgba(168, 85, 247, 0.94) 0%, rgba(236, 72, 153, 0.68) 100%)',
  'linear-gradient(180deg, rgba(250, 204, 21, 0.92) 0%, rgba(234, 88, 12, 0.66) 100%)',
  'linear-gradient(180deg, rgba(234, 88, 12, 0.92) 0%, rgba(190, 24, 93, 0.62) 100%)',
  'linear-gradient(180deg, rgba(129, 140, 248, 0.92) 0%, rgba(67, 56, 202, 0.64) 100%)',
  'linear-gradient(180deg, rgba(192, 132, 252, 0.92) 0%, rgba(99, 102, 241, 0.64) 100%)'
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
      // 舒缓优雅的翻页节奏（约 16s 完整一轮 16 页）
      setPhase((p) => (p + dt * 0.22) % COUNT)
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
          // t ∈ [0, 1)：从顶部 0 向下滚动至底部 1
          let norm = (i + phase) % COUNT
          if (norm < 0) norm += COUNT
          const t = norm / COUNT

          // 12° (正上方扇叶) → 90° (水平中轴最前景) → 168° (正下方扇叶)
          const angleDeg = 12 + t * 156
          // 两端淡入淡出，避免硬跳变
          const edgeFade = Math.min(1, t * 5.2, (1 - t) * 5.2)
          const opacity = edgeFade * 0.88
          // 靠近 90° 水平中轴的叶片处于最上层
          const zIndex = Math.round((1 - Math.abs(t - 0.5) * 2) * 100)

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: '50%',
                bottom: '50%',
                width: '100%',
                height: '198px',
                marginLeft: '-50%',
                transformOrigin: 'center bottom',
                transform: `rotateX(${angleDeg.toFixed(2)}deg)`,
                background: bg,
                opacity,
                zIndex,
                backfaceVisibility: 'visible',
                // 书脊处压暗阴影，增强前后翻页立体遮挡层次
                boxShadow: 'inset 0 -36px 40px -18px rgba(10, 10, 12, 0.72)'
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
            height: '6px',
            marginTop: '-3px',
            background:
              'linear-gradient(90deg, transparent 0%, rgba(14,14,14,0.92) 16%, rgba(14,14,14,0.92) 84%, transparent 100%)',
            filter: 'blur(2px)',
            zIndex: 120
          }}
        />
      </div>
    </div>
  )
}

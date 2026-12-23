import { useMemo, type CSSProperties } from 'react'

interface Flake {
  id: number
  left: string
  size: number
  duration: number
  delay: number
  drift: number
  opacity: number
  spark: boolean
}

/* 固定伪随机种子，避免每次渲染闪烁跳动 */
function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

export default function DeptSnowDrift() {
  const flakes = useMemo<Flake[]>(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const r1 = seeded(i + 1)
      const r2 = seeded(i + 41)
      const r3 = seeded(i + 97)
      const r4 = seeded(i + 151)
      const r5 = seeded(i + 211)
      return {
        id: i,
        /* 仅分布在右侧 48%–98%，左侧保持完全干净 */
        left: `${(48 + r1 * 50).toFixed(2)}%`,
        size: Number((2.2 + r2 * 2.8).toFixed(1)),
        duration: Number((5.2 + r3 * 4.2).toFixed(2)),
        delay: Number((-r4 * 8.5).toFixed(2)),
        drift: Number(((r5 - 0.5) * 20).toFixed(1)),
        opacity: Number((0.45 + r2 * 0.4).toFixed(2)),
        spark: i % 4 === 0
      }
    })
  }, [])

  return (
    <div className="min-dept-snow" aria-hidden="true">
      <div className="min-dept-snow-sky">
        {flakes.map((f) => (
          <span
            key={f.id}
            className={`min-dept-flake${f.spark ? ' is-spark' : ''}`}
            style={
              {
                left: f.left,
                width: `${f.size}px`,
                height: `${f.size}px`,
                opacity: f.opacity,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
                '--snow-drift': `${f.drift}px`
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* 仅在右侧贴底线生长的柔软积雪轮廓（左侧自然收尖消失，零 mask 开销） */}
      <svg
        className="min-dept-snow-bank"
        viewBox="0 0 800 14"
        preserveAspectRatio="none"
        focusable="false"
      >
        <path d="M0,14 C80,14 140,12 220,9.5 C310,6.5 390,9.5 480,7.5 C570,5.5 660,8.5 735,6.5 C770,5.5 790,7.5 800,9 L800,14 Z" />
      </svg>
    </div>
  )
}

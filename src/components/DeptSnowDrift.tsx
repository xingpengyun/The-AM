import { useMemo, type CSSProperties } from 'react'
import { useTheme } from '@/lib/theme'

type FestiveKind = 'blossom' | 'petal' | 'lantern' | 'gold-star' | 'gold-dust'
type SnowKind = 'fern' | 'plate' | 'ornate' | 'star' | 'dust'

interface DriftItem {
  id: number
  left: string
  size: number
  duration: number
  delay: number
  drift: number
  opacity: number
  kind: FestiveKind | SnowKind
}

/* 固定伪随机种子，避免每次渲染闪烁跳动 */
function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

const ANGLES = [0, 60, 120, 180, 240, 300]

/* ── 深色模式：白色精细冰晶雪花 ── */
function FernDendriteFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="18" x2="18" y2="1.6" strokeWidth="0.95" />
          <polyline points="15.8,13.6 18,14.8 20.2,13.6" strokeWidth="0.7" />
          <polyline points="13.4,10.2 18,12.5 22.6,10.2" strokeWidth="0.75" />
          <polyline points="14.2,7.3 18,9.4 21.8,7.3" strokeWidth="0.7" />
          <polyline points="15.3,4.6 18,6.3 20.7,4.6" strokeWidth="0.65" />
          <line x1="15.2" y1="11.1" x2="14.4" y2="9.3" strokeWidth="0.55" />
          <line x1="20.8" y1="11.1" x2="21.6" y2="9.3" strokeWidth="0.55" />
        </g>
      ))}
      <circle cx="18" cy="18" r="1.4" strokeWidth="0.8" />
    </svg>
  )
}

function SectoredPlateFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="18,13.8 21.6,15.9 21.6,20.1 18,22.2 14.4,20.1 14.4,15.9" strokeWidth="0.8" />
      <polygon points="18,15.6 20.1,16.8 20.1,19.2 18,20.4 15.9,19.2 15.9,16.8" strokeWidth="0.6" />
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="13.8" x2="18" y2="2.2" strokeWidth="0.9" />
          <polygon points="18,5.4 20.4,8.6 18,11.6 15.6,8.6" strokeWidth="0.72" />
          <polyline points="14.8,4.6 18,6.6 21.2,4.6" strokeWidth="0.65" />
          <circle cx="18" cy="2.1" r="0.65" fill="currentColor" stroke="none" />
        </g>
      ))}
    </svg>
  )
}

function OrnateFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="18" x2="18" y2="2.4" strokeWidth="0.9" />
          <path d="M18 13.5 L14.5 11 L14.5 7.6 L18 5.4 L21.5 7.6 L21.5 11 Z" strokeWidth="0.7" />
          <line x1="14.5" y1="9.3" x2="12.2" y2="8.2" strokeWidth="0.65" />
          <line x1="21.5" y1="9.3" x2="23.8" y2="8.2" strokeWidth="0.65" />
          <polyline points="15.8,3.6 18,5.2 20.2,3.6" strokeWidth="0.7" />
        </g>
      ))}
      <circle cx="18" cy="18" r="2.2" strokeWidth="0.75" />
    </svg>
  )
}

function StarFlakeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round">
      {[0, 60, 120].map((deg) => (
        <line key={deg} x1="12" y1="2.5" x2="12" y2="21.5" transform={`rotate(${deg} 12 12)`} />
      ))}
      {ANGLES.map((deg) => (
        <polyline
          key={deg}
          points="9.6,5.8 12,7.6 14.4,5.8"
          strokeWidth="0.85"
          transform={`rotate(${deg} 12 12)`}
        />
      ))}
    </svg>
  )
}

function GoldStarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none">
      <path
        d="M12 2.5C12.8 8.2 15.8 11.2 21.5 12C15.8 12.8 12.8 15.8 12 21.5C11.2 15.8 8.2 12.8 2.5 12C8.2 11.2 11.2 8.2 12 2.5Z"
        fill="#e5b34c"
      />
    </svg>
  )
}

/** 冉冉升起的暖金红孔明灯（万家灯火款，自带柔和内光晕） */
function RisingLanternIcon() {
  return (
    <svg viewBox="0 0 28 32" fill="none">
      <ellipse cx="14" cy="14" rx="11" ry="11" fill="#f7a842" fillOpacity="0.18" />
      <path
        d="M7.2 7.2Q14 2.6 20.8 7.2L18.4 22.8Q14 25.2 9.6 22.8Z"
        fill="#e0432c"
      />
      <path
        d="M9.8 8.4Q14 5.2 18.2 8.4L16.8 22.2Q14 23.6 11.2 22.2Z"
        fill="#f28c38"
        fillOpacity="0.65"
      />
      <ellipse cx="14" cy="21" rx="3.4" ry="2.2" fill="#fff0b3" />
      <ellipse cx="14" cy="21.5" rx="1.6" ry="1.1" fill="#ffffff" />
      <line x1="14" y1="24.2" x2="14" y2="29.5" stroke="#d99b32" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  )
}

export default function DeptSnowDrift() {
  const theme = useTheme()
  const isDark = theme === 'dark'

  const items = useMemo<DriftItem[]>(() => {
    if (isDark) {
      // 深色模式：参考真实细雪质感——大量极细针尖雪尘 + 少量微型雪花 + 仅 4 片精致小冰晶
      return Array.from({ length: 110 }, (_, i) => {
        const r1 = seeded(i + 1)
        const r2 = seeded(i + 41)
        const r3 = seeded(i + 97)
        const r4 = seeded(i + 151)
        const r5 = seeded(i + 211)
        const kind: SnowKind =
          i < 2
            ? 'fern'
            : i < 4
              ? 'plate'
              : i < 18
                ? 'star'
                : 'dust'
        const isHero = kind === 'fern' || kind === 'plate'
        const size = isHero
          ? Number((10.5 + r2 * 3.5).toFixed(1)) // 10.5–14px，纤巧不厚重
          : kind === 'star'
            ? Number((4 + r2 * 3).toFixed(1)) // 4–7px，微型雪晶
            : Number((0.8 + Math.pow(r2, 1.4) * 1.5).toFixed(1)) // 0.8–2.3px，星星点点细雪
        const bias = Math.pow(r1, 0.78)
        const leftPct = isHero ? 26 + bias * 70 : 6 + bias * 92
        return {
          id: i,
          left: `${leftPct.toFixed(2)}%`,
          size,
          duration: Number(
            (isHero ? 7.5 + r3 * 4.5 : kind === 'star' ? 5.8 + r3 * 4.2 : 4.2 + r3 * 5.2).toFixed(2)
          ),
          delay: Number((-r4 * 12).toFixed(2)),
          drift: Number(((r5 - 0.5) * 24).toFixed(1)),
          opacity: Number(
            (isHero ? 0.65 + r2 * 0.25 : kind === 'star' ? 0.42 + r2 * 0.34 : 0.28 + r2 * 0.56).toFixed(2)
          ),
          kind
        }
      })
    }

    // 浅色模式：多景深冉冉升起的红金天灯 + 暖金星火（万家灯火感）
    return Array.from({ length: 42 }, (_, i) => {
      const r1 = seeded(i + 3)
      const r2 = seeded(i + 43)
      const r3 = seeded(i + 103)
      const r4 = seeded(i + 157)
      const r5 = seeded(i + 227)
      const kind: FestiveKind =
        i < 16 ? 'lantern' : i < 24 ? 'gold-star' : 'gold-dust'
      const size =
        kind === 'lantern'
          ? Number((10 + Math.pow(r2, 1.2) * 14).toFixed(1))
          : kind === 'gold-star'
            ? Number((6 + r2 * 3.5).toFixed(1))
            : Number((2 + r2 * 2.2).toFixed(1))
      // 右侧更密、自然向左侧舒展，避免遮挡部门大标题
      const leftPct = kind === 'lantern' ? 22 + Math.pow(r1, 0.72) * 76 : 16 + Math.pow(r1, 0.78) * 82
      return {
        id: i,
        left: `${leftPct.toFixed(2)}%`,
        size,
        duration: Number(
          (kind === 'lantern' ? 8 + r3 * 7 : kind === 'gold-star' ? 6.5 + r3 * 4.5 : 5.5 + r3 * 5).toFixed(2)
        ),
        delay: Number((-r4 * 14).toFixed(2)),
        drift: Number(((r5 - 0.5) * 24).toFixed(1)),
        opacity: Number(
          (kind === 'lantern' ? 0.55 + r2 * 0.42 : 0.45 + r2 * 0.42).toFixed(2)
        ),
        kind
      }
    })
  }, [isDark])

  if (!isDark) {
    return (
      <div className="min-dept-snow" aria-hidden="true">
        <div className="min-dept-snow-sky">
          {items.map((f) => (
            <span
              key={`rise-${f.id}`}
              className={`min-dept-lantern-rise${
                f.kind === 'gold-dust'
                  ? ' is-dust'
                  : f.kind === 'gold-star'
                    ? ' is-star'
                    : ''
              }`}
              style={
                {
                  left: f.left,
                  width: `${f.size}px`,
                  height: `${f.kind === 'lantern' ? Math.round(f.size * 1.14) : f.size}px`,
                  opacity: f.opacity,
                  animationDuration: `${f.duration}s`,
                  animationDelay: `${f.delay}s`,
                  '--snow-drift': `${f.drift}px`
                } as CSSProperties
              }
            >
              {f.kind === 'lantern' ? (
                <RisingLanternIcon />
              ) : f.kind === 'gold-star' ? (
                <GoldStarIcon />
              ) : null}
            </span>
          ))}
        </div>
        <svg className="min-dept-snow-bank" viewBox="0 0 600 18" preserveAspectRatio="none">
          <path d="M0 18 C120 15 240 6 360 11 C460 15 540 5 600 9 L600 18 Z" />
        </svg>
      </div>
    )
  }

  return (
    <div className="min-dept-snow" aria-hidden="true">
      <div className="min-dept-snow-sky">
        {items.map((f) => {
          const cls =
            f.kind === 'dust' || f.kind === 'gold-dust'
              ? ' is-dust'
              : f.kind === 'star' || f.kind === 'gold-star'
                ? ' is-star'
                : ' is-crystal'
          return (
            <span
              key={`${isDark ? 'snow' : 'cny'}-${f.id}`}
              className={`min-dept-flake${cls}`}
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
            >
              {f.kind === 'fern' ? (
                <FernDendriteFlake />
              ) : f.kind === 'plate' ? (
                <SectoredPlateFlake />
              ) : f.kind === 'ornate' ? (
                <OrnateFlake />
              ) : f.kind === 'star' ? (
                <StarFlakeIcon />
              ) : null}
            </span>
          )
        })}
      </div>
      <svg className="min-dept-snow-bank" viewBox="0 0 600 18" preserveAspectRatio="none">
        <path d="M0 18 C120 15 240 6 360 11 C460 15 540 5 600 9 L600 18 Z" />
      </svg>
    </div>
  )
}

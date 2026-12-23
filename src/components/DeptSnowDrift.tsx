import { useMemo, type CSSProperties } from 'react'

type FlakeKind = 'fern' | 'plate' | 'ornate' | 'star' | 'dust'

interface Flake {
  id: number
  left: string
  size: number
  duration: number
  delay: number
  drift: number
  opacity: number
  kind: FlakeKind
}

/* 固定伪随机种子，避免每次渲染闪烁跳动 */
function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123
  return x - Math.floor(x)
}

const ANGLES = [0, 60, 120, 180, 240, 300]

/** 形态一：蕨枝羽状雪花（多层细密对生羽枝，还原图中上方最饱满的冰晶） */
function FernDendriteFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="18" x2="18" y2="1.6" strokeWidth="0.95" />
          {/* 4 层由内到外的羽状对生细枝 */}
          <polyline points="15.8,13.6 18,14.8 20.2,13.6" strokeWidth="0.7" />
          <polyline points="13.4,10.2 18,12.5 22.6,10.2" strokeWidth="0.75" />
          <polyline points="14.2,7.3 18,9.4 21.8,7.3" strokeWidth="0.7" />
          <polyline points="15.3,4.6 18,6.3 20.7,4.6" strokeWidth="0.65" />
          {/* 中层细枝上的二次微叉 */}
          <line x1="15.2" y1="11.1" x2="14.4" y2="9.3" strokeWidth="0.55" />
          <line x1="20.8" y1="11.1" x2="21.6" y2="9.3" strokeWidth="0.55" />
        </g>
      ))}
      <circle cx="18" cy="18" r="1.4" strokeWidth="0.8" />
    </svg>
  )
}

/** 形态二：菱瓣星晶雪花（中心六角环 + 棱上镂空菱瓣 + 尖端微点） */
function SectoredPlateFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* 内层双六角晶环 */}
      <polygon
        points="18,13.8 21.6,15.9 21.6,20.1 18,22.2 14.4,20.1 14.4,15.9"
        strokeWidth="0.8"
      />
      <polygon
        points="18,15.6 20.1,16.8 20.1,19.2 18,20.4 15.9,19.2 15.9,16.8"
        strokeWidth="0.6"
      />
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="13.8" x2="18" y2="2.2" strokeWidth="0.9" />
          {/* 镂空菱形花瓣 */}
          <polygon points="18,5.4 20.4,8.6 18,11.6 15.6,8.6" strokeWidth="0.72" />
          {/* 两侧微刺 */}
          <polyline points="14.8,4.6 18,6.6 21.2,4.6" strokeWidth="0.65" />
          <circle cx="18" cy="2.1" r="0.65" fill="currentColor" stroke="none" />
        </g>
      ))}
    </svg>
  )
}

/** 形态三：繁复镂空花瓣雪花（宽瓣分叉 + 枝间连桥，还原图中右下精致冰花） */
function OrnateFlake() {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 18 18)`}>
          <line x1="18" y1="18" x2="18" y2="2.4" strokeWidth="0.9" />
          {/* 瓣中宽展镂空菱形 + 末端小皇冠 */}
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

/** 中景精巧六瓣星芒雪花 */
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

export default function DeptSnowDrift() {
  const flakes = useMemo<Flake[]>(() => {
    // 60 片：3 种不同精细冰晶（各 4 片共 12 片）+ 12 片中景星芒 + 36 颗星星点点细雪
    return Array.from({ length: 60 }, (_, i) => {
      const r1 = seeded(i + 1)
      const r2 = seeded(i + 41)
      const r3 = seeded(i + 97)
      const r4 = seeded(i + 151)
      const r5 = seeded(i + 211)
      const kind: FlakeKind =
        i < 4
          ? 'fern'
          : i < 8
            ? 'plate'
            : i < 12
              ? 'ornate'
              : i < 24
                ? 'star'
                : 'dust'
      const isBig = kind === 'fern' || kind === 'plate' || kind === 'ornate'
      const size = isBig
        ? Number((18 + r2 * 10).toFixed(1))
        : kind === 'star'
          ? Number((7 + r2 * 5.5).toFixed(1))
          : Number((1.2 + r2 * 2.1).toFixed(1))
      const bias = Math.pow(r1, 0.72)
      const leftPct = isBig ? 28 + bias * 70 : 14 + bias * 84
      return {
        id: i,
        left: `${leftPct.toFixed(2)}%`,
        size,
        duration: Number(
          (isBig ? 7 + r3 * 4.5 : kind === 'star' ? 5.5 + r3 * 4 : 4.2 + r3 * 5).toFixed(2)
        ),
        delay: Number((-r4 * 12).toFixed(2)),
        drift: Number(((r5 - 0.5) * 26).toFixed(1)),
        opacity: Number(
          (isBig ? 0.68 + r2 * 0.28 : kind === 'star' ? 0.5 + r2 * 0.36 : 0.32 + r2 * 0.55).toFixed(2)
        ),
        kind
      }
    })
  }, [])

  return (
    <div className="min-dept-snow" aria-hidden="true">
      <div className="min-dept-snow-sky">
        {flakes.map((f) => (
          <span
            key={f.id}
            className={`min-dept-flake${
              f.kind === 'dust' ? ' is-dust' : f.kind === 'star' ? ' is-star' : ' is-crystal'
            }`}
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
        ))}
      </div>

      {/* 贴底线生长的柔软积雪轮廓 */}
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

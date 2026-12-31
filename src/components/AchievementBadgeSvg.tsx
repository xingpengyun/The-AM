/* 5 阶段奢华金属 × 水晶荣誉徽章（tier 5 曜石初阶 → tier 1 铂钻典范）
 * 统一材质语言：曜石 → 精钢 → 琥珀 → 黑金 → 铂钻，摒弃浮夸霓虹色 */

export interface AchievementBadgeSvgProps {
  tier: number // 1 (最高: 典范) ~ 5 (起步: 初阶)
  skinId?: string
  size?: number
  className?: string
}

interface StarGlint {
  cx: number
  cy: number
  r: number
  color: string
  cls: string
}

interface TierLightSpec {
  imageTier: number
  dropShadow?: string
  sheenBg?: string
  sheenFast?: boolean
  glints?: readonly StarGlint[]
}

const TIER_LIGHT: Record<number, TierLightSpec> = {
  // I 初阶 · 曜石哑光菱面
  5: {
    imageTier: 10,
    dropShadow: 'drop-shadow(0 4px 8px rgba(15, 23, 42, 0.28))'
  },
  // II 进阶 · 精钢双折六棱
  4: {
    imageTier: 8,
    dropShadow: 'drop-shadow(0 4px 9px rgba(30, 41, 59, 0.28))',
    sheenBg: 'linear-gradient(118deg, transparent 38%, rgba(241, 245, 249, 0.34) 50%, transparent 62%)'
  },
  // III 精进 · 香槟琥珀晶面
  3: {
    imageTier: 5,
    dropShadow: 'drop-shadow(0 5px 10px rgba(180, 120, 40, 0.32))',
    sheenBg: 'linear-gradient(118deg, transparent 36%, rgba(254, 243, 199, 0.42) 50%, transparent 64%)',
    glints: [
      { cx: 47, cy: 42, r: 5.0, color: '#ffffff', cls: 'ab-star-glint-1' }
    ]
  },
  // IV 大师 · 黑金流焰八芒星
  2: {
    imageTier: 2,
    dropShadow: 'drop-shadow(0 5px 12px rgba(212, 168, 83, 0.42))',
    sheenBg: 'linear-gradient(115deg, transparent 33%, rgba(254, 240, 138, 0.50) 50%, transparent 67%)',
    sheenFast: true,
    glints: [
      { cx: 50, cy: 48, r: 6.2, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 12, r: 4.8, color: '#fef08a', cls: 'ab-star-glint-2' }
    ]
  },
  // V 典范 · 铂钻纯白十六芒星耀
  1: {
    imageTier: 1,
    dropShadow: 'drop-shadow(0 5px 14px rgba(245, 230, 200, 0.54))',
    sheenBg: 'linear-gradient(114deg, transparent 30%, rgba(255, 255, 255, 0.66) 49%, rgba(254, 243, 199, 0.34) 56%, transparent 70%)',
    sheenFast: true,
    glints: [
      { cx: 50, cy: 48, r: 7.0, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 10, r: 5.6, color: '#fef08a', cls: 'ab-star-glint-2' },
      { cx: 82, cy: 48, r: 4.8, color: '#ffffff', cls: 'ab-star-glint-3' }
    ]
  }
}

function diamondStarPath(cx: number, cy: number, r: number): string {
  const inner = r * 0.2
  return [
    `M ${cx} ${cy - r}`,
    `Q ${cx + inner * 0.4} ${cy - inner * 0.4} ${cx + r} ${cy}`,
    `Q ${cx + inner * 0.4} ${cy + inner * 0.4} ${cx} ${cy + r}`,
    `Q ${cx - inner * 0.4} ${cy + inner * 0.4} ${cx - r} ${cy}`,
    `Q ${cx - inner * 0.4} ${cy - inner * 0.4} ${cx} ${cy - r} Z`
  ].join(' ')
}

export default function AchievementBadgeSvg({
  tier,
  size = 28,
  className
}: AchievementBadgeSvgProps) {
  const safeTier = Math.max(1, Math.min(5, Math.round(tier)))
  const spec = TIER_LIGHT[safeTier] ?? TIER_LIGHT[5]
  const src = `${import.meta.env.BASE_URL}badges/rank-tier-${spec.imageTier}.png?v=crystal3d3`

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className ?? ''}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        data-no-lightbox="true"
        draggable={false}
        style={{ filter: spec.dropShadow }}
        className="relative z-10 h-full w-full object-contain pointer-events-none"
      />

      {spec.sheenBg ? (
        <span
          style={{
            backgroundImage: spec.sheenBg,
            maskImage: `url(${src})`,
            WebkitMaskImage: `url(${src})`,
            maskSize: 'contain',
            WebkitMaskSize: 'contain',
            maskRepeat: 'no-repeat',
            WebkitMaskRepeat: 'no-repeat',
            maskPosition: 'center',
            WebkitMaskPosition: 'center'
          }}
          className={`pointer-events-none absolute inset-0 z-20 mix-blend-screen ${
            spec.sheenFast ? 'ab-metal-glint-fast' : 'ab-metal-glint'
          }`}
        />
      ) : null}

      {spec.glints && spec.glints.length > 0 ? (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
          fill="none"
        >
          {spec.glints.map((g, idx) => (
            <path
              key={idx}
              d={diamondStarPath(g.cx, g.cy, g.r)}
              fill={g.color}
              className={g.cls}
            />
          ))}
        </svg>
      ) : null}
    </span>
  )
}

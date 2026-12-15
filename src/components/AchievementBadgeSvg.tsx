/* 10 阶无畏契约风极简切面 × 3D 水晶金属荣誉徽章（tier 10 初入江湖 Lv.1 → tier 1 登峰造极 Lv.10）
 * 轮廓极简锐利，采用贴合真实切面的 drop-shadow + 按自身 alpha 蒙版裁剪的水晶/金属扫光 + 高阶晶面锐利钻闪 */

export interface AchievementBadgeSvgProps {
  tier: number // 1 (最高: 登峰造极) ~ 10 (起步: 初入江湖)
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
  dropShadow?: string
  sheenBg?: string
  sheenFast?: boolean
  glints?: readonly StarGlint[]
}

const TIER_LIGHT: Record<number, TierLightSpec> = {
  // Lv.1-3：哑光铁菱 / 古铜六棱 / 精钢双折 — 素朴锐利，零浮夸光效
  10: {
    dropShadow: 'drop-shadow(0 3px 5px rgba(15, 23, 42, 0.22))'
  },
  9: {
    dropShadow: 'drop-shadow(0 3px 5px rgba(92, 51, 16, 0.24))'
  },
  8: {
    dropShadow: 'drop-shadow(0 3px 5px rgba(30, 41, 59, 0.24))'
  },
  // Lv.4 冰蓝水晶棱柱：清冽微折射扫光
  7: {
    dropShadow: 'drop-shadow(0 4px 7px rgba(14, 165, 233, 0.30))',
    sheenBg: 'linear-gradient(118deg, transparent 38%, rgba(224, 242, 254, 0.36) 50%, transparent 62%)'
  },
  // Lv.5 翡翠绿晶折翼：翠玉折射扫光
  6: {
    dropShadow: 'drop-shadow(0 4px 7px rgba(16, 185, 129, 0.32))',
    sheenBg: 'linear-gradient(118deg, transparent 37%, rgba(209, 250, 229, 0.38) 50%, transparent 63%)'
  },
  // Lv.6 香槟金琥珀星：琥珀流光 + 1 颗晶面钻闪
  5: {
    dropShadow: 'drop-shadow(0 4px 8px rgba(217, 119, 6, 0.34))',
    sheenBg: 'linear-gradient(118deg, transparent 35%, rgba(254, 243, 199, 0.44) 50%, transparent 65%)',
    glints: [
      { cx: 46, cy: 42, r: 5.5, color: '#ffffff', cls: 'ab-star-glint-1' }
    ]
  },
  // Lv.7 紫晶铂金切面：紫晶流光 + 2 颗钻闪
  4: {
    dropShadow: 'drop-shadow(0 4px 9px rgba(124, 58, 237, 0.38))',
    sheenBg: 'linear-gradient(116deg, transparent 34%, rgba(243, 232, 255, 0.46) 50%, transparent 66%)',
    glints: [
      { cx: 46, cy: 40, r: 6, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 14, r: 4.8, color: '#e9d5ff', cls: 'ab-star-glint-2' }
    ]
  },
  // Lv.8 黑金绯红晶刃：红宝石流光 + 2 颗钻闪
  3: {
    dropShadow: 'drop-shadow(0 4px 9px rgba(225, 29, 72, 0.40))',
    sheenBg: 'linear-gradient(116deg, transparent 34%, rgba(255, 228, 230, 0.48) 50%, transparent 66%)',
    glints: [
      { cx: 48, cy: 42, r: 6.2, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 13, r: 5.2, color: '#fef08a', cls: 'ab-star-glint-2' }
    ]
  },
  // Lv.9 黑金流焰八芒星：高频流金扫光 + 3 颗钻闪
  2: {
    dropShadow: 'drop-shadow(0 5px 10px rgba(217, 119, 6, 0.48))',
    sheenBg: 'linear-gradient(115deg, transparent 32%, rgba(254, 240, 138, 0.54) 50%, transparent 68%)',
    sheenFast: true,
    glints: [
      { cx: 50, cy: 48, r: 6.8, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 12, r: 5.5, color: '#fef08a', cls: 'ab-star-glint-2' },
      { cx: 79, cy: 48, r: 4.8, color: '#fffbeb', cls: 'ab-star-glint-3' }
    ]
  },
  // Lv.10 铂钻纯白十六芒星耀：高频冰钻流光 + 3 颗璀璨钻闪
  1: {
    dropShadow: 'drop-shadow(0 4px 12px rgba(254, 243, 199, 0.62))',
    sheenBg: 'linear-gradient(114deg, transparent 30%, rgba(255, 255, 255, 0.68) 49%, rgba(254, 243, 199, 0.36) 56%, transparent 70%)',
    sheenFast: true,
    glints: [
      { cx: 50, cy: 48, r: 7.6, color: '#ffffff', cls: 'ab-star-glint-1' },
      { cx: 50, cy: 10, r: 6.2, color: '#fef08a', cls: 'ab-star-glint-2' },
      { cx: 82, cy: 48, r: 5.4, color: '#ffffff', cls: 'ab-star-glint-3' }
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
  const safeTier = Math.max(1, Math.min(10, Math.round(tier)))
  const spec = TIER_LIGHT[safeTier] ?? TIER_LIGHT[10]
  const src = `${import.meta.env.BASE_URL}badges/rank-tier-${safeTier}.png?v=crystal3d2`

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className ?? ''}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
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

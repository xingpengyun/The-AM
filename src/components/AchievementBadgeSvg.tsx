import { useId } from 'react'

/* 10 阶递进荣誉徽章（tier 10 初入江湖 Lv.1 → tier 1 登峰造极 Lv.10）
 * 从素朴圆章逐阶进化至棱盾、侧鳍、星轨、双翼、黄金月桂、皇冠与日冕流光 */

export interface AchievementBadgeSvgProps {
  tier: number // 1 (最高: 登峰造极) ~ 10 (起步: 初入江湖)
  skinId?: string
  size?: number
  className?: string
}

interface RankVisualSpec {
  rim1: string
  rim2: string
  core1: string
  core2: string
  glow: string
  ribbon: string
  scale: number
  shape: 'circle' | 'roundShield' | 'hex' | 'shield'
  stars: number
  fins: boolean
  ring: boolean
  wings: 0 | 1 | 2
  laurel: boolean
  crown: 0 | 1 | 2
  rays: boolean
  sparks: boolean
  glowPx: number
}

const RANK_SPECS: Record<number, RankVisualSpec> = {
  1: {
    rim1: '#CBD5E1',
    rim2: '#64748B',
    core1: '#475569',
    core2: '#1E293B',
    glow: 'transparent',
    ribbon: '#334155',
    scale: 0.74,
    shape: 'circle',
    stars: 0,
    fins: false,
    ring: false,
    wings: 0,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 0
  },
  2: {
    rim1: '#93C5FD',
    rim2: '#2563EB',
    core1: '#2563EB',
    core2: '#1E3A8A',
    glow: '#3B82F6',
    ribbon: '#1D4ED8',
    scale: 0.78,
    shape: 'roundShield',
    stars: 1,
    fins: false,
    ring: false,
    wings: 0,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 4
  },
  3: {
    rim1: '#67E8F9',
    rim2: '#0891B2',
    core1: '#0891B2',
    core2: '#164E63',
    glow: '#22D3EE',
    ribbon: '#0E7490',
    scale: 0.82,
    shape: 'hex',
    stars: 1,
    fins: false,
    ring: false,
    wings: 0,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 8
  },
  4: {
    rim1: '#6EE7B7',
    rim2: '#059669',
    core1: '#10B981',
    core2: '#064E3B',
    glow: '#34D399',
    ribbon: '#047857',
    scale: 0.86,
    shape: 'hex',
    stars: 2,
    fins: true,
    ring: false,
    wings: 0,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 11
  },
  5: {
    rim1: '#7DD3FC',
    rim2: '#0284C7',
    core1: '#0D5BD9',
    core2: '#1E3A8A',
    glow: '#38BDF8',
    ribbon: '#1D4ED8',
    scale: 0.9,
    shape: 'shield',
    stars: 2,
    fins: true,
    ring: true,
    wings: 0,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 14
  },
  6: {
    rim1: '#C4B5FD',
    rim2: '#5B21B6',
    core1: '#6D4AFF',
    core2: '#2E1065',
    glow: '#8B5CF6',
    ribbon: '#4C1D95',
    scale: 0.94,
    shape: 'shield',
    stars: 3,
    fins: false,
    ring: true,
    wings: 1,
    laurel: false,
    crown: 0,
    rays: false,
    sparks: false,
    glowPx: 16
  },
  7: {
    rim1: '#FDE68A',
    rim2: '#7E22CE',
    core1: '#7C3AED',
    core2: '#3B0764',
    glow: '#C084FC',
    ribbon: '#6B21A8',
    scale: 0.98,
    shape: 'shield',
    stars: 3,
    fins: false,
    ring: true,
    wings: 1,
    laurel: true,
    crown: 0,
    rays: false,
    sparks: true,
    glowPx: 19
  },
  8: {
    rim1: '#FDE047',
    rim2: '#B45309',
    core1: '#E11D48',
    core2: '#881337',
    glow: '#FB7185',
    ribbon: '#9F1239',
    scale: 1.01,
    shape: 'shield',
    stars: 4,
    fins: false,
    ring: true,
    wings: 1,
    laurel: true,
    crown: 1,
    rays: false,
    sparks: true,
    glowPx: 22
  },
  9: {
    rim1: '#FEF08A',
    rim2: '#B45309',
    core1: '#DC2626',
    core2: '#7F1D1D',
    glow: '#F59E0B',
    ribbon: '#B91C1C',
    scale: 1.04,
    shape: 'shield',
    stars: 4,
    fins: false,
    ring: true,
    wings: 2,
    laurel: true,
    crown: 1,
    rays: true,
    sparks: true,
    glowPx: 25
  },
  10: {
    rim1: '#FFFBEB',
    rim2: '#D97706',
    core1: '#8B5CF6',
    core2: '#3B0764',
    glow: '#FDE047',
    ribbon: '#7E22CE',
    scale: 1.08,
    shape: 'shield',
    stars: 5,
    fins: false,
    ring: true,
    wings: 2,
    laurel: true,
    crown: 2,
    rays: true,
    sparks: true,
    glowPx: 28
  }
}

function renderRankEmblem(level: number) {
  switch (level) {
    case 1:
      return (
        <path
          d="M50 57v-8c0-4.5 3.4-7.5 7.5-8-.6 4-3.5 6.8-7.5 7.3M50 51c-3.8-.6-6.2-3-6.8-6.4 3.4.5 6.2 2.8 6.8 6.4"
          stroke="#E2E8F0"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )
    case 2:
      return (
        <>
          <path
            d="M41 42c3.2-1.2 6.4-.6 9 1.3 2.6-1.9 5.8-2.5 9-1.3v14c-3.2-1.2-6.4-.6-9 1.3-2.6-1.9-5.8-2.5-9-1.3V42z"
            stroke="#EFF6FF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M50 43.5v13.8" stroke="#BFDBFE" strokeWidth="1.6" />
        </>
      )
    case 3:
      return (
        <path
          d="M50 37l6.5 11L50 61l-6.5-13L50 37z"
          stroke="#ECFEFF"
          strokeWidth="2"
          fill="#67E8F9"
          fillOpacity="0.28"
          strokeLinejoin="round"
        />
      )
    case 4:
      return (
        <path
          d="M56 39l-11 11-2 6 6-2 11-11-4-4z"
          stroke="#ECFDF5"
          strokeWidth="2"
          fill="#A7F3D0"
          fillOpacity="0.25"
          strokeLinejoin="round"
        />
      )
    case 5:
      return (
        <>
          <path d="M50 37l8.5 11L50 59l-8.5-11L50 37z" fill="#E0F2FE" />
          <path d="M50 41l4.5 7-4.5 7-4.5-7 4.5-7z" fill="#0284C7" />
        </>
      )
    case 6:
      return (
        <>
          <path
            d="M42.5 58V47.5a7.5 7.5 0 0 1 15 0V58"
            stroke="#F5F3FF"
            strokeWidth="2.2"
          />
          <circle cx="50" cy="48" r="3" fill="#FDE047" />
        </>
      )
    case 7:
      return (
        <>
          <rect
            x="41"
            y="40"
            width="18"
            height="16"
            rx="3"
            stroke="#FEF3C7"
            strokeWidth="2"
            fill="#FDE68A"
            fillOpacity="0.16"
          />
          <path
            d="M44.5 45.5h11M44.5 50.5h7.5"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    case 8:
      return (
        <>
          <path
            d="M50 37v21M43 42c0 5 3.5 7.5 7 7.5s7-2.5 7-7.5"
            stroke="#FEF08A"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="50" cy="36.5" r="2.6" fill="#FFFFFF" />
        </>
      )
    case 9:
      return (
        <>
          <path d="M50 36l6.5 11-6.5 13-6.5-13L50 36z" fill="#FEF08A" />
          <path
            d="M40.5 44.5L50 49l9.5-4.5"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    default:
      return (
        <>
          <path
            d="M50 35.5l4.2 8.5 9.3 1.3-6.7 6.5 1.6 9.2L50 56.6l-8.4 4.4 1.6-9.2-6.7-6.5 9.3-1.3L50 35.5z"
            fill="#FEF08A"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="49.5" r="3.2" fill="#FFFFFF" fillOpacity="0.88" />
        </>
      )
  }
}

export default function AchievementBadgeSvg({
  tier,
  size = 28,
  className
}: AchievementBadgeSvgProps) {
  const uid = useId().replace(/:/g, '')
  const safeTier = Math.max(1, Math.min(10, Math.round(tier)))
  const level = 11 - safeTier // 1 (白丁) -> 10 (圣贤)
  const spec = RANK_SPECS[level] ?? RANK_SPECS[1]

  const gRim = `ab-rim-${uid}`
  const gCore = `ab-core-${uid}`
  const gAura = `ab-aura-${uid}`

  const shapePath =
    spec.shape === 'circle'
      ? 'M50 26a22 22 0 1 1 0 44 22 22 0 0 1 0-44z'
      : spec.shape === 'roundShield'
        ? 'M50 25l19 6v14c0 12-8 21-19 25-11-4-19-13-19-25V31l19-6z'
        : spec.shape === 'hex'
          ? 'M50 24l18 7.5 2 14.5c0 11.2-8.2 20.5-20 24.5-11.8-4-20-13.3-20-24.5l2-14.5L50 24z'
          : 'M50 23l20 7.8v15.5c0 12.2-8.4 22-20 26.2-11.6-4.2-20-14-20-26.2V30.8L50 23z'

  const rayCount = level === 10 ? 12 : 8
  const viewBox =
    level === 1
      ? '24 22 52 52'
      : level === 2
        ? '21 19 58 58'
        : level <= 4
          ? '15 16 70 70'
          : level === 5
            ? '10 10 80 80'
            : level <= 8
              ? '4 5 92 92'
              : '0 0 100 100'

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gRim} x1="20" y1="15" x2="80" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={spec.rim1} />
          <stop offset="100%" stopColor={spec.rim2} />
        </linearGradient>
        <linearGradient id={gCore} x1="28" y1="22" x2="72" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={spec.core1} />
          <stop offset="100%" stopColor={spec.core2} />
        </linearGradient>
        <radialGradient id={gAura} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={spec.glow} stopOpacity="0.62" />
          <stop offset="55%" stopColor={spec.glow} stopOpacity="0.2" />
          <stop offset="100%" stopColor={spec.glow} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 渐进式背光晕：Lv.2 起逐级增强，Lv.4 起带呼吸脉冲 */}
      {spec.glowPx > 0 ? (
        <circle
          cx="50"
          cy="49"
          r={24 + level * 2.1}
          fill={`url(#${gAura})`}
          className={level >= 4 ? 'ab-pulse-aura' : undefined}
        />
      ) : null}

      {/* Lv.9–10 旋转圣焰/日冕放射光束 */}
      {spec.rays ? (
        <g className="ab-spin-slow" opacity={level === 10 ? 0.85 : 0.58}>
          {Array.from({ length: rayCount }).map((_, i) => {
            const deg = i * (360 / rayCount)
            return (
              <path
                key={deg}
                d="M50 4l2.6 22h-5.2L50 4z"
                fill={`url(#${gRim})`}
                opacity="0.34"
                transform={`rotate(${deg} 50 50)`}
              />
            )
          })}
        </g>
      ) : null}

      {/* Lv.5+ 星环轨道（Lv.7 起反向旋转） */}
      {spec.ring ? (
        <g className={level >= 7 ? 'ab-spin-rev' : undefined} opacity={0.48 + level * 0.045}>
          <circle
            cx="50"
            cy="49"
            r={level >= 9 ? 36 : 33}
            stroke={`url(#${gRim})`}
            strokeWidth={level >= 8 ? 1.6 : 1.1}
            strokeDasharray={level >= 8 ? '5 3' : '3 4'}
          />
        </g>
      ) : null}

      {/* 主体：体量随等级递增 */}
      <g transform={`translate(50 50) scale(${spec.scale}) translate(-50 -50)`}>
        {/* 双翼 / 侧鳍 */}
        {spec.wings === 1 ? (
          <g>
            <path
              d="M29 41c-9-2.5-16-8-19-14 5.5 1.8 11 3.8 16.5 7-4-1.5-8.5-4.5-11.5-8.5 5.8 1.5 11.2 4.2 15.8 8.5"
              fill={`url(#${gRim})`}
              opacity="0.92"
            />
            <path
              d="M71 41c9-2.5 16-8 19-14-5.5 1.8-11 3.8-16.5 7 4-1.5 8.5-4.5 11.5-8.5-5.8 1.5-11.2 4.2-15.8 8.5"
              fill={`url(#${gRim})`}
              opacity="0.92"
            />
          </g>
        ) : spec.wings === 2 ? (
          <g>
            <path
              d="M29 45c-11-2-19-8-23-16 6.8 2 13.5 4.2 20 8-5.5-2-11-5.5-15-11 7 2 13.5 5 19.2 10.2"
              fill={`url(#${gRim})`}
            />
            <path
              d="M71 45c11-2 19-8 23-16-6.8 2-13.5 4.2-20 8 5.5-2 11-5.5 15-11-7 2-13.5 5-19.2 10.2"
              fill={`url(#${gRim})`}
            />
            <path
              d="M28 53c-8.5-.5-15-4.5-19-10 5.5 1.2 11 2.2 16.5 4"
              fill={`url(#${gRim})`}
              opacity="0.72"
            />
            <path
              d="M72 53c8.5-.5 15-4.5 19-10-5.5 1.2-11 2.2-16.5 4"
              fill={`url(#${gRim})`}
              opacity="0.72"
            />
          </g>
        ) : spec.fins ? (
          <path
            d="M28 42l-7 4 7 6M72 42l7 4-7 6"
            stroke={`url(#${gRim})`}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        ) : null}

        {/* 月桂枝蔓 (Lv.7+) */}
        {spec.laurel ? (
          <g stroke={`url(#${gRim})`} strokeWidth="2" strokeLinecap="round">
            <path d="M31 69c-7.5-5.5-11-13.5-11-22 0-5.5 1.4-10.5 4.2-14.5" />
            <path d="M69 69c7.5-5.5 11-13.5 11-22 0-5.5-1.4-10.5-4.2-14.5" />
            <path d="M20.5 52l4.2-1.5M21 44l4.2-.8M23.5 36.5l3.8.8" strokeWidth="1.8" />
            <path d="M79.5 52l-4.2-1.5M79 44l-4.2-.8M76.5 36.5l-3.8.8" strokeWidth="1.8" />
          </g>
        ) : null}

        {/* 皇冠 (Lv.8–10) */}
        {spec.crown === 1 ? (
          <g>
            <path
              d="M38 24l3.5-8.5 8.5 5.2 8.5-5.2L62 24H38z"
              fill={`url(#${gRim})`}
              stroke="#FFFBEB"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="14.5" r="1.8" fill="#FFFFFF" />
          </g>
        ) : spec.crown === 2 ? (
          <g>
            <path
              d="M35 23.5l4-10.5 6.2 5.5 4.8-7.5 4.8 7.5 6.2-5.5 4 10.5H35z"
              fill={`url(#${gRim})`}
              stroke="#FFFFFF"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="9.5" r="2.2" fill="#FEF08A" />
            <circle cx="39" cy="11.5" r="1.6" fill="#FFFFFF" />
            <circle cx="61" cy="11.5" r="1.6" fill="#FFFFFF" />
          </g>
        ) : null}

        {/* 盾体金属外框 + 内核 */}
        <path d={shapePath} fill={`url(#${gRim})`} />
        <path
          d={shapePath}
          transform="translate(50 48) scale(0.84) translate(-50 -48)"
          fill={`url(#${gCore})`}
        />
        <path
          d={shapePath}
          transform="translate(50 48) scale(0.84) translate(-50 -48)"
          stroke="#FFFFFF"
          strokeOpacity={0.18 + level * 0.03}
          strokeWidth="1"
        />

        {/* 顶部星数 */}
        {Array.from({ length: spec.stars }).map((_, idx) => {
          const offset = (idx - (spec.stars - 1) / 2) * 6.4
          return (
            <circle
              key={idx}
              cx={50 + offset}
              cy={30.5}
              r={level >= 9 ? 1.85 : 1.5}
              fill="#FEF08A"
            />
          )
        })}

        {/* 专属纹章 */}
        {renderRankEmblem(level)}

        {/* Lv.3+ 荣誉绶带底座 */}
        {level >= 3 ? (
          <g>
            <path
              d="M29 66h42l-3.4 6 3.4 5H29l3.4-5-3.4-6z"
              fill={spec.ribbon}
              stroke={`url(#${gRim})`}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="71.5" r="1.9" fill={spec.rim1} />
          </g>
        ) : null}
      </g>

      {/* Lv.7–10 跃动星尘光粒 */}
      {spec.sparks ? (
        <g>
          <circle cx="19" cy="24" r="1.8" fill="#FEF08A" className="ab-spark-1" />
          <circle cx="81" cy="26" r="1.6" fill="#FFFFFF" className="ab-spark-2" />
          <circle cx="77" cy="71" r="1.7" fill="#FEF08A" className="ab-spark-3" />
          {level >= 9 ? (
            <>
              <circle cx="22" cy="69" r="1.8" fill="#FFFFFF" className="ab-spark-2" />
              <circle cx="50" cy="5" r="1.9" fill="#FEF08A" className="ab-spark-1" />
            </>
          ) : null}
        </g>
      ) : null}
    </svg>
  )
}

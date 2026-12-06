import AchievementBadgeSvg from '@/components/AchievementBadgeSvg'
import type { AchievementRank } from '@/data/course-ranking'

export interface RankNameplateProps {
  achievement: AchievementRank
  skinId?: string
  compact?: boolean
}

const TIER_PLATE_PALETTE: Record<
  number,
  { bg: string; border: string; glow: string }
> = {
  1: {
    bg: 'linear-gradient(125deg, #211606 0%, #6b4b12 50%, #100b04 100%)',
    border: '#f6d28b',
    glow: '0 0 18px rgba(246, 210, 139, 0.44), inset 0 1px 0 rgba(255,251,235,0.5)'
  },
  2: {
    bg: 'linear-gradient(125deg, #241705 0%, #92600d 52%, #130c03 100%)',
    border: '#eab308',
    glow: '0 0 15px rgba(234, 179, 8, 0.36), inset 0 1px 0 rgba(254,249,195,0.4)'
  },
  3: {
    bg: 'linear-gradient(125deg, #0b1936 0%, #1d4ed8 52%, #081024 100%)',
    border: '#60a5fa',
    glow: '0 0 14px rgba(96, 165, 250, 0.34), inset 0 1px 0 rgba(224,242,254,0.38)'
  },
  4: {
    bg: 'linear-gradient(125deg, #2b0b16 0%, #b91c1c 50%, #16060c 100%)',
    border: '#f05252',
    glow: '0 0 14px rgba(240, 82, 82, 0.34), inset 0 1px 0 rgba(255,228,230,0.36)'
  },
  5: {
    bg: 'linear-gradient(125deg, #240c36 0%, #86198f 50%, #130620 100%)',
    border: '#e879f9',
    glow: '0 0 14px rgba(232, 121, 249, 0.32), inset 0 1px 0 rgba(250,232,255,0.34)'
  },
  6: {
    bg: 'linear-gradient(125deg, #1d1033 0%, #6d28d9 52%, #110820 100%)',
    border: '#a855f7',
    glow: '0 0 12px rgba(168, 85, 247, 0.3), inset 0 1px 0 rgba(243,232,255,0.32)'
  },
  7: {
    bg: 'linear-gradient(125deg, #072622 0%, #0f766e 52%, #051614 100%)',
    border: '#5eead4',
    glow: '0 0 12px rgba(94, 234, 212, 0.3), inset 0 1px 0 rgba(204,251,241,0.34)'
  },
  8: {
    bg: 'linear-gradient(125deg, #261808 0%, #926024 52%, #140d04 100%)',
    border: '#e2b068',
    glow: '0 0 12px rgba(226, 176, 104, 0.28), inset 0 1px 0 rgba(254,243,199,0.3)'
  },
  9: {
    bg: 'linear-gradient(125deg, #121e36 0%, #3b5998 52%, #0c1424 100%)',
    border: '#7da6e8',
    glow: '0 4px 12px rgba(59, 89, 152, 0.34), inset 0 1px 0 rgba(219,234,254,0.28)'
  },
  10: {
    bg: 'linear-gradient(125deg, #161a24 0%, #334155 52%, #0e1118 100%)',
    border: '#cbd5e1',
    glow: '0 4px 10px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255,255,255,0.22)'
  }
}

/* 段位荣誉铭牌：内嵌圆形矢量成就徽章 + 金属扫光底板 */
export default function RankNameplate({
  achievement,
  skinId = 'skin-10',
  compact = false
}: RankNameplateProps) {
  const pal = TIER_PLATE_PALETTE[achievement.tier] ?? TIER_PLATE_PALETTE[10]

  return (
    <div
      style={{
        background: pal.bg,
        borderColor: pal.border,
        boxShadow: pal.glow
      }}
      className={`rank-nameplate relative inline-flex items-center overflow-hidden border ${
        compact ? 'gap-2 rounded-lg px-2.5 py-1' : 'gap-2.5 rounded-xl px-3 py-1.5'
      }`}
    >
      <AchievementBadgeSvg
        tier={achievement.tier}
        skinId={skinId}
        size={compact ? 22 : 30}
        className="relative z-10 shrink-0"
      />

      <div className="relative z-10 flex items-baseline gap-1.5">
        <span
          className={`font-extrabold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] ${
            compact ? 'text-[11.5px]' : 'text-[14.5px]'
          }`}
        >
          {achievement.tierName}
        </span>
        <span
          style={{ color: pal.border }}
          className={`font-black tracking-wider ${compact ? 'text-[10.5px]' : 'text-[12.5px]'}`}
        >
          {achievement.stepLabel}
        </span>
      </div>

      {!compact ? (
        <span className="relative z-10 ml-0.5 rounded bg-black/40 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-white/85">
          #{achievement.rank}
        </span>
      ) : null}
    </div>
  )
}

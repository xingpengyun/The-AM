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
    bg: 'linear-gradient(125deg, #1b1306 0%, #5c4310 50%, #0d0a04 100%)',
    border: '#fde047',
    glow: '0 0 16px rgba(250, 204, 21, 0.36), inset 0 1px 0 rgba(254,240,138,0.45)'
  },
  2: {
    bg: 'linear-gradient(125deg, #1e1038 0%, #6d28d9 50%, #0e0820 100%)',
    border: '#f472b6',
    glow: '0 0 14px rgba(244, 114, 182, 0.34), inset 0 1px 0 rgba(255,255,255,0.35)'
  },
  3: {
    bg: 'linear-gradient(125deg, #0b1936 0%, #1d4ed8 52%, #081024 100%)',
    border: '#60a5fa',
    glow: '0 0 14px rgba(96, 165, 250, 0.32), inset 0 1px 0 rgba(191,219,254,0.35)'
  },
  4: {
    bg: 'linear-gradient(125deg, #06261c 0%, #059669 52%, #051610 100%)',
    border: '#34d399',
    glow: '0 0 12px rgba(52, 211, 153, 0.3), inset 0 1px 0 rgba(167,243,208,0.35)'
  },
  5: {
    bg: 'linear-gradient(125deg, #281606 0%, #b45309 50%, #170d04 100%)',
    border: '#fbbf24',
    glow: '0 0 12px rgba(251, 191, 36, 0.3), inset 0 1px 0 rgba(253,230,138,0.32)'
  },
  6: {
    bg: 'linear-gradient(125deg, #2b0b16 0%, #be123c 50%, #16060c 100%)',
    border: '#fb7185',
    glow: '0 0 12px rgba(251, 113, 133, 0.28), inset 0 1px 0 rgba(254,205,211,0.32)'
  },
  7: {
    bg: 'linear-gradient(125deg, #0b2136 0%, #0284c7 52%, #071422 100%)',
    border: '#38bdf8',
    glow: '0 0 12px rgba(56, 189, 248, 0.28), inset 0 1px 0 rgba(186,230,253,0.32)'
  },
  8: {
    bg: 'linear-gradient(125deg, #1d1033 0%, #7e22ce 52%, #110820 100%)',
    border: '#c084fc',
    glow: '0 0 10px rgba(192, 132, 252, 0.26), inset 0 1px 0 rgba(233,213,255,0.28)'
  },
  9: {
    bg: 'linear-gradient(125deg, #1a222d 0%, #475569 52%, #0f151d 100%)',
    border: '#94a3b8',
    glow: '0 4px 10px rgba(15, 23, 42, 0.35), inset 0 1px 0 rgba(226,232,240,0.22)'
  },
  10: {
    bg: 'linear-gradient(125deg, #161a24 0%, #334155 52%, #0e1118 100%)',
    border: '#cbd5e1',
    glow: '0 4px 10px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255,255,255,0.2)'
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

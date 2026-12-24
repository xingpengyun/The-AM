import AchievementBadgeSvg from '@/components/AchievementBadgeSvg'
import type { AchievementRank } from '@/data/course-ranking'

export interface RankNameplateProps {
  achievement: AchievementRank
  skinId?: string
  compact?: boolean
}

interface PlateStyleMeta {
  rimGrad: string
  innerBg: string
  facetTint: string
  stepColor: string
  rankBg: string
  outerGlow?: string
  sheen: boolean
  radiant: boolean
  supreme?: boolean
}

/* 5 阶段高定金属铭牌：统一曜石 / 精钢 / 琥珀 / 黑金 / 铂钻材质序列 */
const TIER_PLATE_PALETTE: Record<number, PlateStyleMeta> = {
  // V 典范 · 铂钻星耀
  1: {
    rimGrad: 'linear-gradient(120deg, #ffffff 0%, #f5e6c8 40%, #a6894b 72%, #ffffff 100%)',
    innerBg: 'linear-gradient(130deg, #171410 0%, #2b2419 48%, #100e0b 100%)',
    facetTint: 'rgba(245, 230, 200, 0.14)',
    stepColor: '#f5e6c8',
    rankBg: 'rgba(245, 230, 200, 0.14)',
    outerGlow: 'drop-shadow(0 6px 16px rgba(245, 230, 200, 0.24))',
    sheen: true,
    radiant: true,
    supreme: true
  },
  // IV 大师 · 黑金流焰
  2: {
    rimGrad: 'linear-gradient(120deg, #f3d794 0%, #c99a45 48%, #6c4f1c 78%, #ebd08c 100%)',
    innerBg: 'linear-gradient(130deg, #14110b 0%, #261f12 50%, #0d0b08 100%)',
    facetTint: 'rgba(212, 168, 83, 0.13)',
    stepColor: '#ebd08c',
    rankBg: 'rgba(212, 168, 83, 0.15)',
    outerGlow: 'drop-shadow(0 5px 14px rgba(212, 168, 83, 0.22))',
    sheen: true,
    radiant: true
  },
  // III 精进 · 香槟琥珀
  3: {
    rimGrad: 'linear-gradient(120deg, #f5e1bd 0%, #c99352 52%, #7d5629 86%, #e7c999 100%)',
    innerBg: 'linear-gradient(130deg, #1d150c 0%, #332414 50%, #140f09 100%)',
    facetTint: 'rgba(217, 167, 96, 0.12)',
    stepColor: '#e7c999',
    rankBg: 'rgba(217, 167, 96, 0.15)',
    outerGlow: 'drop-shadow(0 4px 12px rgba(180, 120, 40, 0.20))',
    sheen: true,
    radiant: false
  },
  // II 进阶 · 拉丝精钢
  4: {
    rimGrad: 'linear-gradient(120deg, #f1f5f9 0%, #94a3b8 54%, #475569 88%, #e2e8f0 100%)',
    innerBg: 'linear-gradient(130deg, #151921 0%, #232a36 52%, #10141a 100%)',
    facetTint: 'rgba(203, 213, 225, 0.10)',
    stepColor: '#cbd5e1',
    rankBg: 'rgba(148, 163, 184, 0.15)',
    sheen: false,
    radiant: false
  },
  // I 初阶 · 哑光曜石
  5: {
    rimGrad: 'linear-gradient(120deg, #64748b 0%, #3f4756 56%, #1e242e 100%)',
    innerBg: 'linear-gradient(130deg, #13151a 0%, #1e222a 52%, #0e1014 100%)',
    facetTint: 'rgba(148, 163, 184, 0.08)',
    stepColor: '#94a3b8',
    rankBg: 'rgba(100, 116, 139, 0.16)',
    sheen: false,
    radiant: false
  }
}

export default function RankNameplate({
  achievement,
  skinId = 'skin-10',
  compact = false
}: RankNameplateProps) {
  const pal = TIER_PLATE_PALETTE[achievement.tier] ?? TIER_PLATE_PALETTE[5]

  return (
    <div
      style={{ filter: pal.outerGlow }}
      className="inline-flex max-w-full shrink-0"
    >
      <div
        style={{ background: pal.rimGrad, padding: '1px' }}
        className={`inline-flex max-w-full rounded-full ${pal.radiant ? 'rank-nameplate--radiant' : ''}`}
      >
        <div
          style={{ background: pal.innerBg }}
          className={`rank-nameplate relative inline-flex max-w-full flex-nowrap items-center overflow-hidden whitespace-nowrap rounded-full ${
            pal.sheen ? 'rank-nameplate--sheen' : ''
          } ${pal.supreme ? 'rank-nameplate--supreme' : ''} ${
            compact ? 'gap-1.5 px-2.5 py-1' : 'gap-2.5 py-1.5 pr-3.5 pl-2'
          }`}
        >
          <span
            aria-hidden="true"
            style={{
              background: `linear-gradient(112deg, transparent 0%, transparent 56%, ${pal.facetTint} 56%, ${pal.facetTint} 72%, transparent 72%)`
            }}
            className="pointer-events-none absolute inset-0 z-0"
          />

          <AchievementBadgeSvg
            tier={achievement.tier}
            skinId={skinId}
            size={compact ? 24 : 34}
            className="relative z-10 shrink-0"
          />

          <div className="relative z-10 flex shrink-0 flex-nowrap items-baseline gap-1.5 whitespace-nowrap">
            <span
              className={`whitespace-nowrap font-semibold tracking-[0.08em] text-white ${
                compact ? 'text-[12px]' : 'text-[14px]'
              }`}
            >
              {achievement.tierName}
            </span>
            <span
              style={{ color: pal.stepColor }}
              className={`whitespace-nowrap font-bold tracking-[0.12em] ${
                compact ? 'text-[9.5px]' : 'text-[10.5px]'
              }`}
            >
              {achievement.stepLabel}
            </span>
          </div>

          {!compact ? (
            <span
              style={{ background: pal.rankBg, color: pal.stepColor }}
              className="relative z-10 ml-0.5 shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[9.5px] font-semibold tabular-nums tracking-wider"
            >
              #{achievement.rank}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

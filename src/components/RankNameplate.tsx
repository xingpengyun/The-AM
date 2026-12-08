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

/* 10 阶切角晶面金属铭牌：严格对齐 10 枚无畏契约风 3D 水晶金属徽章（tier 10 黑铁 → tier 1 铂钻星耀） */
const TIER_PLATE_PALETTE: Record<number, PlateStyleMeta> = {
  // Lv.10 登峰造极：铂钻纯白十六芒星耀
  1: {
    rimGrad: 'linear-gradient(120deg, #ffffff 0%, #fef08a 38%, #b45309 68%, #ffffff 100%)',
    innerBg: 'linear-gradient(125deg, #211c12 0%, #3a2e18 46%, #17130c 100%)',
    facetTint: 'rgba(255, 255, 255, 0.16)',
    stepColor: '#fef08a',
    rankBg: 'rgba(254, 243, 199, 0.16)',
    outerGlow: 'drop-shadow(0 4px 14px rgba(254, 243, 199, 0.42))',
    sheen: true,
    radiant: true,
    supreme: true
  },
  // Lv.9 盖世英雄：黑金流焰八芒星
  2: {
    rimGrad: 'linear-gradient(120deg, #fef08a 0%, #f59e0b 45%, #78350f 76%, #fde047 100%)',
    innerBg: 'linear-gradient(125deg, #141009 0%, #2b200e 48%, #0d0a06 100%)',
    facetTint: 'rgba(250, 204, 21, 0.14)',
    stepColor: '#facc15',
    rankBg: 'rgba(250, 204, 21, 0.15)',
    outerGlow: 'drop-shadow(0 4px 12px rgba(245, 158, 11, 0.38))',
    sheen: true,
    radiant: true
  },
  // Lv.8 威震一方：黑金绯红晶刃
  3: {
    rimGrad: 'linear-gradient(120deg, #fda4af 0%, #e11d48 45%, #b45309 78%, #fde047 100%)',
    innerBg: 'linear-gradient(125deg, #1f070d 0%, #3d0f1c 48%, #140509 100%)',
    facetTint: 'rgba(251, 113, 133, 0.15)',
    stepColor: '#fda4af',
    rankBg: 'rgba(244, 63, 94, 0.18)',
    outerGlow: 'drop-shadow(0 4px 11px rgba(225, 29, 72, 0.34))',
    sheen: true,
    radiant: false
  },
  // Lv.7 风云人物：紫晶铂金切面
  4: {
    rimGrad: 'linear-gradient(120deg, #f3e8ff 0%, #a855f7 48%, #581c87 82%, #e9d5ff 100%)',
    innerBg: 'linear-gradient(125deg, #160b29 0%, #2f1754 48%, #10081f 100%)',
    facetTint: 'rgba(192, 132, 252, 0.16)',
    stepColor: '#d8b4fe',
    rankBg: 'rgba(168, 85, 247, 0.18)',
    outerGlow: 'drop-shadow(0 3px 10px rgba(168, 85, 247, 0.30))',
    sheen: true,
    radiant: false
  },
  // Lv.6 武林新锐：香槟金琥珀星
  5: {
    rimGrad: 'linear-gradient(120deg, #fef3c7 0%, #f59e0b 50%, #92400e 84%, #fde68a 100%)',
    innerBg: 'linear-gradient(125deg, #241708 0%, #42290e 48%, #170f06 100%)',
    facetTint: 'rgba(251, 191, 36, 0.14)',
    stepColor: '#fcd34d',
    rankBg: 'rgba(245, 158, 11, 0.16)',
    outerGlow: 'drop-shadow(0 3px 9px rgba(217, 119, 6, 0.28))',
    sheen: true,
    radiant: false
  },
  // Lv.5 独当一面：翡翠绿晶折翼
  6: {
    rimGrad: 'linear-gradient(120deg, #d1fae5 0%, #10b981 50%, #065f46 85%, #a7f3d0 100%)',
    innerBg: 'linear-gradient(125deg, #062119 0%, #0e3d30 50%, #051712 100%)',
    facetTint: 'rgba(52, 211, 153, 0.14)',
    stepColor: '#6ee7b7',
    rankBg: 'rgba(16, 185, 129, 0.16)',
    outerGlow: 'drop-shadow(0 3px 8px rgba(16, 185, 129, 0.24))',
    sheen: false,
    radiant: false
  },
  // Lv.4 声名渐起：冰蓝水晶棱柱
  7: {
    rimGrad: 'linear-gradient(120deg, #e0f2fe 0%, #38bdf8 50%, #0369a1 85%, #bae6fd 100%)',
    innerBg: 'linear-gradient(125deg, #092030 0%, #113a57 50%, #071724 100%)',
    facetTint: 'rgba(56, 189, 248, 0.14)',
    stepColor: '#7dd3fc',
    rankBg: 'rgba(56, 189, 248, 0.16)',
    outerGlow: 'drop-shadow(0 3px 8px rgba(14, 165, 233, 0.22))',
    sheen: false,
    radiant: false
  },
  // Lv.3 崭露头角：精钢双折六棱
  8: {
    rimGrad: 'linear-gradient(120deg, #f8fafc 0%, #94a3b8 52%, #475569 86%, #e2e8f0 100%)',
    innerBg: 'linear-gradient(125deg, #19212e 0%, #2a3647 50%, #121821 100%)',
    facetTint: 'rgba(203, 213, 225, 0.10)',
    stepColor: '#cbd5e1',
    rankBg: 'rgba(148, 163, 184, 0.16)',
    sheen: false,
    radiant: false
  },
  // Lv.2 小有所成：拉丝古铜六棱
  9: {
    rimGrad: 'linear-gradient(120deg, #e6c9ab 0%, #a66c3a 52%, #5c3719 88%, #d4a373 100%)',
    innerBg: 'linear-gradient(125deg, #21170f 0%, #382719 50%, #17100a 100%)',
    facetTint: 'rgba(212, 163, 115, 0.10)',
    stepColor: '#e5b787',
    rankBg: 'rgba(180, 114, 60, 0.18)',
    sheen: false,
    radiant: false
  },
  // Lv.1 初入江湖：哑光铁菱
  10: {
    rimGrad: 'linear-gradient(120deg, #94a3b8 0%, #475569 55%, #1e293b 100%)',
    innerBg: 'linear-gradient(125deg, #181c22 0%, #262c36 52%, #13161b 100%)',
    facetTint: 'rgba(148, 163, 184, 0.08)',
    stepColor: '#94a3b8',
    rankBg: 'rgba(100, 116, 139, 0.18)',
    sheen: false,
    radiant: false
  }
}

export default function RankNameplate({
  achievement,
  skinId = 'skin-10',
  compact = false
}: RankNameplateProps) {
  const pal = TIER_PLATE_PALETTE[achievement.tier] ?? TIER_PLATE_PALETTE[10]
  const cut = compact ? '7px' : '10px'
  const clipPoly = `polygon(${cut} 0, 100% 0, 100% calc(100% - ${cut}), calc(100% - ${cut}) 100%, 0 100%, 0 ${cut})`

  return (
    <div
      style={{ filter: pal.outerGlow }}
      className="inline-flex max-w-full shrink-0"
    >
      {/* 外层切角金属折光边框 */}
      <div
        style={{
          background: pal.rimGrad,
          clipPath: clipPoly,
          padding: '1.5px'
        }}
        className={`inline-flex max-w-full ${pal.radiant ? 'rank-nameplate--radiant' : ''}`}
      >
        {/* 内层切角晶面暗金属主体 */}
        <div
          style={{
            background: pal.innerBg,
            clipPath: clipPoly
          }}
          className={`rank-nameplate relative inline-flex max-w-full flex-nowrap items-center overflow-hidden whitespace-nowrap ${
            pal.sheen ? 'rank-nameplate--sheen' : ''
          } ${pal.supreme ? 'rank-nameplate--supreme' : ''} ${
            compact ? 'gap-1.5 px-2.5 py-1' : 'gap-2 px-3.5 py-1.5'
          }`}
        >
          {/* 几何斜切晶面折光装饰（呼应水晶切面徽章） */}
          <span
            aria-hidden="true"
            style={{
              background: `linear-gradient(112deg, transparent 0%, transparent 56%, ${pal.facetTint} 56%, ${pal.facetTint} 72%, transparent 72%)`
            }}
            className="pointer-events-none absolute inset-0 z-0"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[1px] bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          <AchievementBadgeSvg
            tier={achievement.tier}
            skinId={skinId}
            size={compact ? 26 : 36}
            className="relative z-10 shrink-0"
          />

          <div className="relative z-10 flex shrink-0 flex-nowrap items-baseline gap-1 whitespace-nowrap">
            <span
              className={`whitespace-nowrap font-extrabold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] ${
                compact ? 'text-[11.5px]' : 'text-[13.5px]'
              }`}
            >
              {achievement.tierName}
            </span>
            <span
              style={{ color: pal.stepColor }}
              className={`whitespace-nowrap font-black tracking-wider ${
                compact ? 'text-[10px]' : 'text-[11.5px]'
              }`}
            >
              {achievement.stepLabel}
            </span>
          </div>

          {!compact ? (
            <span
              style={{
                background: pal.rankBg,
                color: pal.stepColor,
                clipPath: 'polygon(4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%, 0 4px)'
              }}
              className="relative z-10 ml-0.5 shrink-0 whitespace-nowrap px-2 py-0.5 text-[9.5px] font-extrabold tracking-wider"
            >
              #{achievement.rank}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  )
}

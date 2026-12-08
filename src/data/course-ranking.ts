/* 培训管理移动端：100 名段位成就体系与全国学习进度排行算法 */

export interface RankTierMeta {
  tier: number // 1 (最高: 登峰造极) ~ 10 (起步: 初入江湖)
  name: string
  color: string
  softBg: string
  mode: 'quota' | 'score' // quota: 高阶限量席位 + 最低分门槛; score: 低阶个人积分保底
  quota?: number // 限量席位数（5 / 10 / 20 / 30）
  rankFrom?: number
  rankTo?: number
  minScore: number
  badgeTag: string
  ruleLabel: string
}

export const RANK_TIERS: readonly RankTierMeta[] = [
  {
    tier: 1,
    name: '登峰造极',
    color: '#f6d28b',
    softBg: 'rgba(246, 210, 139, 0.2)',
    mode: 'quota',
    quota: 5,
    rankFrom: 1,
    rankTo: 5,
    minScore: 1000,
    badgeTag: '限量 5 席',
    ruleLabel: '全国前 5 名 · ≥1000分'
  },
  {
    tier: 2,
    name: '盖世英雄',
    color: '#eab308',
    softBg: 'rgba(234, 179, 8, 0.2)',
    mode: 'quota',
    quota: 10,
    rankFrom: 6,
    rankTo: 15,
    minScore: 850,
    badgeTag: '限量 10 席',
    ruleLabel: '第 6–15 名 · ≥850分'
  },
  {
    tier: 3,
    name: '威震一方',
    color: '#60a5fa',
    softBg: 'rgba(96, 165, 250, 0.2)',
    mode: 'quota',
    quota: 20,
    rankFrom: 16,
    rankTo: 35,
    minScore: 680,
    badgeTag: '限量 20 席',
    ruleLabel: '第 16–35 名 · ≥680分'
  },
  {
    tier: 4,
    name: '风云人物',
    color: '#f05252',
    softBg: 'rgba(240, 82, 82, 0.18)',
    mode: 'quota',
    quota: 30,
    rankFrom: 36,
    rankTo: 65,
    minScore: 520,
    badgeTag: '限量 30 席',
    ruleLabel: '第 36–65 名 · ≥520分'
  },
  {
    tier: 5,
    name: '武林新锐',
    color: '#e879f9',
    softBg: 'rgba(232, 121, 249, 0.18)',
    mode: 'score',
    minScore: 520,
    badgeTag: '积分保底',
    ruleLabel: '满 520 分必升'
  },
  {
    tier: 6,
    name: '独当一面',
    color: '#a855f7',
    softBg: 'rgba(168, 85, 247, 0.18)',
    mode: 'score',
    minScore: 380,
    badgeTag: '积分保底',
    ruleLabel: '满 380 分必升'
  },
  {
    tier: 7,
    name: '声名渐起',
    color: '#5eead4',
    softBg: 'rgba(94, 234, 212, 0.18)',
    mode: 'score',
    minScore: 260,
    badgeTag: '积分保底',
    ruleLabel: '满 260 分必升'
  },
  {
    tier: 8,
    name: '崭露头角',
    color: '#e2b068',
    softBg: 'rgba(226, 176, 104, 0.18)',
    mode: 'score',
    minScore: 150,
    badgeTag: '积分保底',
    ruleLabel: '满 150 分必升'
  },
  {
    tier: 9,
    name: '小有所成',
    color: '#7da6e8',
    softBg: 'rgba(125, 166, 232, 0.18)',
    mode: 'score',
    minScore: 60,
    badgeTag: '积分保底',
    ruleLabel: '满 60 分必升'
  },
  {
    tier: 10,
    name: '初入江湖',
    color: '#cbd5e1',
    softBg: 'rgba(203, 213, 225, 0.14)',
    mode: 'score',
    minScore: 0,
    badgeTag: '默认起步',
    ruleLabel: '0 分起步默认'
  }
] as const

const ROMAN_STEPS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const

export interface AchievementRank {
  rank: number // 1 ~ 100
  tier: number // 1 ~ 10
  tierName: string
  stepLabel: string
  fullTitle: string
  minScore: number
  color: string
  softBg: string
}

function tierOfNationalRank(rank: number): RankTierMeta {
  if (rank <= 5) return RANK_TIERS[0] // 登峰造极 (5席)
  if (rank <= 15) return RANK_TIERS[1] // 盖世英雄 (10席)
  if (rank <= 35) return RANK_TIERS[2] // 威震一方 (20席)
  if (rank <= 65) return RANK_TIERS[3] // 风云人物 (30席)
  if (rank <= 72) return RANK_TIERS[4] // 武林新锐
  if (rank <= 79) return RANK_TIERS[5] // 独当一面
  if (rank <= 85) return RANK_TIERS[6] // 声名渐起
  if (rank <= 91) return RANK_TIERS[7] // 崭露头角
  if (rank <= 96) return RANK_TIERS[8] // 小有所成
  return RANK_TIERS[9] // 初入江湖
}

/**
 * 100 名全国席位映射：
 * - 前 65 名为高阶金字塔限量席位：前5登峰造极 / 6-15盖世英雄 / 16-35威震一方 / 36-65风云人物
 * - 66~100 名对应中低阶个人积分保底成长段位（初入江湖 → 武林新锐）
 */
export const ALL_100_ACHIEVEMENTS: readonly AchievementRank[] = Array.from({ length: 100 }, (_, i) => {
  const rank = i + 1
  const meta = tierOfNationalRank(rank)
  const stepIdx = Math.max(0, Math.min(9, 9 - (i % 10)))
  const stepLabel = ROMAN_STEPS[stepIdx] ?? 'I'
  return {
    rank,
    tier: meta.tier,
    tierName: meta.name,
    stepLabel,
    fullTitle: `${meta.name} · ${stepLabel}`,
    minScore: meta.minScore,
    color: meta.color,
    softBg: meta.softBg
  }
})

export function rankOfScore(score: number): number {
  const s = Math.max(0, score)
  if (s >= 1000) return Math.max(1, 5 - Math.floor((s - 1000) / 80))
  if (s >= 850) return Math.max(6, 15 - Math.floor(((s - 850) / 150) * 9))
  if (s >= 680) return Math.max(16, 35 - Math.floor(((s - 680) / 170) * 19))
  if (s >= 520) return Math.max(36, 65 - Math.floor(((s - 520) / 160) * 29))
  if (s >= 380) return Math.max(73, 79 - Math.floor(((s - 380) / 140) * 6))
  if (s >= 260) return Math.max(80, 85 - Math.floor(((s - 260) / 120) * 5))
  if (s >= 150) return Math.max(86, 91 - Math.floor(((s - 150) / 110) * 5))
  if (s >= 60) return Math.max(92, 96 - Math.floor(((s - 60) / 90) * 4))
  return Math.max(97, 100 - Math.floor((s / 60) * 3))
}

export function achievementOfScore(score: number): AchievementRank {
  const rank = rankOfScore(score)
  return ALL_100_ACHIEVEMENTS[rank - 1] ?? ALL_100_ACHIEVEMENTS[99]
}

export interface LearnerScoreResult {
  score: number // 三维度累积总分（无满分封顶，谁分高谁排前面）
  durationScore: number // 课程时长累积积分（每 10 秒 +2 分）
  durationRate: number // 单节时长平均达标率 (%)
  totalStudySeconds: number // 累计有效学习秒数
  coverageScore: number // 课程覆盖累积积分（每学 1 节 +25 分）
  coverageRate: number // 课程覆盖率 (%)
  startedCount: number // 已学习课程节数
  totalItems: number // 总课程节数
  streakScore: number // 学习打卡累积积分（每打卡 1 天 +30 分）
  streakRate: number // 本周打卡率 (%)
  checkedDaysCount: number // 已打卡天数
  rank: number // 1 ~ 100
  beatPercent: number // 超越全国百分比 (e.g. 68.4)
  achievement: AchievementRank
  nextAchievement: AchievementRank | null
}

/**
 * 排行算法（三维度累积积分制，无“学满 100 分”限制，谁总分高谁上榜）：
 * 总分 = 课程时长分（每累计学习 10 秒 +2 分）+ 课程覆盖分（每学 1 节 +25 分）+ 学习打卡分（每打卡 1 天 +30 分）
 */
export function computeLearnerRanking(params: {
  totalItems: number
  itemDurationRatios: number[]
  startedCount: number
  checkedDaysCount: number
  totalStudySeconds?: number
}): LearnerScoreResult {
  const {
    totalItems,
    itemDurationRatios,
    startedCount,
    checkedDaysCount,
    totalStudySeconds = 0
  } = params

  const avgDurationRatio =
    totalItems > 0
      ? itemDurationRatios.reduce((sum, r) => sum + Math.max(0, Math.min(1, r)), 0) / totalItems
      : 0
  const durationRate = Math.round(avgDurationRatio * 100)
  const durationScore = Math.floor(Math.max(0, totalStudySeconds) / 10) * 2

  const safeStarted = Math.max(0, startedCount)
  const coverageRatio = totalItems > 0 ? Math.min(1, safeStarted / totalItems) : 0
  const coverageRate = Math.round(coverageRatio * 100)
  const coverageScore = safeStarted * 25

  const safeDays = Math.max(0, checkedDaysCount)
  const streakRatio = Math.min(1, safeDays / 7)
  const streakRate = Math.round(streakRatio * 100)
  const streakScore = safeDays * 30

  const score = durationScore + coverageScore + streakScore

  const rank = rankOfScore(score)
  const achievement = ALL_100_ACHIEVEMENTS[rank - 1] ?? ALL_100_ACHIEVEMENTS[99]
  const nextAchievement = rank > 1 ? (ALL_100_ACHIEVEMENTS[rank - 2] ?? null) : null

  /* S 型分布曲线映射为「超越全国百分之几」 */
  const normalized = Math.min(1.2, score / 1000)
  const sCurve = 1 / (1 + Math.exp(-5.2 * (normalized - 0.42)))
  const beatPercent =
    score === 0 ? 5.0 : Number(Math.min(99.9, Math.max(8.0, sCurve * 100)).toFixed(1))

  return {
    score,
    durationScore,
    durationRate,
    totalStudySeconds,
    coverageScore,
    coverageRate,
    startedCount: safeStarted,
    totalItems,
    streakScore,
    streakRate,
    checkedDaysCount: safeDays,
    rank,
    beatPercent,
    achievement,
    nextAchievement
  }
}

export interface NationalPeer {
  id: string
  name: string
  store: string
  score: number
}

export const NATIONAL_PEERS: readonly NationalPeer[] = [
  { id: 'p1', name: '林知夏', store: '昆明南屏街旗舰店', score: 1280 },
  { id: 'p2', name: '陈思远', store: '成都春熙路店', score: 1120 },
  { id: 'p3', name: '张若晴', store: '大理古城一店', score: 960 },
  { id: 'p4', name: '周子昂', store: '深圳海岸城店', score: 820 },
  { id: 'p5', name: '王一诺', store: '杭州湖滨银泰店', score: 680 },
  { id: 'p6', name: '李沐言', store: '重庆观音桥店', score: 540 },
  { id: 'p7', name: '赵嘉诚', store: '西安大雁塔店', score: 410 },
  { id: 'p8', name: '孙语桐', store: '丽江束河店', score: 290 },
  { id: 'p9', name: '吴浩然', store: '贵阳花果园店', score: 170 },
  { id: 'p10', name: '郑安琪', store: '南宁万象城店', score: 80 }
]

/* 培训管理移动端：5 阶段成就体系与全国学习进度排行算法 */

export interface RankTierMeta {
  tier: number // 1 (最高: 典范) ~ 5 (起步: 初阶)
  stageNo: number // 1 (初阶) ~ 5 (典范)
  stageCode: string // I ~ V
  material: string // 曜石 / 精钢 / 琥珀 / 黑金 / 铂钻
  name: string
  color: string
  softBg: string
  mode: 'quota' | 'score' // quota: 高阶限量席位 + 最低分门槛; score: 个人积分达标晋级
  quota?: number // 限量席位数（5 / 15）
  rankFrom?: number
  rankTo?: number
  minScore: number
  badgeTag: string
  ruleLabel: string
  intro: string
}

export const RANK_TIERS: readonly RankTierMeta[] = [
  {
    tier: 1,
    stageNo: 5,
    stageCode: 'V',
    material: '铂钻',
    name: '典范',
    color: '#F5E6C8',
    softBg: 'rgba(245, 230, 200, 0.16)',
    mode: 'quota',
    quota: 5,
    rankFrom: 1,
    rankTo: 5,
    minScore: 900,
    badgeTag: '全国前 5',
    ruleLabel: '全国前 5 名 · ≥900 分',
    intro: '最高荣誉席位，授予全国综合学习分与执行力俱佳的标杆门店代表。'
  },
  {
    tier: 2,
    stageNo: 4,
    stageCode: 'IV',
    material: '黑金',
    name: '大师',
    color: '#D4A853',
    softBg: 'rgba(212, 168, 83, 0.16)',
    mode: 'quota',
    quota: 15,
    rankFrom: 6,
    rankTo: 20,
    minScore: 560,
    badgeTag: '全国前 20',
    ruleLabel: '第 6–20 名 · ≥560 分',
    intro: '具备完整的门店运营与带教能力，处于全国领先梯队。'
  },
  {
    tier: 3,
    stageNo: 3,
    stageCode: 'III',
    material: '琥珀',
    name: '精进',
    color: '#D9A760',
    softBg: 'rgba(217, 167, 96, 0.16)',
    mode: 'score',
    minScore: 300,
    badgeTag: '积分晋级',
    ruleLabel: '满 300 分晋级',
    intro: '核心课程与日常打卡均保持高完成度，可独立承担日常标准执行。'
  },
  {
    tier: 4,
    stageNo: 2,
    stageCode: 'II',
    material: '精钢',
    name: '进阶',
    color: '#CBD5E1',
    softBg: 'rgba(203, 213, 225, 0.14)',
    mode: 'score',
    minScore: 120,
    badgeTag: '积分晋级',
    ruleLabel: '满 120 分晋级',
    intro: '已掌握基础 SOP 与课件规范，正在稳步积累实操经验。'
  },
  {
    tier: 5,
    stageNo: 1,
    stageCode: 'I',
    material: '曜石',
    name: '初阶',
    color: '#94A3B8',
    softBg: 'rgba(148, 163, 184, 0.14)',
    mode: 'score',
    minScore: 0,
    badgeTag: '默认起步',
    ruleLabel: '0 分起步',
    intro: '完成账号激活后的默认起点，开启云阿蛮门店学习之旅。'
  }
] as const

export interface AchievementRank {
  rank: number // 1 ~ 100
  tier: number // 1 ~ 5
  stageNo: number // 1 ~ 5
  tierName: string
  stepLabel: string // I ~ V
  fullTitle: string
  minScore: number
  color: string
  softBg: string
}

function tierOfNationalRank(rank: number): RankTierMeta {
  if (rank <= 5) return RANK_TIERS[0] // 典范 (5席)
  if (rank <= 20) return RANK_TIERS[1] // 大师 (15席)
  if (rank <= 45) return RANK_TIERS[2] // 精进
  if (rank <= 75) return RANK_TIERS[3] // 进阶
  return RANK_TIERS[4] // 初阶
}

/**
 * 100 名全国席位映射（5 阶段）：
 * - 前 20 名为高阶限量席位：前 5 典范 / 6–20 大师
 * - 21–100 名对应个人积分达标阶段：初阶 → 进阶 → 精进
 */
export const ALL_100_ACHIEVEMENTS: readonly AchievementRank[] = Array.from({ length: 100 }, (_, i) => {
  const rank = i + 1
  const meta = tierOfNationalRank(rank)
  return {
    rank,
    tier: meta.tier,
    stageNo: meta.stageNo,
    tierName: meta.name,
    stepLabel: meta.stageCode,
    fullTitle: `${meta.name} · ${meta.stageCode}`,
    minScore: meta.minScore,
    color: meta.color,
    softBg: meta.softBg
  }
})

export function rankOfScore(score: number): number {
  const s = Math.max(0, score)
  if (s >= 900) return Math.max(1, 5 - Math.floor((s - 900) / 100))
  if (s >= 560) return Math.max(6, 20 - Math.floor(((s - 560) / 340) * 14))
  if (s >= 300) return Math.max(21, 45 - Math.floor(((s - 300) / 260) * 24))
  if (s >= 120) return Math.max(46, 75 - Math.floor(((s - 120) / 180) * 29))
  return Math.max(76, 100 - Math.floor((s / 120) * 24))
}

export function achievementOfScore(score: number): AchievementRank {
  const rank = rankOfScore(score)
  return ALL_100_ACHIEVEMENTS[rank - 1] ?? ALL_100_ACHIEVEMENTS[99]
}

export interface LearnerScoreResult {
  score: number // 三维度累积总分（无满分封顶）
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
  beatPercent: number // 超越全国百分比
  achievement: AchievementRank
  nextTier: RankTierMeta | null
  nextAchievement: AchievementRank | null
}

/**
 * 排行算法（三维度累积积分制）：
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
  const currentTierIdx = RANK_TIERS.findIndex((t) => t.tier === achievement.tier)
  const nextTier = currentTierIdx > 0 ? RANK_TIERS[currentTierIdx - 1] : null
  const nextAchievement = nextTier
    ? (ALL_100_ACHIEVEMENTS.find((a) => a.tier === nextTier.tier) ?? null)
    : null

  const normalized = Math.min(1.2, score / 900)
  const sCurve = 1 / (1 + Math.exp(-5.0 * (normalized - 0.42)))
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
    nextTier,
    nextAchievement
  }
}

export interface NationalPeer {
  id: string
  name: string
  store: string
  score: number
}

/* 已清空演示虚拟榜单人员，后续接入真实学员学习积分 */
export const NATIONAL_PEERS: readonly NationalPeer[] = []

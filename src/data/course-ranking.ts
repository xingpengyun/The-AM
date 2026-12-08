/* 培训管理移动端：100 名段位成就体系与全国学习进度排行算法 */

export interface RankTierMeta {
  tier: number // 1 (最高: 登峰造极) ~ 10 (起步: 初入江湖)
  name: string
  color: string
  softBg: string
}

export const RANK_TIERS: readonly RankTierMeta[] = [
  { tier: 1, name: '登峰造极', color: '#f6d28b', softBg: 'rgba(246, 210, 139, 0.2)' },
  { tier: 2, name: '盖世英雄', color: '#eab308', softBg: 'rgba(234, 179, 8, 0.2)' },
  { tier: 3, name: '威震一方', color: '#60a5fa', softBg: 'rgba(96, 165, 250, 0.2)' },
  { tier: 4, name: '风云人物', color: '#f05252', softBg: 'rgba(240, 82, 82, 0.18)' },
  { tier: 5, name: '武林新锐', color: '#e879f9', softBg: 'rgba(232, 121, 249, 0.18)' },
  { tier: 6, name: '独当一面', color: '#a855f7', softBg: 'rgba(168, 85, 247, 0.18)' },
  { tier: 7, name: '声名渐起', color: '#5eead4', softBg: 'rgba(94, 234, 212, 0.18)' },
  { tier: 8, name: '崭露头角', color: '#e2b068', softBg: 'rgba(226, 176, 104, 0.18)' },
  { tier: 9, name: '小有所成', color: '#7da6e8', softBg: 'rgba(125, 166, 232, 0.18)' },
  { tier: 10, name: '初入江湖', color: '#cbd5e1', softBg: 'rgba(203, 213, 225, 0.14)' }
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

/**
 * 100 个成就名次：10 大境界 × 每境界 10 阶（I ~ X）
 * 第 100 名为「初入江湖 · I」（0 分即可解锁），第 1 名为「登峰造极 · X」（99~100 分）
 */
export const ALL_100_ACHIEVEMENTS: readonly AchievementRank[] = Array.from({ length: 100 }, (_, i) => {
  const rank = i + 1 // 1..100
  const tierIdx = Math.floor(i / 10) // 0..9 (0 = 登峰造极, 9 = 初入江湖)
  const meta = RANK_TIERS[tierIdx] ?? RANK_TIERS[9]
  const stepIdx = 9 - (i % 10) // rank 1 -> X, rank 10 -> I
  const stepLabel = ROMAN_STEPS[stepIdx] ?? 'I'
  const minScore = Math.max(0, 100 - rank)
  return {
    rank,
    tier: meta.tier,
    tierName: meta.name,
    stepLabel,
    fullTitle: `${meta.name} · ${stepLabel}`,
    minScore,
    color: meta.color,
    softBg: meta.softBg
  }
})

export interface LearnerScoreResult {
  score: number // 0 ~ 100 综合学习分（满分 100）
  durationScore: number // 0 ~ 50 课程时长分
  durationRate: number // 0 ~ 100 单节时长平均达标率
  totalStudySeconds: number // 累计有效学习秒数
  coverageScore: number // 0 ~ 30 课程覆盖分
  coverageRate: number // 0 ~ 100 课程覆盖率
  startedCount: number // 已学习课程节数
  totalItems: number // 总课程节数
  streakScore: number // 0 ~ 20 学习打卡分
  streakRate: number // 0 ~ 100 本周打卡率
  checkedDaysCount: number // 本周已打卡天数（0 ~ 7）
  rank: number // 1 ~ 100
  beatPercent: number // 超越全国百分比 (e.g. 68.4)
  achievement: AchievementRank
  nextAchievement: AchievementRank | null
}

/**
 * 排行算法（满分 100 分，谁总分高谁排前面）：
 * 综合学习分 = 课程时长分（满分 50 分）+ 课程覆盖分（满分 30 分）+ 学习打卡分（满分 20 分）
 * - 课程时长分：每节课独立计算 min(1, 已学秒数 / 达标秒数) 后取平均 × 50（防单节挂机刷分）
 * - 课程覆盖分：已学课程节数 / 总课程节数 × 30
 * - 学习打卡分：本周打卡天数 / 7 × 20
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
  const durationScore = Math.round(avgDurationRatio * 50)

  const clampedStarted = Math.max(0, Math.min(totalItems, startedCount))
  const coverageRatio = totalItems > 0 ? clampedStarted / totalItems : 0
  const coverageRate = Math.round(coverageRatio * 100)
  const coverageScore = Math.round(coverageRatio * 30)

  const clampedDays = Math.max(0, Math.min(7, checkedDaysCount))
  const streakRatio = clampedDays / 7
  const streakRate = Math.round(streakRatio * 100)
  const streakScore = Math.round(streakRatio * 20)

  const score = Math.max(0, Math.min(100, durationScore + coverageScore + streakScore))

  const rank = Math.max(1, Math.min(100, 100 - Math.floor(score * 0.99)))
  const achievement = ALL_100_ACHIEVEMENTS[rank - 1] ?? ALL_100_ACHIEVEMENTS[99]
  const nextAchievement = rank > 1 ? (ALL_100_ACHIEVEMENTS[rank - 2] ?? null) : null

  /* S 型分布曲线映射为「超越全国百分之几」 */
  const normalized = score / 100
  const sCurve = 1 / (1 + Math.exp(-5.2 * (normalized - 0.42)))
  const beatPercent =
    score === 0 ? 5.0 : Number(Math.min(99.8, Math.max(8.0, sCurve * 100)).toFixed(1))

  return {
    score,
    durationScore,
    durationRate,
    totalStudySeconds,
    coverageScore,
    coverageRate,
    startedCount: clampedStarted,
    totalItems,
    streakScore,
    streakRate,
    checkedDaysCount: clampedDays,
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
  { id: 'p1', name: '林知夏', store: '昆明南屏街旗舰店', score: 98 },
  { id: 'p2', name: '陈思远', store: '成都春熙路店', score: 94 },
  { id: 'p3', name: '张若晴', store: '大理古城一店', score: 89 },
  { id: 'p4', name: '周子昂', store: '深圳海岸城店', score: 82 },
  { id: 'p5', name: '王一诺', store: '杭州湖滨银泰店', score: 75 },
  { id: 'p6', name: '李沐言', store: '重庆观音桥店', score: 66 },
  { id: 'p7', name: '赵嘉诚', store: '西安大雁塔店', score: 54 },
  { id: 'p8', name: '孙语桐', store: '丽江束河店', score: 41 },
  { id: 'p9', name: '吴浩然', store: '贵阳花果园店', score: 28 },
  { id: 'p10', name: '郑安琪', store: '南宁万象城店', score: 15 }
]

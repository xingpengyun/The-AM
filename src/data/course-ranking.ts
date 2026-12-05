/* 培训管理移动端：100 名段位成就体系与全国学习进度排行算法 */

export interface RankTierMeta {
  tier: number // 1 (最高: 创世至尊) ~ 10 (起步: 无名新兵)
  name: string
  color: string
  softBg: string
}

export const RANK_TIERS: readonly RankTierMeta[] = [
  { tier: 1, name: '创世至尊', color: '#d9ff3f', softBg: 'rgba(217, 255, 63, 0.18)' },
  { tier: 2, name: '寰宇霸主', color: '#a78bfa', softBg: 'rgba(167, 139, 250, 0.2)' },
  { tier: 3, name: '万域之王', color: '#60a5fa', softBg: 'rgba(96, 165, 250, 0.2)' },
  { tier: 4, name: '不朽传说', color: '#34d399', softBg: 'rgba(52, 211, 153, 0.18)' },
  { tier: 5, name: '绝代宗师', color: '#fbbf24', softBg: 'rgba(251, 191, 36, 0.18)' },
  { tier: 6, name: '一方豪杰', color: '#fb7185', softBg: 'rgba(251, 113, 133, 0.18)' },
  { tier: 7, name: '行家里手', color: '#38bdf8', softBg: 'rgba(56, 189, 248, 0.18)' },
  { tier: 8, name: '初露锋芒', color: '#c084fc', softBg: 'rgba(192, 132, 252, 0.18)' },
  { tier: 9, name: '踏路行者', color: '#94a3b8', softBg: 'rgba(148, 163, 184, 0.18)' },
  { tier: 10, name: '无名新兵', color: '#cbd5e1', softBg: 'rgba(203, 213, 225, 0.14)' }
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
 * 第 100 名为「无名新兵 · I」（0 分即可解锁），第 1 名为「创世至尊 · X」（99~100 分）
 */
export const ALL_100_ACHIEVEMENTS: readonly AchievementRank[] = Array.from({ length: 100 }, (_, i) => {
  const rank = i + 1 // 1..100
  const tierIdx = Math.floor(i / 10) // 0..9 (0 = 创世至尊, 9 = 无名新兵)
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
  score: number // 0 ~ 100 综合学习力分
  avgProgress: number // 0 ~ 100 平均课件进度
  durationRate: number // 0 ~ 100 文件学习时长达标率
  totalStudySeconds: number // 累计有效学习秒数
  coverageRate: number // 0 ~ 100 课程覆盖率
  streakRate: number // 0 ~ 100 打卡活跃率
  rank: number // 1 ~ 100
  beatPercent: number // 超越全国百分比 (e.g. 68.4)
  achievement: AchievementRank
  nextAchievement: AchievementRank | null
}

/**
 * 排行算法：
 * 综合学习力分 = 平均课件进度 × 45% + 文件学习时长达标率 × 25% + 课程覆盖率 × 15% + 打卡活跃率 × 15%
 */
export function computeLearnerRanking(params: {
  totalItems: number
  progressValues: number[]
  startedCount: number
  checkedDaysCount: number
  totalStudySeconds?: number
  targetStudySeconds?: number
}): LearnerScoreResult {
  const {
    totalItems,
    progressValues,
    startedCount,
    checkedDaysCount,
    totalStudySeconds = 0,
    targetStudySeconds = 0
  } = params

  const avgProgress =
    totalItems > 0
      ? Math.round(progressValues.reduce((sum, v) => sum + Math.max(0, Math.min(100, v)), 0) / totalItems)
      : 0

  const durationRate =
    targetStudySeconds > 0
      ? Math.min(100, Math.round((totalStudySeconds / targetStudySeconds) * 100))
      : 0

  const coverageRate =
    totalItems > 0 ? Math.min(100, Math.round((startedCount / totalItems) * 100)) : 0

  const streakRate = Math.min(100, Math.round((checkedDaysCount / 7) * 100))

  const rawScore = Math.round(
    avgProgress * 0.45 + durationRate * 0.25 + coverageRate * 0.15 + streakRate * 0.15
  )
  const score = Math.max(0, Math.min(100, rawScore))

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
    avgProgress,
    durationRate,
    totalStudySeconds,
    coverageRate,
    streakRate,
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

/* 培训管理移动端：10 套「现代电竞晶面 × 精工金属」主题皮肤（与 10 枚水晶切面徽章一一对应） */

export interface CourseSkin {
  id: string
  tier: number // 10 (Lv.1 初入江湖) -> 1 (Lv.10 登峰造极)
  setNo: number // 1 ~ 10
  /** 繁体大写阶位标识（壹階 ~ 拾階） */
  stageLabel: string
  /** 皮肤主题短名（展示于横幅胶囊内） */
  shortName: string
  tierName: string
  name: string
  subtitle: string
  swatches: [string, string, string]
  screenBg: string
  bezelBg: string
  bezelRing: string
  silkTint: string
  vars: {
    '--ios-bg': string
    '--ios-surface': string
    '--ios-surface-2': string
    '--ios-ink': string
    '--ios-ink-2': string
    '--ios-ink-3': string
    '--ios-border': string
    '--ios-orange': string
    '--ios-lime': string
    '--ios-lime-soft': string
    '--ios-hero-bg': string
    '--ios-hero-border': string
    '--ios-hero-shadow': string
  }
}

export const DEFAULT_POP_SKIN: CourseSkin = {
  id: 'skin-default',
  tier: 10,
  setNo: 0,
  stageLabel: '默認',
  shortName: '清透白昼',
  tierName: '默认风格',
  name: '清透白昼｜经典默认',
  subtitle: '默认清爽白底 · 液态玻璃质感 + 轮播与双列画廊卡片',
  swatches: ['#dbe3f0', '#ffffff', '#4f46e5'],
  screenBg:
    'radial-gradient(circle at 86% 6%, rgba(99, 102, 241, 0.14) 0%, transparent 44%), radial-gradient(circle at 50% 100%, rgba(79, 70, 229, 0.22) 0%, transparent 54%), linear-gradient(180deg, #e9eef6 0%, #dce4f1 50%, #98a8c6 100%)',
  bezelBg: '#0b0e17',
  bezelRing: '#2d3348',
  silkTint: 'rgba(99, 102, 241, 0.10)',
  vars: {
    '--ios-bg': '#dce4f1',
    '--ios-surface': 'rgba(255, 255, 255, 0.92)',
    '--ios-surface-2': '#eef2f7',
    '--ios-ink': '#0f172a',
    '--ios-ink-2': '#334155',
    '--ios-ink-3': '#64748b',
    '--ios-border': 'rgba(15, 23, 42, 0.08)',
    '--ios-orange': '#4f46e5',
    '--ios-lime': '#d9ff3f',
    '--ios-lime-soft': 'rgba(217, 255, 63, 0.24)',
    '--ios-hero-bg': 'linear-gradient(135deg, #5b4cf5 0%, #3d24a8 100%)',
    '--ios-hero-border': 'rgba(167, 139, 250, 0.34)',
    '--ios-hero-shadow': '0 10px 26px -8px rgba(79, 70, 229, 0.46)'
  }
}

export const COURSE_SKINS: readonly CourseSkin[] = [
  {
    id: 'skin-10',
    tier: 10,
    setNo: 1,
    stageLabel: '壹階',
    shortName: '黑铁棱境',
    tierName: '初入江湖',
    name: '初入江湖 · 黑铁棱境',
    subtitle: '哑光拉丝铁菱 · 克制冷灰精工质感画布',
    swatches: ['#f1f3f6', '#475569', '#94a3b8'],
    screenBg:
      'radial-gradient(circle at 84% 10%, rgba(148, 163, 184, 0.24) 0%, transparent 48%), linear-gradient(180deg, #f4f6f9 0%, #e7ebf0 58%, #dce2ea 100%)',
    bezelBg: '#eceff4',
    bezelRing: '#94a3b8',
    silkTint: 'rgba(71, 85, 105, 0.12)',
    vars: {
      '--ios-bg': '#eef1f5',
      '--ios-surface': 'rgba(255, 255, 255, 0.88)',
      '--ios-surface-2': 'rgba(226, 232, 240, 0.9)',
      '--ios-ink': '#1e293b',
      '--ios-ink-2': '#475569',
      '--ios-ink-3': '#64748b',
      '--ios-border': 'rgba(71, 85, 105, 0.2)',
      '--ios-orange': '#475569',
      '--ios-lime': '#334155',
      '--ios-lime-soft': 'rgba(71, 85, 105, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #475569 0%, #1e293b 65%, #64748b 100%)',
      '--ios-hero-border': 'rgba(203, 213, 225, 0.42)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(30, 41, 59, 0.36)'
    }
  },
  {
    id: 'skin-9',
    tier: 9,
    setNo: 2,
    stageLabel: '貳階',
    shortName: '古铜熔铸',
    tierName: '小有所成',
    name: '小有所成 · 古铜熔铸',
    subtitle: '拉丝古铜六棱 · 沉稳暖铜金属暗境',
    swatches: ['#1d1610', '#8c5a32', '#d4a373'],
    screenBg:
      'radial-gradient(circle at 80% 14%, rgba(212, 163, 115, 0.24) 0%, transparent 46%), radial-gradient(circle at 18% 82%, rgba(140, 90, 50, 0.24) 0%, transparent 50%), linear-gradient(180deg, #1a140f 0%, #261c14 58%, #140f0b 100%)',
    bezelBg: '#120d0a',
    bezelRing: '#8c5a32',
    silkTint: 'rgba(212, 163, 115, 0.14)',
    vars: {
      '--ios-bg': '#1b140f',
      '--ios-surface': 'rgba(38, 28, 20, 0.84)',
      '--ios-surface-2': 'rgba(54, 40, 28, 0.88)',
      '--ios-ink': '#fef3e7',
      '--ios-ink-2': '#e6c9ab',
      '--ios-ink-3': '#a8896c',
      '--ios-border': 'rgba(212, 163, 115, 0.28)',
      '--ios-orange': '#b0723c',
      '--ios-lime': '#e5b787',
      '--ios-lime-soft': 'rgba(212, 163, 115, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #7c4d27 0%, #3b2412 58%, #a66c3a 100%)',
      '--ios-hero-border': 'rgba(229, 183, 135, 0.44)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(124, 77, 39, 0.5)'
    }
  },
  {
    id: 'skin-8',
    tier: 8,
    setNo: 3,
    stageLabel: '參階',
    shortName: '精银锋芒',
    tierName: '崭露头角',
    name: '崭露头角 · 精银锋芒',
    subtitle: '精钢双折六棱 · 锐利冷银抛光切面',
    swatches: ['#f4f7fb', '#64748b', '#cbd5e1'],
    screenBg:
      'radial-gradient(circle at 86% 10%, rgba(203, 213, 225, 0.42) 0%, transparent 48%), radial-gradient(circle at 14% 88%, rgba(148, 163, 184, 0.26) 0%, transparent 50%), linear-gradient(180deg, #f8fafc 0%, #edf2f7 58%, #e2e8f0 100%)',
    bezelBg: '#eef2f6',
    bezelRing: '#94a3b8',
    silkTint: 'rgba(100, 116, 139, 0.12)',
    vars: {
      '--ios-bg': '#f1f5f9',
      '--ios-surface': 'rgba(255, 255, 255, 0.9)',
      '--ios-surface-2': 'rgba(226, 232, 240, 0.92)',
      '--ios-ink': '#0f172a',
      '--ios-ink-2': '#334155',
      '--ios-ink-3': '#64748b',
      '--ios-border': 'rgba(100, 116, 139, 0.24)',
      '--ios-orange': '#334155',
      '--ios-lime': '#1e293b',
      '--ios-lime-soft': 'rgba(100, 116, 139, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #64748b 0%, #334155 56%, #94a3b8 100%)',
      '--ios-hero-border': 'rgba(226, 232, 240, 0.6)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(51, 65, 85, 0.36)'
    }
  },
  {
    id: 'skin-7',
    tier: 7,
    setNo: 4,
    stageLabel: '肆階',
    shortName: '冰晶澄境',
    tierName: '声名渐起',
    name: '声名渐起 · 冰晶澄境',
    subtitle: '冰蓝水晶棱柱 · 清澈冰川折射画布',
    swatches: ['#ecf8ff', '#0284c7', '#7dd3fc'],
    screenBg:
      'radial-gradient(circle at 82% 10%, rgba(56, 189, 248, 0.30) 0%, transparent 48%), radial-gradient(circle at 18% 84%, rgba(125, 211, 252, 0.26) 0%, transparent 50%), linear-gradient(180deg, #f3fbff 0%, #e1f4fe 58%, #d2eefc 100%)',
    bezelBg: '#e8f6fe',
    bezelRing: '#7dd3fc',
    silkTint: 'rgba(14, 165, 233, 0.14)',
    vars: {
      '--ios-bg': '#ebf8ff',
      '--ios-surface': 'rgba(255, 255, 255, 0.88)',
      '--ios-surface-2': 'rgba(224, 242, 254, 0.92)',
      '--ios-ink': '#082f49',
      '--ios-ink-2': '#0369a1',
      '--ios-ink-3': '#3885b3',
      '--ios-border': 'rgba(14, 165, 233, 0.24)',
      '--ios-orange': '#0284c7',
      '--ios-lime': '#0369a1',
      '--ios-lime-soft': 'rgba(14, 165, 233, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #0284c7 0%, #075985 60%, #38bdf8 100%)',
      '--ios-hero-border': 'rgba(186, 230, 253, 0.52)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(2, 132, 199, 0.42)'
    }
  },
  {
    id: 'skin-6',
    tier: 6,
    setNo: 5,
    stageLabel: '伍階',
    shortName: '翡翠钛翼',
    tierName: '独当一面',
    name: '独当一面 · 翡翠钛翼',
    subtitle: '翡翠绿晶折翼 · 碧玉棱镜与钛银光感',
    swatches: ['#ecfdf5', '#059669', '#6ee7b7'],
    screenBg:
      'radial-gradient(circle at 82% 10%, rgba(16, 185, 129, 0.28) 0%, transparent 48%), radial-gradient(circle at 18% 86%, rgba(52, 211, 153, 0.22) 0%, transparent 50%), linear-gradient(180deg, #f2fdf8 0%, #e0f7ee 58%, #d0f2e5 100%)',
    bezelBg: '#e8faf2',
    bezelRing: '#6ee7b7',
    silkTint: 'rgba(5, 150, 105, 0.14)',
    vars: {
      '--ios-bg': '#ecfdf5',
      '--ios-surface': 'rgba(255, 255, 255, 0.88)',
      '--ios-surface-2': 'rgba(209, 250, 229, 0.92)',
      '--ios-ink': '#022c22',
      '--ios-ink-2': '#065f46',
      '--ios-ink-3': '#2d8268',
      '--ios-border': 'rgba(16, 185, 129, 0.26)',
      '--ios-orange': '#059669',
      '--ios-lime': '#047857',
      '--ios-lime-soft': 'rgba(16, 185, 129, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #059669 0%, #065f46 60%, #10b981 100%)',
      '--ios-hero-border': 'rgba(167, 243, 208, 0.5)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(5, 150, 105, 0.42)'
    }
  },
  {
    id: 'skin-5',
    tier: 5,
    setNo: 6,
    stageLabel: '陸階',
    shortName: '琥珀金星',
    tierName: '武林新锐',
    name: '武林新锐 · 琥珀金星',
    subtitle: '香槟金琥珀星 · 暖金晶核与丝绒白金画布',
    swatches: ['#fffbeb', '#d97706', '#fcd34d'],
    screenBg:
      'radial-gradient(circle at 82% 8%, rgba(251, 191, 36, 0.28) 0%, transparent 46%), radial-gradient(circle at 18% 84%, rgba(217, 119, 6, 0.18) 0%, transparent 50%), linear-gradient(180deg, #fffdf5 0%, #fef4db 56%, #faeac4 100%)',
    bezelBg: '#fef8e7',
    bezelRing: '#f59e0b',
    silkTint: 'rgba(217, 119, 6, 0.14)',
    vars: {
      '--ios-bg': '#fffbeb',
      '--ios-surface': 'rgba(255, 255, 255, 0.88)',
      '--ios-surface-2': 'rgba(254, 243, 199, 0.92)',
      '--ios-ink': '#451a03',
      '--ios-ink-2': '#92400e',
      '--ios-ink-3': '#b47435',
      '--ios-border': 'rgba(217, 119, 6, 0.26)',
      '--ios-orange': '#d97706',
      '--ios-lime': '#b45309',
      '--ios-lime-soft': 'rgba(245, 158, 11, 0.16)',
      '--ios-hero-bg': 'linear-gradient(135deg, #d97706 0%, #92400e 58%, #f59e0b 100%)',
      '--ios-hero-border': 'rgba(253, 230, 138, 0.56)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(217, 119, 6, 0.42)'
    }
  },
  {
    id: 'skin-4',
    tier: 4,
    setNo: 7,
    stageLabel: '柒階',
    shortName: '紫钻棱光',
    tierName: '风云人物',
    name: '风云人物 · 紫钻棱光',
    subtitle: '紫晶铂金切面 · 皇家紫钻与冷银暗境',
    swatches: ['#170c29', '#7c3aed', '#d8b4fe'],
    screenBg:
      'radial-gradient(circle at 80% 12%, rgba(168, 85, 247, 0.30) 0%, transparent 46%), radial-gradient(circle at 20% 86%, rgba(124, 58, 237, 0.28) 0%, transparent 52%), linear-gradient(180deg, #160b29 0%, #241242 54%, #10081f 100%)',
    bezelBg: '#0f071c',
    bezelRing: '#8b5cf6',
    silkTint: 'rgba(168, 85, 247, 0.16)',
    vars: {
      '--ios-bg': '#160b29',
      '--ios-surface': 'rgba(34, 18, 62, 0.84)',
      '--ios-surface-2': 'rgba(48, 26, 86, 0.88)',
      '--ios-ink': '#faf5ff',
      '--ios-ink-2': '#e9d5ff',
      '--ios-ink-3': '#a78bfa',
      '--ios-border': 'rgba(192, 132, 252, 0.34)',
      '--ios-orange': '#7c3aed',
      '--ios-lime': '#d8b4fe',
      '--ios-lime-soft': 'rgba(192, 132, 252, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #7c3aed 0%, #4c1d95 56%, #9333ea 100%)',
      '--ios-hero-border': 'rgba(216, 180, 254, 0.48)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(124, 58, 237, 0.56)'
    }
  },
  {
    id: 'skin-3',
    tier: 3,
    setNo: 8,
    stageLabel: '捌階',
    shortName: '绯耀晶刃',
    tierName: '威震一方',
    name: '威震一方 · 绯耀晶刃',
    subtitle: '黑金绯红晶刃 · 红宝石棱镜与黑金刃光',
    swatches: ['#1d080d', '#be123c', '#fbbf24'],
    screenBg:
      'radial-gradient(circle at 82% 12%, rgba(225, 29, 72, 0.30) 0%, transparent 46%), radial-gradient(circle at 18% 84%, rgba(245, 158, 11, 0.20) 0%, transparent 48%), linear-gradient(180deg, #1d080d 0%, #300d17 56%, #130508 100%)',
    bezelBg: '#120407',
    bezelRing: '#be123c',
    silkTint: 'rgba(225, 29, 72, 0.16)',
    vars: {
      '--ios-bg': '#1d080d',
      '--ios-surface': 'rgba(42, 12, 20, 0.84)',
      '--ios-surface-2': 'rgba(60, 18, 28, 0.88)',
      '--ios-ink': '#fff1f2',
      '--ios-ink-2': '#fecdd3',
      '--ios-ink-3': '#c47b8c',
      '--ios-border': 'rgba(251, 113, 133, 0.34)',
      '--ios-orange': '#e11d48',
      '--ios-lime': '#fbbf24',
      '--ios-lime-soft': 'rgba(251, 191, 36, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #be123c 0%, #6b0a22 56%, #b45309 100%)',
      '--ios-hero-border': 'rgba(253, 164, 175, 0.48)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(190, 18, 60, 0.56)'
    }
  },
  {
    id: 'skin-2',
    tier: 2,
    setNo: 9,
    stageLabel: '玖階',
    shortName: '黑金星阵',
    tierName: '盖世英雄',
    name: '盖世英雄 · 黑金星阵',
    subtitle: '黑金流焰八芒星 · 暗曜熔金星芒法阵',
    swatches: ['#0c0a07', '#b45309', '#facc15'],
    screenBg:
      'radial-gradient(circle at 22% 16%, rgba(245, 158, 11, 0.28) 0%, transparent 46%), radial-gradient(circle at 82% 82%, rgba(250, 204, 21, 0.20) 0%, transparent 48%), linear-gradient(180deg, #120e08 0%, #0b0906 58%, #18120a 100%)',
    bezelBg: '#070604',
    bezelRing: '#b45309',
    silkTint: 'rgba(245, 158, 11, 0.16)',
    vars: {
      '--ios-bg': '#0c0a07',
      '--ios-surface': 'rgba(24, 19, 12, 0.86)',
      '--ios-surface-2': 'rgba(38, 30, 18, 0.90)',
      '--ios-ink': '#fefce8',
      '--ios-ink-2': '#fde68a',
      '--ios-ink-3': '#b59a62',
      '--ios-border': 'rgba(251, 191, 36, 0.38)',
      '--ios-orange': '#d97706',
      '--ios-lime': '#fde047',
      '--ios-lime-soft': 'rgba(250, 204, 21, 0.20)',
      '--ios-hero-bg': 'linear-gradient(135deg, #854d0e 0%, #261807 52%, #ca8a04 100%)',
      '--ios-hero-border': 'rgba(253, 224, 71, 0.52)',
      '--ios-hero-shadow': '0 12px 30px -8px rgba(217, 119, 6, 0.52)'
    }
  },
  {
    id: 'skin-1',
    tier: 1,
    setNo: 10,
    stageLabel: '拾階',
    shortName: '辉光圣殿',
    tierName: '登峰造极',
    name: '登峰造极 · 辉光圣殿',
    subtitle: '铂钻纯白十六芒星耀 · 至臻铂金钻辉殿堂',
    swatches: ['#141210', '#fef3c7', '#ffffff'],
    screenBg:
      'radial-gradient(circle at 50% 12%, rgba(255, 255, 255, 0.24) 0%, transparent 46%), radial-gradient(circle at 82% 84%, rgba(253, 224, 71, 0.22) 0%, transparent 50%), linear-gradient(180deg, #1b1710 0%, #100e0a 58%, #211c13 100%)',
    bezelBg: '#090806',
    bezelRing: '#e5cf94',
    silkTint: 'rgba(254, 243, 199, 0.18)',
    vars: {
      '--ios-bg': '#12100c',
      '--ios-surface': 'rgba(29, 25, 19, 0.86)',
      '--ios-surface-2': 'rgba(44, 38, 28, 0.90)',
      '--ios-ink': '#ffffff',
      '--ios-ink-2': '#fef3c7',
      '--ios-ink-3': '#c4b592',
      '--ios-border': 'rgba(254, 243, 199, 0.44)',
      '--ios-orange': '#ca8a04',
      '--ios-lime': '#fef08a',
      '--ios-lime-soft': 'rgba(254, 243, 199, 0.22)',
      '--ios-hero-bg': 'linear-gradient(135deg, #785a1c 0%, #241c0d 50%, #b59245 100%)',
      '--ios-hero-border': 'rgba(255, 255, 255, 0.55)',
      '--ios-hero-shadow': '0 12px 32px -8px rgba(254, 243, 199, 0.42)'
    }
  }
] as const

export const SKIN_STORAGE_KEY = 'bonbon:learner-active-skin'

export function readActiveSkinId(): string {
  try {
    return window.localStorage.getItem(SKIN_STORAGE_KEY) ?? 'skin-default'
  } catch {
    return 'skin-default'
  }
}

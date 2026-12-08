/* 培训管理移动端：10 套场景化意境主题皮肤（白丁 → 圣贤） */

export interface CourseSkin {
  id: string
  tier: number // 10 (白丁) -> 1 (圣贤)
  setNo: number // 1 ~ 10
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
  tierName: '默认风格',
  name: '清透白昼｜经典默认',
  subtitle: '默认清爽白底 · 液态玻璃质感 + 轮播与双列画廊卡片',
  swatches: ['#f5f7fb', '#ffffff', '#4f46e5'],
  screenBg:
    'radial-gradient(circle at 86% 6%, rgba(99, 102, 241, 0.08) 0%, transparent 46%), linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
  bezelBg: '#0b0e17',
  bezelRing: '#2d3348',
  silkTint: 'rgba(99, 102, 241, 0.08)',
  vars: {
    '--ios-bg': '#f5f7fb',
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
    tierName: '初入江湖',
    name: '初入江湖 · 晨雾竹篱',
    subtitle: '清晨薄雾远山、翠竹篱笆与石灯剪影 · 清新雅致浅绿画布',
    swatches: ['#eef5ef', '#2f6f4e', '#94b89f'],
    screenBg:
      'radial-gradient(circle at 82% 10%, rgba(134, 197, 156, 0.32) 0%, transparent 48%), linear-gradient(180deg, #f4f9f4 0%, #e4efe6 58%, #d7e7dc 100%)',
    bezelBg: '#edf4ee',
    bezelRing: '#a5c4ae',
    silkTint: 'rgba(47, 111, 78, 0.14)',
    vars: {
      '--ios-bg': '#edf5ee',
      '--ios-surface': 'rgba(255, 255, 255, 0.86)',
      '--ios-surface-2': 'rgba(224, 239, 228, 0.92)',
      '--ios-ink': '#162920',
      '--ios-ink-2': '#3d5c4c',
      '--ios-ink-3': '#6b8778',
      '--ios-border': 'rgba(47, 111, 78, 0.22)',
      '--ios-orange': '#2f6f4e',
      '--ios-lime': '#23593d',
      '--ios-lime-soft': 'rgba(47, 111, 78, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #2f6f4e 0%, #1d4a34 62%, #3a7c5c 100%)',
      '--ios-hero-border': 'rgba(167, 224, 190, 0.42)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(35, 89, 61, 0.42)'
    }
  },
  {
    id: 'skin-9',
    tier: 9,
    setNo: 2,
    tierName: '小有所成',
    name: '小有所成 · 雨窗青灯',
    subtitle: '江南夜雨冰裂窗棂、暖黄书灯与檐下雨丝 · 静谧青夜读书境',
    swatches: ['#101c2e', '#243c5e', '#f4c675'],
    screenBg:
      'radial-gradient(circle at 78% 18%, rgba(244, 198, 117, 0.22) 0%, transparent 42%), radial-gradient(circle at 18% 82%, rgba(56, 114, 178, 0.28) 0%, transparent 52%), linear-gradient(180deg, #0d1726 0%, #14243b 60%, #0b1320 100%)',
    bezelBg: '#09111d',
    bezelRing: '#355075',
    silkTint: 'rgba(244, 198, 117, 0.14)',
    vars: {
      '--ios-bg': '#0e192a',
      '--ios-surface': 'rgba(20, 35, 58, 0.82)',
      '--ios-surface-2': 'rgba(30, 50, 82, 0.88)',
      '--ios-ink': '#f1f5f9',
      '--ios-ink-2': '#cbd5e1',
      '--ios-ink-3': '#7f97b8',
      '--ios-border': 'rgba(147, 197, 253, 0.24)',
      '--ios-orange': '#3b82f6',
      '--ios-lime': '#f4c675',
      '--ios-lime-soft': 'rgba(244, 198, 117, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #21406e 0%, #122544 58%, #3c4d69 100%)',
      '--ios-hero-border': 'rgba(244, 198, 117, 0.42)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(15, 35, 68, 0.7)'
    }
  },
  {
    id: 'skin-8',
    tier: 8,
    setNo: 3,
    tierName: '崭露头角',
    name: '崭露头角 · 曲水流觞',
    subtitle: '暮春落樱垂柳、曲水清波与浮觞雅集 · 温柔粉玉春景',
    swatches: ['#fdf3f2', '#d95d75', '#f2b8c2'],
    screenBg:
      'radial-gradient(circle at 86% 10%, rgba(244, 143, 165, 0.28) 0%, transparent 48%), radial-gradient(circle at 14% 88%, rgba(167, 224, 210, 0.26) 0%, transparent 50%), linear-gradient(180deg, #fff8f7 0%, #faeae8 60%, #f5e2e0 100%)',
    bezelBg: '#fdf2f1',
    bezelRing: '#e2aeb6',
    silkTint: 'rgba(217, 93, 117, 0.12)',
    vars: {
      '--ios-bg': '#fdf3f2',
      '--ios-surface': 'rgba(255, 252, 252, 0.86)',
      '--ios-surface-2': 'rgba(248, 228, 228, 0.92)',
      '--ios-ink': '#331820',
      '--ios-ink-2': '#6e3b49',
      '--ios-ink-3': '#9e6b78',
      '--ios-border': 'rgba(217, 93, 117, 0.24)',
      '--ios-orange': '#c94a65',
      '--ios-lime': '#b53955',
      '--ios-lime-soft': 'rgba(217, 93, 117, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #c94a65 0%, #8f2d47 58%, #b85b52 100%)',
      '--ios-hero-border': 'rgba(252, 200, 210, 0.48)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(185, 58, 86, 0.4)'
    }
  },
  {
    id: 'skin-7',
    tier: 7,
    setNo: 4,
    tierName: '声名渐起',
    name: '声名渐起 · 枫桥夜泊',
    subtitle: '拱桥剪影、漫天红枫、江面渔火与残月 · 诗意秋夜绛暮',
    swatches: ['#1c1122', '#c2410c', '#f59e0b'],
    screenBg:
      'radial-gradient(circle at 80% 14%, rgba(245, 158, 11, 0.24) 0%, transparent 44%), radial-gradient(circle at 22% 76%, rgba(194, 65, 12, 0.26) 0%, transparent 50%), linear-gradient(180deg, #1b1021 0%, #2a1728 52%, #130c19 100%)',
    bezelBg: '#120a16',
    bezelRing: '#7c3a2d',
    silkTint: 'rgba(245, 158, 11, 0.14)',
    vars: {
      '--ios-bg': '#1b1021',
      '--ios-surface': 'rgba(38, 22, 42, 0.82)',
      '--ios-surface-2': 'rgba(56, 32, 54, 0.88)',
      '--ios-ink': '#fff7ed',
      '--ios-ink-2': '#fed7aa',
      '--ios-ink-3': '#b88b7d',
      '--ios-border': 'rgba(251, 146, 60, 0.3)',
      '--ios-orange': '#d95b26',
      '--ios-lime': '#fbbf24',
      '--ios-lime-soft': 'rgba(251, 191, 36, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #9a3412 0%, #581c2e 56%, #b45309 100%)',
      '--ios-hero-border': 'rgba(253, 186, 116, 0.44)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(154, 52, 18, 0.56)'
    }
  },
  {
    id: 'skin-6',
    tier: 6,
    setNo: 5,
    tierName: '独当一面',
    name: '独当一面 · 松雪寒梅',
    subtitle: '冬岭银雪、苍枝红梅与飘雪微尘 · 清冷高洁玉雪景',
    swatches: ['#eef4f9', '#3b658a', '#c9384a'],
    screenBg:
      'radial-gradient(circle at 84% 12%, rgba(147, 197, 253, 0.28) 0%, transparent 46%), linear-gradient(180deg, #f5f9fd 0%, #e6f0f8 58%, #dce8f3 100%)',
    bezelBg: '#edf4fa',
    bezelRing: '#b4cade',
    silkTint: 'rgba(59, 101, 138, 0.14)',
    vars: {
      '--ios-bg': '#eef4f9',
      '--ios-surface': 'rgba(255, 255, 255, 0.86)',
      '--ios-surface-2': 'rgba(222, 236, 248, 0.92)',
      '--ios-ink': '#122438',
      '--ios-ink-2': '#3c5b7a',
      '--ios-ink-3': '#6f8ba6',
      '--ios-border': 'rgba(59, 101, 138, 0.24)',
      '--ios-orange': '#2f5d87',
      '--ios-lime': '#c9384a',
      '--ios-lime-soft': 'rgba(201, 56, 74, 0.12)',
      '--ios-hero-bg': 'linear-gradient(135deg, #325e86 0%, #1d3c5c 62%, #593346 100%)',
      '--ios-hero-border': 'rgba(186, 218, 245, 0.46)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(34, 68, 104, 0.4)'
    }
  },
  {
    id: 'skin-5',
    tier: 5,
    setNo: 6,
    tierName: '武林新锐',
    name: '武林新锐 · 烟波画舫',
    subtitle: '千里江山青绿叠嶂、孤舟烟波与飞雁 · 宋画青绿长卷',
    swatches: ['#edf6f3', '#1d7a6e', '#c89b4b'],
    screenBg:
      'radial-gradient(circle at 82% 8%, rgba(200, 155, 75, 0.22) 0%, transparent 44%), radial-gradient(circle at 18% 84%, rgba(45, 168, 152, 0.24) 0%, transparent 50%), linear-gradient(180deg, #f6faf7 0%, #e4f2ee 56%, #d4eae4 100%)',
    bezelBg: '#edf6f3',
    bezelRing: '#99c9be',
    silkTint: 'rgba(29, 122, 110, 0.14)',
    vars: {
      '--ios-bg': '#edf6f3',
      '--ios-surface': 'rgba(255, 255, 255, 0.86)',
      '--ios-surface-2': 'rgba(218, 240, 234, 0.92)',
      '--ios-ink': '#0e2926',
      '--ios-ink-2': '#2d5c56',
      '--ios-ink-3': '#5e8a84',
      '--ios-border': 'rgba(29, 122, 110, 0.24)',
      '--ios-orange': '#1d7a6e',
      '--ios-lime': '#b5842e',
      '--ios-lime-soft': 'rgba(200, 155, 75, 0.16)',
      '--ios-hero-bg': 'linear-gradient(135deg, #1b7267 0%, #104945 60%, #4d6748 100%)',
      '--ios-hero-border': 'rgba(212, 180, 112, 0.48)',
      '--ios-hero-shadow': '0 10px 26px -8px rgba(21, 94, 86, 0.42)'
    }
  },
  {
    id: 'skin-4',
    tier: 4,
    setNo: 7,
    tierName: '风云人物',
    name: '风云人物 · 绛帐藏书',
    subtitle: '朱漆宫墙书阁、雕花拱门与鎏金书卷 · 端庄典雅丹阙风',
    swatches: ['#210b0e', '#9e1f2c', '#e6b86a'],
    screenBg:
      'radial-gradient(circle at 80% 10%, rgba(230, 184, 106, 0.22) 0%, transparent 44%), radial-gradient(circle at 18% 88%, rgba(158, 31, 44, 0.34) 0%, transparent 52%), linear-gradient(180deg, #240c10 0%, #381218 54%, #18070a 100%)',
    bezelBg: '#160608',
    bezelRing: '#8a5a32',
    silkTint: 'rgba(230, 184, 106, 0.14)',
    vars: {
      '--ios-bg': '#210b0e',
      '--ios-surface': 'rgba(48, 16, 22, 0.84)',
      '--ios-surface-2': 'rgba(68, 22, 30, 0.88)',
      '--ios-ink': '#fef7ed',
      '--ios-ink-2': '#f3d5a5',
      '--ios-ink-3': '#b88a7a',
      '--ios-border': 'rgba(230, 184, 106, 0.34)',
      '--ios-orange': '#b91c2e',
      '--ios-lime': '#f2c97d',
      '--ios-lime-soft': 'rgba(242, 201, 125, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #9e1f2c 0%, #5c1019 56%, #8a561e 100%)',
      '--ios-hero-border': 'rgba(242, 201, 125, 0.48)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(158, 31, 44, 0.56)'
    }
  },
  {
    id: 'skin-3',
    tier: 3,
    setNo: 8,
    tierName: '威震一方',
    name: '威震一方 · 长城烽云',
    subtitle: '巍峨长城烽台、翻涌云海与玄青天穹 · 雄浑苍茫山河境',
    swatches: ['#0a1624', '#1e4e79', '#60a5fa'],
    screenBg:
      'radial-gradient(circle at 82% 12%, rgba(96, 165, 250, 0.24) 0%, transparent 46%), radial-gradient(circle at 20% 82%, rgba(234, 179, 8, 0.16) 0%, transparent 48%), linear-gradient(180deg, #091421 0%, #11263d 56%, #07101b 100%)',
    bezelBg: '#060d16',
    bezelRing: '#2d5780',
    silkTint: 'rgba(96, 165, 250, 0.15)',
    vars: {
      '--ios-bg': '#0a1624',
      '--ios-surface': 'rgba(15, 32, 54, 0.84)',
      '--ios-surface-2': 'rgba(24, 48, 78, 0.88)',
      '--ios-ink': '#f0f7ff',
      '--ios-ink-2': '#bfdbfe',
      '--ios-ink-3': '#6c8fb5',
      '--ios-border': 'rgba(96, 165, 250, 0.3)',
      '--ios-orange': '#2563eb',
      '--ios-lime': '#7dd3fc',
      '--ios-lime-soft': 'rgba(125, 211, 252, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #1d4ed8 0%, #102a54 58%, #1e4e79 100%)',
      '--ios-hero-border': 'rgba(147, 197, 253, 0.44)',
      '--ios-hero-shadow': '0 12px 28px -8px rgba(29, 78, 216, 0.5)'
    }
  },
  {
    id: 'skin-2',
    tier: 2,
    setNo: 9,
    tierName: '盖世英雄',
    name: '盖世英雄 · 紫微星穹',
    subtitle: '浑天仪星轨、北斗七星连线与紫渊星河 · 浩瀚星象宗师境',
    swatches: ['#0d0920', '#6d28d9', '#eab308'],
    screenBg:
      'radial-gradient(circle at 20% 16%, rgba(168, 85, 247, 0.28) 0%, transparent 46%), radial-gradient(circle at 84% 20%, rgba(234, 179, 8, 0.2) 0%, transparent 44%), radial-gradient(circle at 50% 90%, rgba(56, 189, 248, 0.22) 0%, transparent 52%), #0b071a',
    bezelBg: '#060410',
    bezelRing: '#6d3b9e',
    silkTint: 'rgba(168, 85, 247, 0.16)',
    vars: {
      '--ios-bg': '#0b071a',
      '--ios-surface': 'rgba(22, 16, 48, 0.82)',
      '--ios-surface-2': 'rgba(36, 26, 76, 0.88)',
      '--ios-ink': '#faf5ff',
      '--ios-ink-2': '#e9d5ff',
      '--ios-ink-3': '#9a8ec4',
      '--ios-border': 'rgba(192, 132, 252, 0.34)',
      '--ios-orange': '#7c3aed',
      '--ios-lime': '#fde047',
      '--ios-lime-soft': 'rgba(253, 224, 71, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #6d28d9 0%, #31126b 52%, #854d0e 100%)',
      '--ios-hero-border': 'rgba(250, 204, 21, 0.45)',
      '--ios-hero-shadow': '0 12px 30px -8px rgba(109, 40, 217, 0.56)'
    }
  },
  {
    id: 'skin-1',
    tier: 1,
    setNo: 10,
    tierName: '登峰造极',
    name: '登峰造极 · 昆仑曦光',
    subtitle: '昆仑圣峰金曦破晓、祥云纹海与万丈光芒 · 至臻黑金圣境',
    swatches: ['#090705', '#d4a348', '#fef08a'],
    screenBg:
      'radial-gradient(circle at 50% 14%, rgba(250, 204, 21, 0.28) 0%, transparent 48%), radial-gradient(circle at 16% 86%, rgba(180, 83, 9, 0.22) 0%, transparent 50%), linear-gradient(180deg, #120d06 0%, #090705 58%, #161007 100%)',
    bezelBg: '#050403',
    bezelRing: '#a17822',
    silkTint: 'rgba(250, 204, 21, 0.16)',
    vars: {
      '--ios-bg': '#090705',
      '--ios-surface': 'rgba(24, 19, 12, 0.86)',
      '--ios-surface-2': 'rgba(40, 31, 19, 0.9)',
      '--ios-ink': '#fefce8',
      '--ios-ink-2': '#fde68a',
      '--ios-ink-3': '#ad9458',
      '--ios-border': 'rgba(246, 210, 139, 0.4)',
      '--ios-orange': '#b45309',
      '--ios-lime': '#facc15',
      '--ios-lime-soft': 'rgba(250, 204, 21, 0.2)',
      '--ios-hero-bg': 'linear-gradient(135deg, #69460e 0%, #241705 50%, #9a6b18 100%)',
      '--ios-hero-border': 'rgba(254, 240, 138, 0.55)',
      '--ios-hero-shadow': '0 12px 32px -8px rgba(212, 163, 72, 0.48)'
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

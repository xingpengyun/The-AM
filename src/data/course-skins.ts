/* 培训管理移动端：10 套主题皮肤与成就徽章套装（套 1 ~ 套 10） */

export interface CourseSkin {
  id: string
  tier: number // 10 (基础默认套) -> 1 (至尊压轴套)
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
    '--ios-lime-soft': 'rgba(217, 255, 63, 0.24)'
  }
}

export const COURSE_SKINS: readonly CourseSkin[] = [
  {
    id: 'skin-10',
    tier: 10,
    setNo: 1,
    tierName: '无名新兵',
    name: '无名新兵',
    subtitle: '深空宇宙、星轨与银河 · 银蓝卡片配金色星轨边框',
    swatches: ['#060b18', '#1e2e4e', '#e6c46a'],
    screenBg:
      'radial-gradient(circle at 86% 6%, rgba(230, 196, 106, 0.14) 0%, transparent 45%), radial-gradient(circle at 18% 92%, rgba(96, 165, 250, 0.18) 0%, transparent 50%), #060b18',
    bezelBg: '#040711',
    bezelRing: '#35486e',
    silkTint: 'rgba(230, 196, 106, 0.12)',
    vars: {
      '--ios-bg': '#060b18',
      '--ios-surface': 'rgba(16, 26, 48, 0.9)',
      '--ios-surface-2': 'rgba(30, 46, 78, 0.9)',
      '--ios-ink': '#f8fafc',
      '--ios-ink-2': '#cbd5e1',
      '--ios-ink-3': '#7c8db0',
      '--ios-border': 'rgba(230, 196, 106, 0.34)',
      '--ios-orange': '#2563eb',
      '--ios-lime': '#e6c46a',
      '--ios-lime-soft': 'rgba(230, 196, 106, 0.16)'
    }
  },
  {
    id: 'skin-9',
    tier: 9,
    setNo: 2,
    tierName: '踏路行者',
    name: '踏路行者',
    subtitle: '宣纸质感、竹简卡片与木纹边框 · 朱砂印章点缀',
    swatches: ['#f6f2e8', '#1f4e3d', '#8c6239'],
    screenBg:
      'radial-gradient(circle at 88% 8%, rgba(31, 78, 61, 0.1) 0%, transparent 46%), linear-gradient(180deg, #f8f4ea 0%, #f3eee2 100%)',
    bezelBg: '#f6f2e8',
    bezelRing: '#c4ab89',
    silkTint: 'rgba(140, 98, 57, 0.12)',
    vars: {
      '--ios-bg': '#f6f2e8',
      '--ios-surface': 'rgba(255, 252, 245, 0.95)',
      '--ios-surface-2': '#ebe3d3',
      '--ios-ink': '#1e2420',
      '--ios-ink-2': '#4a554e',
      '--ios-ink-3': '#7f7567',
      '--ios-border': 'rgba(140, 98, 57, 0.28)',
      '--ios-orange': '#1f4e3d',
      '--ios-lime': '#b43c2c',
      '--ios-lime-soft': 'rgba(180, 60, 44, 0.12)'
    }
  },
  {
    id: 'skin-8',
    tier: 8,
    setNo: 3,
    tierName: '初露锋芒',
    name: '初露锋芒',
    subtitle: '金榜米黄底、卷轴卡片与金色榜纹 · 朱红印章质感',
    swatches: ['#fbf4df', '#b91c1c', '#b45309'],
    screenBg:
      'radial-gradient(circle at 86% 6%, rgba(217, 119, 6, 0.16) 0%, transparent 48%), linear-gradient(180deg, #fdf7e6 0%, #f8eed4 100%)',
    bezelBg: '#fbf4df',
    bezelRing: '#d4a348',
    silkTint: 'rgba(185, 28, 28, 0.1)',
    vars: {
      '--ios-bg': '#fbf4df',
      '--ios-surface': 'rgba(255, 251, 240, 0.95)',
      '--ios-surface-2': '#f2e3c2',
      '--ios-ink': '#2c150c',
      '--ios-ink-2': '#6b3e24',
      '--ios-ink-3': '#99734c',
      '--ios-border': 'rgba(212, 163, 72, 0.42)',
      '--ios-orange': '#b91c1c',
      '--ios-lime': '#b45309',
      '--ios-lime-soft': 'rgba(180, 83, 9, 0.14)'
    }
  },
  {
    id: 'skin-7',
    tier: 7,
    setNo: 4,
    tierName: '行家里手',
    name: '行家里手',
    subtitle: '水墨山水底、深青卡片配古铜框 · 砚台形沉稳按钮',
    swatches: ['#0c1718', '#152829', '#b8864a'],
    screenBg:
      'radial-gradient(circle at 84% 10%, rgba(184, 134, 74, 0.16) 0%, transparent 46%), radial-gradient(circle at 20% 90%, rgba(45, 95, 93, 0.24) 0%, transparent 52%), #0c1718',
    bezelBg: '#070f10',
    bezelRing: '#7c5d36',
    silkTint: 'rgba(184, 134, 74, 0.14)',
    vars: {
      '--ios-bg': '#0c1718',
      '--ios-surface': 'rgba(19, 36, 38, 0.92)',
      '--ios-surface-2': 'rgba(29, 52, 54, 0.92)',
      '--ios-ink': '#f1f5f4',
      '--ios-ink-2': '#b8cbc9',
      '--ios-ink-3': '#6c8785',
      '--ios-border': 'rgba(184, 134, 74, 0.36)',
      '--ios-orange': '#235957',
      '--ios-lime': '#d4a362',
      '--ios-lime-soft': 'rgba(212, 163, 98, 0.16)'
    }
  },
  {
    id: 'skin-6',
    tier: 6,
    setNo: 5,
    tierName: '一方豪杰',
    name: '一方豪杰',
    subtitle: '月白浅青云纹、半透云阶卡片 · 温润玉质按钮',
    swatches: ['#eef5f8', '#ffffff', '#4f8da6'],
    screenBg:
      'radial-gradient(circle at 84% 8%, rgba(125, 185, 208, 0.22) 0%, transparent 48%), linear-gradient(180deg, #f3f9fc 0%, #e9f2f7 100%)',
    bezelBg: '#f4f9fc',
    bezelRing: '#c2d8e4',
    silkTint: 'rgba(79, 141, 166, 0.14)',
    vars: {
      '--ios-bg': '#eef5f8',
      '--ios-surface': 'rgba(255, 255, 255, 0.84)',
      '--ios-surface-2': 'rgba(226, 239, 246, 0.9)',
      '--ios-ink': '#162936',
      '--ios-ink-2': '#4a6b80',
      '--ios-ink-3': '#7f9aad',
      '--ios-border': 'rgba(125, 185, 208, 0.32)',
      '--ios-orange': '#4f8da6',
      '--ios-lime': '#367591',
      '--ios-lime-soft': 'rgba(79, 141, 166, 0.14)'
    }
  },
  {
    id: 'skin-5',
    tier: 5,
    setNo: 6,
    tierName: '绝代宗师',
    name: '绝代宗师',
    subtitle: '明亮白金学院风、浅蓝信息区 · 金色细线柔光边框',
    swatches: ['#f6f8fc', '#e8f1ff', '#d4a843'],
    screenBg:
      'radial-gradient(circle at 86% 6%, rgba(212, 168, 67, 0.14) 0%, transparent 45%), linear-gradient(180deg, #ffffff 0%, #f2f6fc 100%)',
    bezelBg: '#ffffff',
    bezelRing: '#d9c89e',
    silkTint: 'rgba(59, 130, 246, 0.12)',
    vars: {
      '--ios-bg': '#f6f8fc',
      '--ios-surface': '#ffffff',
      '--ios-surface-2': '#e8f1ff',
      '--ios-ink': '#0f1d36',
      '--ios-ink-2': '#42597a',
      '--ios-ink-3': '#7c90ad',
      '--ios-border': 'rgba(212, 168, 67, 0.34)',
      '--ios-orange': '#2563eb',
      '--ios-lime': '#c4962e',
      '--ios-lime-soft': 'rgba(212, 168, 67, 0.14)'
    }
  },
  {
    id: 'skin-4',
    tier: 4,
    setNo: 7,
    tierName: '不朽传说',
    name: '不朽传说',
    subtitle: '渐变海面、水晶质感卡片与浪纹边框 · 贝壳水滴按钮',
    swatches: ['#071b24', '#0e7490', '#5eead4'],
    screenBg:
      'radial-gradient(circle at 86% 8%, rgba(94, 234, 212, 0.22) 0%, transparent 48%), radial-gradient(circle at 18% 92%, rgba(14, 116, 144, 0.28) 0%, transparent 52%), #071b24',
    bezelBg: '#041218',
    bezelRing: '#1b5e6e',
    silkTint: 'rgba(45, 212, 191, 0.16)',
    vars: {
      '--ios-bg': '#071b24',
      '--ios-surface': 'rgba(13, 42, 54, 0.84)',
      '--ios-surface-2': 'rgba(20, 62, 78, 0.88)',
      '--ios-ink': '#f0fdfa',
      '--ios-ink-2': '#99f6e4',
      '--ios-ink-3': '#5ca3a3',
      '--ios-border': 'rgba(94, 234, 212, 0.28)',
      '--ios-orange': '#0891b2',
      '--ios-lime': '#5eead4',
      '--ios-lime-soft': 'rgba(94, 234, 212, 0.16)'
    }
  },
  {
    id: 'skin-3',
    tier: 3,
    setNo: 8,
    tierName: '万域之王',
    name: '万域之王',
    subtitle: '清新自然底色、叶脉卡片与青玉边框 · 叶片轻盈按钮',
    swatches: ['#f1f8f4', '#ffffff', '#10b981'],
    screenBg:
      'radial-gradient(circle at 86% 6%, rgba(16, 185, 129, 0.18) 0%, transparent 48%), linear-gradient(180deg, #ecf7f0 0%, #f4faf6 100%)',
    bezelBg: '#ffffff',
    bezelRing: '#99d5bd',
    silkTint: 'rgba(16, 185, 129, 0.14)',
    vars: {
      '--ios-bg': '#f1f8f4',
      '--ios-surface': 'rgba(255, 255, 255, 0.94)',
      '--ios-surface-2': '#e0f2e8',
      '--ios-ink': '#072a1c',
      '--ios-ink-2': '#2b614b',
      '--ios-ink-3': '#699985',
      '--ios-border': 'rgba(16, 185, 129, 0.26)',
      '--ios-orange': '#059669',
      '--ios-lime': '#10b981',
      '--ios-lime-soft': 'rgba(16, 185, 129, 0.14)'
    }
  },
  {
    id: 'skin-2',
    tier: 2,
    setNo: 9,
    tierName: '寰宇霸主',
    name: '寰宇霸主',
    subtitle: '限定流光渐变、琉璃质感卡片 · 虹光折射边框',
    swatches: ['#0a081c', '#ec4899', '#38bdf8'],
    screenBg:
      'radial-gradient(circle at 16% 12%, rgba(236, 72, 153, 0.26) 0%, transparent 45%), radial-gradient(circle at 86% 14%, rgba(56, 189, 248, 0.24) 0%, transparent 48%), radial-gradient(circle at 52% 96%, rgba(139, 92, 246, 0.28) 0%, transparent 56%), #0a081c',
    bezelBg: '#050410',
    bezelRing: '#6d3b9e',
    silkTint: 'rgba(236, 72, 153, 0.16)',
    vars: {
      '--ios-bg': '#0a081c',
      '--ios-surface': 'rgba(19, 17, 46, 0.84)',
      '--ios-surface-2': 'rgba(32, 28, 72, 0.88)',
      '--ios-ink': '#ffffff',
      '--ios-ink-2': '#f5d0fe',
      '--ios-ink-3': '#9490c4',
      '--ios-border': 'rgba(244, 114, 182, 0.34)',
      '--ios-orange': '#a855f7',
      '--ios-lime': '#38bdf8',
      '--ios-lime-soft': 'rgba(56, 189, 248, 0.18)'
    }
  },
  {
    id: 'skin-1',
    tier: 1,
    setNo: 10,
    tierName: '创世至尊',
    name: '创世至尊',
    subtitle: '玄黑至尊底色、黑金卡片与创世符文边框 · 金属铭刻质感',
    swatches: ['#070606', '#ca8a04', '#991b1b'],
    screenBg:
      'radial-gradient(circle at 84% 8%, rgba(250, 204, 21, 0.22) 0%, transparent 46%), radial-gradient(circle at 20% 94%, rgba(153, 27, 27, 0.22) 0%, transparent 54%), #070606',
    bezelBg: '#040303',
    bezelRing: '#85641b',
    silkTint: 'rgba(250, 204, 21, 0.14)',
    vars: {
      '--ios-bg': '#070606',
      '--ios-surface': 'rgba(20, 17, 13, 0.92)',
      '--ios-surface-2': 'rgba(34, 28, 20, 0.94)',
      '--ios-ink': '#fefce8',
      '--ios-ink-2': '#fde047',
      '--ios-ink-3': '#a38d52',
      '--ios-border': 'rgba(234, 179, 8, 0.38)',
      '--ios-orange': '#991b1b',
      '--ios-lime': '#facc15',
      '--ios-lime-soft': 'rgba(250, 204, 21, 0.18)'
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

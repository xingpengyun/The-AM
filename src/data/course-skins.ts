import type { CollectorThemeId } from '@/components/CollectorThemeLayer'

/* 培训管理移动端：10 阶典藏版主题皮肤（LV.1 Raw Drafting Paper → LV.10 Celestial Prism） */

export interface CourseSkin {
  id: string
  /** 对应 collectorThemes.css 的 data-collector-theme / data-theme 值 */
  collectorTheme?: CollectorThemeId
  tier: number // 10 (LV.1) -> 1 (LV.10)
  setNo: number // 1 ~ 10
  stageLabel: string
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
  tier: 5,
  setNo: 0,
  stageLabel: '深色',
  shortName: '曜石深色',
  tierName: '曜石深色',
  name: '云阿蛮｜曜石深色',
  subtitle: 'OLED 纯黑画布 · 无边框暗卡 · 品牌靛蓝',
  swatches: ['#09090b', '#1a1a1d', '#637bff'],
  screenBg: '#09090b',
  bezelBg: '#0b0b0d',
  bezelRing: '#26262b',
  silkTint: 'rgba(99, 123, 255, 0.12)',
  vars: {
    '--ios-bg': '#09090b',
    '--ios-surface': '#1a1a1d',
    '--ios-surface-2': '#242428',
    '--ios-ink': '#ffffff',
    '--ios-ink-2': 'rgba(255, 255, 255, 0.68)',
    '--ios-ink-3': 'rgba(255, 255, 255, 0.44)',
    '--ios-border': 'rgba(255, 255, 255, 0.08)',
    '--ios-orange': '#637bff',
    '--ios-lime': '#637bff',
    '--ios-lime-soft': 'rgba(99, 123, 255, 0.16)',
    '--ios-hero-bg': 'linear-gradient(145deg, #1a1a1f 0%, #101014 100%)',
    '--ios-hero-border': 'rgba(255, 255, 255, 0.08)',
    '--ios-hero-shadow': '0 20px 44px -20px rgba(0, 0, 0, 0.72)'
  }
}

export const LIGHT_EDITORIAL_SKIN: CourseSkin = {
  id: 'skin-default-light',
  tier: 5,
  setNo: 0,
  stageLabel: '浅色',
  shortName: '极简浅色',
  tierName: '极简浅色',
  name: '云阿蛮｜极简浅色',
  subtitle: 'SnowUI 中性灰画布 · 无边框白卡 · 品牌靛蓝',
  swatches: ['#f4f4f5', '#ffffff', '#4f46e5'],
  screenBg: '#f4f4f5',
  bezelBg: '#e4e4e7',
  bezelRing: '#d4d4d8',
  silkTint: 'rgba(79, 70, 229, 0.08)',
  vars: {
    '--ios-bg': '#f4f4f5',
    '--ios-surface': '#ffffff',
    '--ios-surface-2': '#ebecef',
    '--ios-ink': '#18181b',
    '--ios-ink-2': '#52525b',
    '--ios-ink-3': '#71717a',
    '--ios-border': 'rgba(24, 24, 27, 0.06)',
    '--ios-orange': '#4f46e5',
    '--ios-lime': '#4f46e5',
    '--ios-lime-soft': 'rgba(79, 70, 229, 0.12)',
    '--ios-hero-bg': 'linear-gradient(145deg, #1e1f26 0%, #121216 100%)',
    '--ios-hero-border': 'rgba(24, 24, 27, 0.06)',
    '--ios-hero-shadow': '0 16px 34px -18px rgba(15, 23, 42, 0.22)'
  }
}

export const COURSE_SKINS: readonly CourseSkin[] = [
  /* ── LV.1 Raw Drafting Paper ── */
  {
    id: 'skin-10',
    collectorTheme: 'lv-1',
    tier: 10,
    setNo: 1,
    stageLabel: 'LV.1',
    shortName: '素图手稿',
    tierName: 'Raw Drafting Paper',
    name: 'LV.1 · 素图手稿',
    subtitle: '极淡 1px 制图方格底纹 · 纯白利落',
    swatches: ['#f9f9f7', '#2c2c2a', '#e6e6e1'],
    screenBg: 'linear-gradient(180deg, #fafaf8 0%, #f6f6f3 100%)',
    bezelBg: '#ecece8',
    bezelRing: '#c8c8c2',
    silkTint: 'rgba(44, 44, 42, 0.06)',
    vars: {
      '--ios-bg': '#f9f9f7',
      '--ios-surface': 'rgba(255, 255, 255, 0.94)',
      '--ios-surface-2': '#efefec',
      '--ios-ink': '#1f1f1d',
      '--ios-ink-2': '#4e4e4a',
      '--ios-ink-3': '#7d7d78',
      '--ios-border': 'rgba(44, 44, 42, 0.12)',
      '--ios-orange': '#2c2c2a',
      '--ios-lime': '#2c2c2a',
      '--ios-lime-soft': 'rgba(44, 44, 42, 0.10)',
      '--ios-hero-bg': 'linear-gradient(135deg, #3c3c39 0%, #1f1f1d 100%)',
      '--ios-hero-border': 'rgba(255, 255, 255, 0.22)',
      '--ios-hero-shadow': '0 8px 22px -10px rgba(44, 44, 42, 0.30)'
    }
  },
  /* ── LV.2 Morning Dew Glass ── */
  {
    id: 'skin-9',
    collectorTheme: 'lv-2',
    tier: 9,
    setNo: 2,
    stageLabel: 'LV.2',
    shortName: '晨露玻璃',
    tierName: 'Morning Dew Glass',
    name: 'LV.2 · 晨露玻璃',
    subtitle: '晶莹水雾高光 · 柔焦上浮微光气泡',
    swatches: ['#eef4f8', '#4b7490', '#f7fafc'],
    screenBg: 'linear-gradient(172deg, #eef4f8 0%, #f3f7fb 52%, #f7fafc 100%)',
    bezelBg: '#e5eef5',
    bezelRing: '#b8cedd',
    silkTint: 'rgba(75, 116, 144, 0.10)',
    vars: {
      '--ios-bg': '#eef4f8',
      '--ios-surface': 'rgba(255, 255, 255, 0.80)',
      '--ios-surface-2': 'rgba(226, 237, 245, 0.86)',
      '--ios-ink': '#1e3342',
      '--ios-ink-2': '#46667c',
      '--ios-ink-3': '#718fa3',
      '--ios-border': 'rgba(75, 116, 144, 0.14)',
      '--ios-orange': '#4b7490',
      '--ios-lime': '#4b7490',
      '--ios-lime-soft': 'rgba(75, 116, 144, 0.13)',
      '--ios-hero-bg': 'linear-gradient(135deg, #5c87a4 0%, #34566e 100%)',
      '--ios-hero-border': 'rgba(255, 255, 255, 0.44)',
      '--ios-hero-shadow': '0 10px 24px -10px rgba(52, 86, 110, 0.34)'
    }
  },
  /* ── LV.3 Botanical Herbarium ── */
  {
    id: 'skin-8',
    collectorTheme: 'lv-3',
    tier: 8,
    setNo: 3,
    stageLabel: 'LV.3',
    shortName: '植物标本',
    tierName: 'Botanical Herbarium',
    name: 'LV.3 · 植物标本',
    subtitle: '亚麻纸感微噪点 · 四角植物叶脉细线',
    swatches: ['#edf2ec', '#426b56', '#d9e5d7'],
    screenBg: 'linear-gradient(176deg, #f2f5f0 0%, #edf2ec 55%, #e5ece4 100%)',
    bezelBg: '#e4ebe3',
    bezelRing: '#b4c9bc',
    silkTint: 'rgba(66, 107, 86, 0.10)',
    vars: {
      '--ios-bg': '#edf2ec',
      '--ios-surface': 'rgba(251, 253, 250, 0.86)',
      '--ios-surface-2': 'rgba(228, 236, 226, 0.88)',
      '--ios-ink': '#1f3128',
      '--ios-ink-2': '#445f51',
      '--ios-ink-3': '#6e887a',
      '--ios-border': 'rgba(66, 107, 86, 0.16)',
      '--ios-orange': '#426b56',
      '--ios-lime': '#426b56',
      '--ios-lime-soft': 'rgba(66, 107, 86, 0.13)',
      '--ios-hero-bg': 'linear-gradient(135deg, #528068 0%, #2f5240 100%)',
      '--ios-hero-border': 'rgba(220, 236, 226, 0.42)',
      '--ios-hero-shadow': '0 10px 24px -10px rgba(47, 82, 64, 0.34)'
    }
  },
  /* ── LV.4 Architectural Dunes ── */
  {
    id: 'skin-7',
    collectorTheme: 'lv-4',
    tier: 7,
    setNo: 4,
    stageLabel: 'LV.4',
    shortName: '建筑沙丘',
    tierName: 'Architectural Dunes',
    name: 'LV.4 · 建筑沙丘',
    subtitle: '暖沙等高线波纹 · 温润石面哑光质感',
    swatches: ['#f4ece0', '#a67549', '#e6d8c5'],
    screenBg: 'linear-gradient(172deg, #f7f1e7 0%, #f4ece0 55%, #ebdfd0 100%)',
    bezelBg: '#ebe1d3',
    bezelRing: '#d4be9f',
    silkTint: 'rgba(166, 117, 73, 0.10)',
    vars: {
      '--ios-bg': '#f4ece0',
      '--ios-surface': 'rgba(253, 249, 243, 0.88)',
      '--ios-surface-2': 'rgba(238, 227, 212, 0.88)',
      '--ios-ink': '#332518',
      '--ios-ink-2': '#6b523b',
      '--ios-ink-3': '#967b63',
      '--ios-border': 'rgba(166, 117, 73, 0.18)',
      '--ios-orange': '#a67549',
      '--ios-lime': '#a67549',
      '--ios-lime-soft': 'rgba(166, 117, 73, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #b88454 0%, #7a522e 100%)',
      '--ios-hero-border': 'rgba(240, 222, 198, 0.48)',
      '--ios-hero-shadow': '0 10px 24px -10px rgba(122, 82, 46, 0.34)'
    }
  },
  /* ── LV.5 Indigo Horizon ── */
  {
    id: 'skin-6',
    collectorTheme: 'lv-5',
    tier: 6,
    setNo: 5,
    stageLabel: 'LV.5',
    shortName: '靛蓝山岚',
    tierName: 'Indigo Horizon',
    name: 'LV.5 · 靛蓝山岚',
    subtitle: '顶部竖向长虹玻璃 · 底层层峦雾蓝弧线',
    swatches: ['#eaf1fa', '#325c9c', '#c8daf0'],
    screenBg: 'linear-gradient(176deg, #eef4fc 0%, #e6eef8 56%, #d9e5f5 100%)',
    bezelBg: '#dde8f6',
    bezelRing: '#a4bfe2',
    silkTint: 'rgba(50, 92, 156, 0.11)',
    vars: {
      '--ios-bg': '#eaf1fa',
      '--ios-surface': 'rgba(249, 252, 255, 0.86)',
      '--ios-surface-2': 'rgba(224, 234, 247, 0.88)',
      '--ios-ink': '#182b47',
      '--ios-ink-2': '#3d5880',
      '--ios-ink-3': '#6880a3',
      '--ios-border': 'rgba(50, 92, 156, 0.16)',
      '--ios-orange': '#325c9c',
      '--ios-lime': '#325c9c',
      '--ios-lime-soft': 'rgba(50, 92, 156, 0.13)',
      '--ios-hero-bg': 'linear-gradient(135deg, #416db0 0%, #244578 100%)',
      '--ios-hero-border': 'rgba(205, 224, 248, 0.46)',
      '--ios-hero-shadow': '0 10px 26px -10px rgba(36, 69, 120, 0.36)'
    }
  },
  /* ── LV.6 Dusk Kyoto ── */
  {
    id: 'skin-5',
    collectorTheme: 'lv-6',
    tier: 5,
    setNo: 6,
    stageLabel: 'LV.6',
    shortName: '暮色京都',
    tierName: 'Dusk Kyoto',
    name: 'LV.6 · 暮色京都',
    subtitle: '暮紫柔和渐层 · 角落新月微光与波纹呼吸',
    swatches: ['#dfdceb', '#66528c', '#e9e2ea'],
    screenBg: 'linear-gradient(170deg, #dfdceb 0%, #e4dfe9 52%, #e9e2ea 100%)',
    bezelBg: '#d8d4e6',
    bezelRing: '#b8aed1',
    silkTint: 'rgba(102, 82, 140, 0.12)',
    vars: {
      '--ios-bg': '#dfdceb',
      '--ios-surface': 'rgba(250, 247, 253, 0.80)',
      '--ios-surface-2': 'rgba(230, 224, 240, 0.86)',
      '--ios-ink': '#2a213d',
      '--ios-ink-2': '#544573',
      '--ios-ink-3': '#7c6f96',
      '--ios-border': 'rgba(102, 82, 140, 0.16)',
      '--ios-orange': '#66528c',
      '--ios-lime': '#66528c',
      '--ios-lime-soft': 'rgba(102, 82, 140, 0.14)',
      '--ios-hero-bg': 'linear-gradient(135deg, #7760a1 0%, #483868 100%)',
      '--ios-hero-border': 'rgba(232, 222, 246, 0.48)',
      '--ios-hero-shadow': '0 10px 26px -10px rgba(72, 56, 104, 0.36)'
    }
  },
  /* ── LV.7 Vermilion Lacquer ── */
  {
    id: 'skin-4',
    collectorTheme: 'lv-7',
    tier: 4,
    setNo: 7,
    stageLabel: 'LV.7',
    shortName: '朱漆和纸',
    tierName: 'Vermilion Lacquer',
    name: 'LV.7 · 朱漆和纸',
    subtitle: '温润和纸质感 · 哑光朱砂圆盘与墨黑对比',
    swatches: ['#f8f3ec', '#c23b2b', '#241e1c'],
    screenBg: 'linear-gradient(174deg, #faf6f0 0%, #f8f3ec 56%, #f0e8dc 100%)',
    bezelBg: '#ede5d9',
    bezelRing: '#d1b5a8',
    silkTint: 'rgba(194, 59, 43, 0.10)',
    vars: {
      '--ios-bg': '#f8f3ec',
      '--ios-surface': 'rgba(253, 250, 245, 0.90)',
      '--ios-surface-2': 'rgba(239, 232, 222, 0.90)',
      '--ios-ink': '#241e1c',
      '--ios-ink-2': '#574b46',
      '--ios-ink-3': '#85766f',
      '--ios-border': 'rgba(36, 30, 28, 0.16)',
      '--ios-orange': '#c23b2b',
      '--ios-lime': '#c23b2b',
      '--ios-lime-soft': 'rgba(194, 59, 43, 0.13)',
      '--ios-hero-bg': 'linear-gradient(135deg, #2b2321 0%, #1c1614 68%, #9e2d20 100%)',
      '--ios-hero-border': 'rgba(218, 130, 114, 0.42)',
      '--ios-hero-shadow': '0 10px 26px -10px rgba(36, 30, 28, 0.36)'
    }
  },
  /* ── LV.8 Twilight Fireflies 暮夜萤火 ── */
  {
    id: 'skin-3',
    collectorTheme: 'lv-8',
    tier: 3,
    setNo: 8,
    stageLabel: 'LV.8',
    shortName: '暮夜萤火',
    tierName: 'Twilight Fireflies',
    name: 'LV.8 · 暮夜萤火',
    subtitle: '青黛暮林深底 · 暖金萤火虫轻盈飞舞',
    swatches: ['#13282b', '#2b5e63', '#e9d67e'],
    screenBg: 'linear-gradient(162deg, #1b3a3e 0%, #13282b 52%, #0e1e22 100%)',
    bezelBg: '#0c1a1d',
    bezelRing: '#5a948e',
    silkTint: 'rgba(233, 214, 126, 0.16)',
    vars: {
      '--ios-bg': '#13282b',
      '--ios-surface': 'rgba(22, 46, 50, 0.80)',
      '--ios-surface-2': 'rgba(32, 60, 66, 0.86)',
      '--ios-ink': '#eef7f5',
      '--ios-ink-2': '#bfd8d4',
      '--ios-ink-3': '#83a39e',
      '--ios-border': 'rgba(168, 224, 214, 0.26)',
      '--ios-orange': '#e9d67e',
      '--ios-lime': '#e9d67e',
      '--ios-lime-soft': 'rgba(233, 214, 126, 0.18)',
      '--ios-hero-bg': 'linear-gradient(135deg, #214a4f 0%, #11262a 58%, #3c6e68 100%)',
      '--ios-hero-border': 'rgba(233, 214, 126, 0.42)',
      '--ios-hero-shadow': '0 14px 30px -10px rgba(4, 14, 16, 0.56)'
    }
  },
  /* ── LV.9 Midnight Sakura 落樱夜岚 ── */
  {
    id: 'skin-2',
    collectorTheme: 'lv-9',
    tier: 2,
    setNo: 9,
    stageLabel: 'LV.9',
    shortName: '落樱夜岚',
    tierName: 'Midnight Sakura',
    name: 'LV.9 · 落樱夜岚',
    subtitle: '靛紫夜幕 · 22 片粉白樱花瓣翻飞飘落',
    swatches: ['#1e1730', '#4f356e', '#f4b6c8'],
    screenBg: 'linear-gradient(162deg, #2b1f40 0%, #1e1730 52%, #181326 100%)',
    bezelBg: '#140f22',
    bezelRing: '#b88ca8',
    silkTint: 'rgba(244, 182, 200, 0.18)',
    vars: {
      '--ios-bg': '#1e1730',
      '--ios-surface': 'rgba(40, 30, 60, 0.78)',
      '--ios-surface-2': 'rgba(56, 42, 82, 0.86)',
      '--ios-ink': '#fdf2f6',
      '--ios-ink-2': '#e0c8d8',
      '--ios-ink-3': '#a890a8',
      '--ios-border': 'rgba(244, 186, 206, 0.30)',
      '--ios-orange': '#f4b6c8',
      '--ios-lime': '#f4b6c8',
      '--ios-lime-soft': 'rgba(244, 182, 200, 0.22)',
      '--ios-hero-bg': 'linear-gradient(135deg, #4b2f66 0%, #1f1632 54%, #9c5b7c 100%)',
      '--ios-hero-border': 'rgba(244, 186, 206, 0.46)',
      '--ios-hero-shadow': '0 14px 34px -10px rgba(244, 164, 194, 0.28)'
    }
  },
  /* ── LV.10 Floating Lanterns 天灯祈愿 ── */
  {
    id: 'skin-1',
    collectorTheme: 'lv-10',
    tier: 1,
    setNo: 10,
    stageLabel: 'LV.10',
    shortName: '天灯祈愿',
    tierName: 'Floating Lanterns',
    name: 'LV.10 · 天灯祈愿',
    subtitle: '暮蓝星夜 · 暖金天灯冉冉升起',
    swatches: ['#101e36', '#f7c572', '#e89248'],
    screenBg: 'linear-gradient(176deg, #0d192e 0%, #142645 50%, #23203b 100%)',
    bezelBg: '#0b1526',
    bezelRing: '#d4a25e',
    silkTint: 'rgba(247, 197, 114, 0.18)',
    vars: {
      '--ios-bg': '#101e36',
      '--ios-surface': 'rgba(22, 34, 58, 0.78)',
      '--ios-surface-2': 'rgba(34, 48, 76, 0.86)',
      '--ios-ink': '#fff7eb',
      '--ios-ink-2': '#e2d5c0',
      '--ios-ink-3': '#9ea6bc',
      '--ios-border': 'rgba(248, 206, 138, 0.30)',
      '--ios-orange': '#f7c572',
      '--ios-lime': '#f7c572',
      '--ios-lime-soft': 'rgba(247, 197, 114, 0.22)',
      '--ios-hero-bg': 'linear-gradient(135deg, #2b2442 0%, #13223e 50%, #8f5c28 100%)',
      '--ios-hero-border': 'rgba(248, 206, 138, 0.48)',
      '--ios-hero-shadow': '0 16px 38px -10px rgba(248, 186, 98, 0.32)'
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

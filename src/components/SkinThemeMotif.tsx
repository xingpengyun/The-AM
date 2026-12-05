/* 10 套皮肤专属植物 / 动物 / 星象细线矢量装饰元素（低饱和克制呈现，不遮挡正文） */

export interface SkinThemeMotifProps {
  skinId: string
  variant?: 'banner' | 'screen'
}

export function SkinThemeMotif({ skinId, variant = 'banner' }: SkinThemeMotifProps) {
  if (skinId === 'skin-default') return null

  const isScreen = variant === 'screen'
  const wrapClass = isScreen
    ? 'pointer-events-none absolute inset-0 overflow-hidden select-none z-0'
    : 'pointer-events-none absolute inset-y-0 right-10 flex items-center opacity-55 select-none'

  const renderArtwork = () => {
    switch (skinId) {
      case 'skin-10': // 星宇征途：星轨 + 弯月 + 飞星
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-20' : 'h-11 w-28'} fill="none">
            <ellipse cx="64" cy="24" rx="46" ry="12" stroke="#e6c46a" strokeWidth="1" strokeDasharray="3 3" transform="rotate(-12 64 24)" />
            <path d="M36 16a9 9 0 1 0 11 11 7 7 0 1 1-11-11Z" stroke="#93c5fd" strokeWidth="1.2" />
            <path d="M88 12l1.6 3.8 3.8 1.6-3.8 1.6L88 22.8l-1.6-3.8-3.8-1.6 3.8-1.6L88 12Z" stroke="#e6c46a" strokeWidth="1" />
            <circle cx="58" cy="14" r="1.4" fill="#e6c46a" />
            <circle cx="98" cy="30" r="1.2" fill="#93c5fd" />
          </svg>
        )
      case 'skin-9': // 青简书院：翠竹叶 + 飞燕
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-22' : 'h-11 w-28'} fill="none">
            <path d="M26 44C30 30 34 18 40 6" stroke="#1b4332" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M33 26c-7-4-12-2-15 2 5 2 10 1 15-2Z" stroke="#2d6a4f" strokeWidth="1.1" />
            <path d="M36 17c7-4 13-2 16 2-5 2-11 1-16-2Z" stroke="#2d6a4f" strokeWidth="1.1" />
            <path d="M76 20c5-5 11-5 15-1 4-4 10-4 14 1-5-1-10 1-14 5-4-4-9-6-15-5Z" stroke="#9e2a2b" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-8': // 桂榜登科：桂花枝 + 锦鲤剪影
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-22' : 'h-11 w-28'} fill="none">
            <path d="M22 36c14-10 26-14 42-16" stroke="#b45309" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="38" cy="22" r="2.2" stroke="#d97706" strokeWidth="1.1" />
            <circle cx="46" cy="18" r="1.8" stroke="#b91c1c" strokeWidth="1.1" />
            <circle cx="56" cy="24" r="2" stroke="#d97706" strokeWidth="1.1" />
            <path d="M74 28c7-6 17-6 24 0-5 5-14 6-24 0Zm24 0l7-5-2 5 2 5-7-5Z" stroke="#b91c1c" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-7': // 松窗砚影：古松枝 + 仙鹤
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-24' : 'h-11 w-28'} fill="none">
            <path d="M18 36c14-8 24-10 38-8" stroke="#d4a36a" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M30 28l-5-7m5 7l2-8m11-11l-4-6m4 6l3-6" stroke="#5eead4" strokeWidth="1" strokeLinecap="round" />
            <path d="M78 30c6-7 13-11 20-8-4-4-2-9 2-11 2 4 1 8-2 11 4 2 7 5 9 9-7-2-13-1-18 3-4-2-7-3-11-4Z" stroke="#e2e8f0" strokeWidth="1.1" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-6': // 云阶问道：祥云 + 凌空飞鹤
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-25' : 'h-11 w-28'} fill="none">
            <path d="M22 32h28a6 6 0 0 0 0-12 8 8 0 0 0-15-3 6 6 0 0 0-13 15Z" stroke="#0369a1" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M70 18c6-5 13-4 17 2 5-5 12-5 17 1-6-1-12 2-17 7-5-5-11-8-17-10Z" stroke="#0284c7" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-5': // 圣光学院：月桂枝 + 和平鸽
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-22' : 'h-11 w-28'} fill="none">
            <path d="M26 36c4-12 12-20 22-24" stroke="#d97706" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M32 28c-5-2-7-6-5-9 4 1 7 4 5 9Zm9-9c-4-3-5-7-2-10 4 2 5 6 2 10Z" stroke="#d97706" strokeWidth="1" />
            <path d="M74 26c6-7 14-8 21-3 3-3 7-3 10 0-4 2-6 5-7 9-6-2-11-1-16 3-3-3-5-6-8-9Z" stroke="#2563eb" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-4': // 苍澜碧海：海浪 + 海星 + 灵豚
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-24' : 'h-11 w-28'} fill="none">
            <path d="M18 34c8-6 16-6 24 0s16 6 24 0 16-6 24 0" stroke="#5eead4" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M36 16l2 5 5 .5-3.8 3.3 1.2 5-4.4-2.7-4.4 2.7 1.2-5-3.8-3.3 5-.5 2-5Z" stroke="#fde047" strokeWidth="1" strokeLinejoin="round" />
            <path d="M78 26c5-8 14-10 21-4-4 1-6 4-7 7-5-3-9-3-14-3Z" stroke="#7dd3fc" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-3': // 灵木长生：藤蔓新芽 + 灵蝶
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-24' : 'h-11 w-28'} fill="none">
            <path d="M22 36c10-12 22-18 38-18" stroke="#059669" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M34 26c-4-6-2-11 3-13 3 5 2 10-3 13Zm14-7c2-6 7-9 12-7-1 5-6 8-12 7Z" stroke="#10b981" strokeWidth="1.1" />
            <path d="M84 22c-6-6-13-4-12 3 1 5 7 6 12 1 5 5 11 4 12-1 1-7-6-9-12-3Z" stroke="#047857" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
        )
      case 'skin-2': // 幻彩星河：水晶棱镜 + 萤火微光
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-25' : 'h-11 w-28'} fill="none">
            <polygon points="44,10 56,24 44,38 32,24" stroke="#f472b6" strokeWidth="1.2" />
            <line x1="44" y1="10" x2="44" y2="38" stroke="#38bdf8" strokeWidth="1" />
            <path d="M76 20c5-5 11-5 14 0-3 5-9 5-14 0Zm14 0c5-5 11-5 14 0-3 5-9 5-14 0Z" stroke="#c084fc" strokeWidth="1.1" />
            <circle cx="90" cy="20" r="1.8" fill="#fde047" />
          </svg>
        )
      case 'skin-1': // 创世神徽：神兽羽翼 + 金辉环纹
        return (
          <svg viewBox="0 0 120 48" className={isScreen ? 'h-32 w-64 opacity-25' : 'h-11 w-28'} fill="none">
            <circle cx="62" cy="24" r="15" stroke="#eab308" strokeWidth="1" strokeDasharray="3 2" />
            <path d="M46 24c-8-6-16-6-22-2 5 3 10 4 15 4-6 3-11 5-16 6 8 2 16 0 23-8Z" stroke="#facc15" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M78 24c8-6 16-6 22-2-5 3-10 4-15 4 6 3 11 5 16 6-8 2-16 0-23-8Z" stroke="#facc15" strokeWidth="1.1" strokeLinejoin="round" />
          </svg>
        )
      default:
        return null
    }
  }

  return (
    <div
      aria-hidden="true"
      className={
        isScreen
          ? `${wrapClass} flex items-start justify-end pr-2 pt-14`
          : wrapClass
      }
    >
      {renderArtwork()}
    </div>
  )
}

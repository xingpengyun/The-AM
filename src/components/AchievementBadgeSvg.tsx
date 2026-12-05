/* 圆形矢量成就徽章（10 大主题 × 10 个等级，透明背景、干净细线、无多余阴影、无文字） */

export interface AchievementBadgeSvgProps {
  tier: number // 1 (最高: 创世至尊) ~ 10 (起步: 无名新兵)
  skinId?: string // skin-1 .. skin-10 对应 10 套主题
  size?: number
  className?: string
}

interface BadgeThemePalette {
  primary: string
  secondary: string
  gilt: string
  motif:
    | 'cosmos'
    | 'ember'
    | 'rune'
    | 'holy'
    | 'shadow'
    | 'ocean'
    | 'mountain'
    | 'wood'
    | 'prism'
    | 'genesis'
}

const BADGE_THEMES: Record<string, BadgeThemePalette> = {
  'skin-10': { primary: '#93c5fd', secondary: '#cbd5e1', gilt: '#e0f2fe', motif: 'cosmos' }, // 套1：星宇征途｜深空银蓝
  'skin-9': { primary: '#fb7185', secondary: '#fbbf24', gilt: '#fde047', motif: 'ember' }, // 套2：熔火征伐｜赤金焰红
  'skin-8': { primary: '#84cc16', secondary: '#d97706', gilt: '#eab308', motif: 'rune' }, // 套3：苍古秘境｜苔青古铜
  'skin-7': { primary: '#e2e8f0', secondary: '#bae6fd', gilt: '#fef08a', motif: 'holy' }, // 套4：圣光冕徽｜白金莹光
  'skin-6': { primary: '#c084fc', secondary: '#818cf8', gilt: '#e879f9', motif: 'shadow' }, // 套5：暗影幽墟｜暗紫星雾
  'skin-5': { primary: '#2dd4bf', secondary: '#38bdf8', gilt: '#a5f3fc', motif: 'ocean' }, // 套6：苍澜碧海｜青碧潮纹
  'skin-4': { primary: '#f59e0b', secondary: '#94a3b8', gilt: '#fde68a', motif: 'mountain' }, // 套7：万岳凌天｜岩墨赭黄
  'skin-3': { primary: '#34d399', secondary: '#a7f3d0', gilt: '#bef264', motif: 'wood' }, // 套8：灵木长生｜翠玉青
  'skin-2': { primary: '#f472b6', secondary: '#38bdf8', gilt: '#fde047', motif: 'prism' }, // 套9：幻彩星河｜虹光琉璃
  'skin-1': { primary: '#facc15', secondary: '#e2e8f0', gilt: '#fef08a', motif: 'genesis' } // 套10：创世神徽｜玄黑金辉
}

export default function AchievementBadgeSvg({
  tier,
  skinId = 'skin-10',
  size = 28,
  className
}: AchievementBadgeSvgProps) {
  const pal = BADGE_THEMES[skinId] ?? BADGE_THEMES['skin-10']
  const level = Math.max(1, Math.min(10, 11 - tier)) // 1 (无名新兵) -> 10 (创世至尊)
  const gradId = `ab-${skinId}-${tier}`

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.primary} />
          <stop offset="55%" stopColor={pal.secondary} />
          <stop offset="100%" stopColor={pal.gilt} />
        </linearGradient>
      </defs>

      {/* 基础外圆环（全等级共有，干净细线） */}
      <circle
        cx="18"
        cy="18"
        r="15.5"
        stroke={level >= 7 ? `url(#${gradId})` : pal.primary}
        strokeWidth={level >= 8 ? '1.5' : '1.25'}
        strokeOpacity={level >= 4 ? '0.95' : '0.78'}
      />

      {/* 2级起：轨道/刻度点缀 */}
      {level >= 2 ? (
        <circle
          cx="18"
          cy="18"
          r="13"
          stroke={pal.secondary}
          strokeWidth="0.9"
          strokeDasharray={level >= 5 ? '2.5 2' : '1.5 3'}
          strokeOpacity="0.65"
        />
      ) : null}

      {/* 4级起：四向方位星点 */}
      {level >= 4 ? (
        <g stroke={pal.gilt} strokeWidth="1.2" strokeLinecap="round">
          <path d="M18 1.5v2M18 32.5v2M1.5 18h2M32.5 18h2" />
        </g>
      ) : null}

      {/* 6级起：斜向星轨弧线 */}
      {level >= 6 ? (
        <ellipse
          cx="18"
          cy="18"
          rx="14"
          ry="6.5"
          transform="rotate(-28 18 18)"
          stroke={`url(#${gradId})`}
          strokeWidth="1"
          strokeOpacity="0.72"
        />
      ) : null}

      {/* 8级起：对称翼弧 / 鎏金纹饰 */}
      {level >= 8 ? (
        <g stroke={pal.gilt} strokeWidth="1.15" strokeLinecap="round">
          <path d="M5.5 11.5A14 14 0 0 1 11.5 5.5" />
          <path d="M30.5 11.5A14 14 0 0 0 24.5 5.5" />
          <path d="M5.5 24.5A14 14 0 0 0 11.5 30.5" />
          <path d="M30.5 24.5A14 14 0 0 1 24.5 30.5" />
        </g>
      ) : null}

      {/* 9~10级巅峰：八向星芒辉光 */}
      {level >= 9 ? (
        <g stroke={pal.gilt} strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.85">
          <path d="M7 7l2 2M29 7l-2 2M7 29l2-2M29 29l-2-2" />
          {level === 10 ? <circle cx="18" cy="18" r="10.5" stroke={`url(#${gradId})`} strokeWidth="0.9" /> : null}
        </g>
      ) : null}

      {/* 核心主题矢量图腾（无文字、无人脸、干净细线） */}
      <g
        stroke={`url(#${gradId})`}
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {pal.motif === 'cosmos' ? (
          <>
            <path d="M18 10.5 19.8 15.8 25 17.5 19.8 19.2 18 24.5 16.2 19.2 11 17.5 16.2 15.8Z" />
            <circle cx="24.5" cy="11.5" r="1.1" />
          </>
        ) : pal.motif === 'ember' ? (
          <>
            <path d="M18 9.5c2.5 3 4.5 5.6 4.5 8.5a4.5 4.5 0 1 1-9 0c0-2 1-3.8 2.2-5.2.3 1.4 1.1 2.2 2 2.2-.2-2 .1-3.8.3-5.5Z" />
            <path d="M13 24.5 23 11.5" strokeOpacity="0.7" />
          </>
        ) : pal.motif === 'rune' ? (
          <>
            <polygon points="18,9.5 24,14 22,24.5 14,24.5 12,14" />
            <path d="M18 13v8M15 16.5l3-2 3 2" />
          </>
        ) : pal.motif === 'holy' ? (
          <>
            <path d="M18 9.5 11.5 12.5v5c0 4 2.7 6.8 6.5 8 3.8-1.2 6.5-4 6.5-8v-5L18 9.5Z" />
            <path d="M14.5 16.5 18 13.5l3.5 3" />
          </>
        ) : pal.motif === 'shadow' ? (
          <>
            <path d="M22.5 21.5A6.5 6.5 0 0 1 14.5 11a6.5 6.5 0 1 0 8 10.5Z" />
            <circle cx="21" cy="14" r="1.2" />
          </>
        ) : pal.motif === 'ocean' ? (
          <>
            <path d="M10.5 18.5c2-2 4-2 6 0s4 2 6 0 3.5-1.5 4.5 0" />
            <path d="M11.5 22c2-1.8 3.8-1.8 5.5 0s3.8 1.8 5.5 0" />
            <path d="M18 10.5v4M15.5 12.5h5" />
          </>
        ) : pal.motif === 'mountain' ? (
          <>
            <path d="m9.5 23.5 6-10 3.8 5.5 2.4-3.2 4.8 7.7Z" />
            <path d="m14 16 1.8 1.5 1.7-1.2" />
          </>
        ) : pal.motif === 'wood' ? (
          <>
            <path d="M18 25V14" />
            <path d="M18 17c0-4 3-6.5 6.5-6.5 0 4-2.5 6.5-6.5 6.5Z" />
            <path d="M18 19c0-3.2-2.5-5.5-5.5-5.5 0 3.2 2.2 5.5 5.5 5.5Z" />
          </>
        ) : pal.motif === 'prism' ? (
          <>
            <polygon points="18,9.5 25,18 18,26.5 11,18" />
            <path d="M18 9.5v17M11 18h14" strokeOpacity="0.65" />
          </>
        ) : (
          <>
            <path d="m11 22 2-8.5 5 3.5 5-3.5 2 8.5H11Z" />
            <path d="M12.5 25h11" />
          </>
        )}
      </g>
    </svg>
  )
}

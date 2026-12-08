/* 10 套「现代电竞晶面 × 精工金属」全屏氛围与横幅几何晶面纹样（壹階 黑铁棱境 → 拾階 辉光圣殿） */

export interface SkinThemeMotifProps {
  skinId: string
  variant?: 'banner' | 'screen'
}

interface CrystalSkinSpec {
  primary: string
  secondary: string
  highlight: string
  level: number // 1 (skin-10) -> 10 (skin-1)
}

const CRYSTAL_SPECS: Record<string, CrystalSkinSpec> = {
  'skin-10': { primary: '#64748b', secondary: '#94a3b8', highlight: '#cbd5e1', level: 1 },
  'skin-9': { primary: '#b0723c', secondary: '#d4a373', highlight: '#f3d5b5', level: 2 },
  'skin-8': { primary: '#64748b', secondary: '#94a3b8', highlight: '#ffffff', level: 3 },
  'skin-7': { primary: '#0284c7', secondary: '#38bdf8', highlight: '#bae6fd', level: 4 },
  'skin-6': { primary: '#059669', secondary: '#34d399', highlight: '#a7f3d0', level: 5 },
  'skin-5': { primary: '#d97706', secondary: '#fbbf24', highlight: '#fef08a', level: 6 },
  'skin-4': { primary: '#7c3aed', secondary: '#c084fc', highlight: '#f3e8ff', level: 7 },
  'skin-3': { primary: '#e11d48', secondary: '#fb7185', highlight: '#fde047', level: 8 },
  'skin-2': { primary: '#d97706', secondary: '#facc15', highlight: '#fef9c3', level: 9 },
  'skin-1': { primary: '#e5cf94', secondary: '#fef3c7', highlight: '#ffffff', level: 10 }
}

export function SkinThemeMotif({ skinId, variant = 'banner' }: SkinThemeMotifProps) {
  if (skinId === 'skin-default') return null
  const spec = CRYSTAL_SPECS[skinId]
  if (!spec) return null

  const isScreen = variant === 'screen'
  const { primary, secondary, highlight, level } = spec

  if (isScreen) {
    return (
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <svg
          viewBox="0 0 390 844"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          fill="none"
        >
          {/* 顶部折射晶面几何切割线 */}
          <g stroke={secondary} strokeOpacity={level >= 7 ? 0.24 : 0.16} strokeWidth="1.1">
            <polygon points="310,48 378,108 340,196 254,158" fill={primary} fillOpacity={level >= 7 ? 0.14 : 0.08} />
            <polygon points="44,610 124,650 96,756 14,704" fill={secondary} fillOpacity={level >= 7 ? 0.12 : 0.07} />
            <path d="M0 190L138 118L246 176L390 92" />
            <path d="M0 688L142 624L276 694L390 618" />
          </g>

          {/* 中阶起（Lv.4+）增加棱镜折光射线 */}
          {level >= 4 ? (
            <g opacity={level >= 8 ? 0.3 : 0.18}>
              <polygon points="240,0 390,0 296,260 196,220" fill={secondary} fillOpacity="0.22" />
              <polygon points="0,460 112,410 162,560 0,630" fill={primary} fillOpacity="0.18" />
            </g>
          ) : null}

          {/* 高阶（Lv.7+）旋转精密星环与光晕 */}
          {level >= 7 ? (
            <>
              <circle
                cx="195"
                cy="210"
                r="116"
                fill={secondary}
                fillOpacity="0.1"
                style={{ transformOrigin: '195px 210px' }}
                className="ab-pulse-aura"
              />
              <g style={{ transformOrigin: '195px 210px' }} className="ab-spin-slow">
                <circle
                  cx="195"
                  cy="210"
                  r="138"
                  stroke={highlight}
                  strokeOpacity="0.22"
                  strokeWidth="1"
                  strokeDasharray="8 6"
                />
              </g>
            </>
          ) : null}

          {/* 顶阶（Lv.9–10）双反向晶阵与星芒粒子 */}
          {level >= 9 ? (
            <>
              <g style={{ transformOrigin: '195px 210px' }} className="ab-spin-rev">
                <polygon
                  points="195,92 298,210 195,328 92,210"
                  stroke={highlight}
                  strokeOpacity="0.24"
                  strokeWidth="1"
                />
              </g>
              <g fill={highlight}>
                <circle cx="72" cy="148" r="2.2" className="ab-spark-1" />
                <circle cx="322" cy="172" r="2.4" className="ab-spark-2" />
                <circle cx="110" cy="430" r="2" className="ab-spark-3" />
                <circle cx="290" cy="492" r="2.2" className="ab-spark-1" />
                <circle cx="188" cy="692" r="2.4" className="ab-spark-2" />
              </g>
            </>
          ) : null}
        </svg>
      </div>
    )
  }

  /* 横幅预览条（探索 → 个性皮肤卡片顶部）：精致切面折光 + 高阶星环 */
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <svg viewBox="0 0 240 64" className="h-full w-full" preserveAspectRatio="xMidYMid slice" fill="none">
        {/* 现代切面折光几何 */}
        <polygon points="88,0 146,0 116,64 64,64" fill={secondary} fillOpacity={level >= 7 ? 0.16 : 0.12} />
        <polygon points="152,0 196,0 168,64 130,64" fill={highlight} fillOpacity={level >= 7 ? 0.14 : 0.09} />
        <path
          d="M66 52L112 14L154 44L204 10"
          stroke={secondary}
          strokeOpacity={level >= 7 ? 0.36 : 0.26}
          strokeWidth="1.2"
        />
        <polygon
          points="126,18 140,32 126,46 112,32"
          stroke={highlight}
          strokeOpacity={level >= 7 ? 0.42 : 0.28}
          strokeWidth="1"
          fill={primary}
          fillOpacity="0.14"
        />
        {level >= 7 ? (
          <>
            <circle
              cx="126"
              cy="32"
              r="20"
              stroke={highlight}
              strokeOpacity="0.28"
              strokeWidth="0.9"
              strokeDasharray="4 4"
              style={{ transformOrigin: '126px 32px' }}
              className="ab-spin-slow"
            />
            <circle cx="96" cy="18" r="1.6" fill={highlight} className="ab-spark-1" />
            <circle cx="158" cy="46" r="1.6" fill={highlight} className="ab-spark-2" />
          </>
        ) : null}
      </svg>
    </div>
  )
}

import { useId } from 'react'

/* 10 阶晶芒星徽矢量徽章（tier 10 白丁 → tier 1 圣贤，逐阶进化切面星芒 + 翼弧 + 星轨） */

export interface AchievementBadgeSvgProps {
  tier: number // 1 (最高: 圣贤) ~ 10 (起步: 白丁)
  skinId?: string
  size?: number
  className?: string
}

interface TierMetalPalette {
  light: string // 高光亮面
  mid: string // 主金属/晶石色
  deep: string // 暗面阴影色
  accent: string // 星点/光晕色
}

/* 与参考图 10 阶星徽配色严格对应（10 起步银白 → 1 巅峰璨金圣辉） */
const TIER_PALETTES: Record<number, TierMetalPalette> = {
  10: { light: '#f8fafc', mid: '#cbd5e1', deep: '#64748b', accent: '#ffffff' }, // 无名新兵：银辉初星
  9: { light: '#dbeafe', mid: '#7da6e8', deep: '#3b5998', accent: '#bfdbfe' }, // 踏路行者：冰蓝棱星
  8: { light: '#fef3c7', mid: '#e2b068', deep: '#926024', accent: '#fde68a' }, // 初露锋芒：暖金锋刃
  7: { light: '#ccfbf1', mid: '#5eead4', deep: '#115e59', accent: '#99f6e4' }, // 行家里手：翡翠玉翼
  6: { light: '#f3e8ff', mid: '#a855f7', deep: '#581c87', accent: '#d8b4fe' }, // 一方豪杰：紫晶星环
  5: { light: '#fae8ff', mid: '#c044e8', deep: '#6b1887', accent: '#f0abfc' }, // 绝代宗师：绯紫长芒
  4: { light: '#ffe4e6', mid: '#f05252', deep: '#881337', accent: '#fda4af' }, // 不朽传说：赤焰凰翼
  3: { light: '#e0f2fe', mid: '#60a5fa', deep: '#1e3a8a', accent: '#93c5fd' }, // 万域之王：苍蓝星渊
  2: { light: '#fef9c3', mid: '#eab308', deep: '#854d0e', accent: '#fde047' }, // 寰宇霸主：赤金圣翼
  1: { light: '#fffbeb', mid: '#f6d28b', deep: '#9a6b24', accent: '#ffffff' } // 创世至尊：璨金双轨神辉
}

export default function AchievementBadgeSvg({
  tier,
  size = 28,
  className
}: AchievementBadgeSvgProps) {
  const uid = useId().replace(/:/g, '')
  const safeTier = Math.max(1, Math.min(10, Math.round(tier)))
  const level = 11 - safeTier // 1 (无名新兵) -> 10 (创世至尊)
  const pal = TIER_PALETTES[safeTier] ?? TIER_PALETTES[10]

  const gMain = `ab-m-${uid}`
  const gFacet = `ab-f-${uid}`
  const gGlow = `ab-g-${uid}`

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gMain} x1="12%" y1="6%" x2="88%" y2="94%">
          <stop offset="0%" stopColor={pal.light} />
          <stop offset="48%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.deep} />
        </linearGradient>
        <linearGradient id={gFacet} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.accent} />
          <stop offset="55%" stopColor={pal.mid} />
          <stop offset="100%" stopColor={pal.deep} />
        </linearGradient>
        <radialGradient id={gGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pal.accent} stopOpacity="0.6" />
          <stop offset="55%" stopColor={pal.mid} stopOpacity="0.18" />
          <stop offset="100%" stopColor={pal.mid} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 高阶柔和星辉底光 */}
      {level >= 6 ? <circle cx="32" cy="32" r={level === 10 ? 27 : 22} fill={`url(#${gGlow})`} /> : null}

      {/* ========== Level 1（无名新兵）：银辉细环 + 4向微菱 + 极简四角星 ========== */}
      {level === 1 ? (
        <g>
          <circle cx="32" cy="32" r="20" stroke={`url(#${gMain})`} strokeWidth="1.5" strokeOpacity="0.88" />
          <path d="M32 8 33.4 12 32 15 30.6 12Z" fill={pal.light} />
          <path d="M32 56 33.4 52 32 49 30.6 52Z" fill={pal.mid} />
          <path d="M8 32 12 30.6 15 32 12 33.4Z" fill={pal.light} />
          <path d="M56 32 52 30.6 49 32 52 33.4Z" fill={pal.mid} />
          <circle cx="32" cy="5.2" r="1.2" fill={pal.light} />
          <circle cx="32" cy="58.8" r="1.2" fill={pal.mid} />
          <circle cx="5.2" cy="32" r="1.2" fill={pal.light} />
          <circle cx="58.8" cy="32" r="1.2" fill={pal.mid} />
        </g>
      ) : null}

      {/* ========== Level 2（踏路行者）：冰蓝双弧盾环 + 四向尖矛 ========== */}
      {level === 2 ? (
        <g>
          <path
            d="M21 15.5A20 20 0 0 0 15.5 21M43 15.5A20 20 0 0 1 48.5 21M15.5 43A20 20 0 0 0 21 48.5M48.5 43A20 20 0 0 1 43 48.5"
            stroke={`url(#${gMain})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="20.5" stroke={pal.mid} strokeWidth="1" strokeOpacity="0.55" />
          <path d="M32 6 35 16 32 20 29 16Z" fill={`url(#${gMain})`} />
          <path d="M32 58 35 48 32 44 29 48Z" fill={`url(#${gMain})`} />
          <path d="M6 32 16 29 20 32 16 35Z" fill={`url(#${gMain})`} />
          <path d="M58 32 48 29 44 32 48 35Z" fill={`url(#${gMain})`} />
        </g>
      ) : null}

      {/* ========== Level 3（初露锋芒）：暖金双层菱框 + 侧弧刃 ========== */}
      {level === 3 ? (
        <g>
          <path
            d="M32 8 44 19 56 32 44 45 32 56 20 45 8 32 20 19Z"
            stroke={`url(#${gMain})`}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M17 20C12 26 12 38 17 44M47 20C52 26 52 38 47 44"
            stroke={pal.light}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M32 5 35.5 15 32 19 28.5 15Z" fill={`url(#${gMain})`} />
          <path d="M32 59 35.5 49 32 45 28.5 49Z" fill={`url(#${gMain})`} />
        </g>
      ) : null}

      {/* ========== Level 4（行家里手）：翡翠四向流刃翼 ========== */}
      {level === 4 ? (
        <g>
          <path
            d="M14 26C15 17 22 12 30 13M50 26C49 17 42 12 34 13M14 38C15 47 22 52 30 51M50 38C49 47 42 52 34 51"
            stroke={`url(#${gMain})`}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d="M10 32C15 24 19 22 23 23M54 32C49 24 45 22 41 23M10 32C15 40 19 42 23 41M54 32C49 40 45 42 41 41"
            stroke={pal.light}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path d="M32 4 35.5 16 32 20 28.5 16Z" fill={`url(#${gMain})`} />
          <path d="M32 60 35.5 48 32 44 28.5 48Z" fill={`url(#${gMain})`} />
        </g>
      ) : null}

      {/* ========== Level 5（一方豪杰）：紫晶星轨 + 锐利纵矛 ========== */}
      {level === 5 ? (
        <g>
          <ellipse
            cx="32"
            cy="32"
            rx="24"
            ry="11"
            stroke={`url(#${gMain})`}
            strokeWidth="2"
            strokeOpacity="0.9"
          />
          <path
            d="M16 21C21 15 26 13 32 13C38 13 43 15 48 21M16 43C21 49 26 51 32 51C38 51 43 49 48 43"
            stroke={pal.accent}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path d="M32 4 36 18 32 22 28 18Z" fill={`url(#${gMain})`} />
          <path d="M32 60 36 46 32 42 28 46Z" fill={`url(#${gMain})`} />
          <path d="M6 32 17 29 20 32 17 35Z" fill={pal.accent} />
          <path d="M58 32 47 29 44 32 47 35Z" fill={pal.accent} />
        </g>
      ) : null}

      {/* ========== Level 6（绝代宗师）：绯紫双翼 + 冠尖 + 下垂晶坠 ========== */}
      {level === 6 ? (
        <g>
          <path
            d="M13 32C13 20 21 13 32 11C43 13 51 20 51 32"
            stroke={`url(#${gMain})`}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M10 34C13 43 20 48 29 50M54 34C51 43 44 48 35 50"
            stroke={pal.accent}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path d="M32 4 35.5 15 32 19 28.5 15Z" fill={`url(#${gMain})`} />
          <path d="M32 54 34.5 58 32 62 29.5 58Z" fill={pal.accent} />
          <path d="M32 45 35 51 32 54 29 51Z" fill={`url(#${gMain})`} />
        </g>
      ) : null}

      {/* ========== Level 7（不朽传说）：赤焰凰翼 + 烈焰尖冠 ========== */}
      {level === 7 ? (
        <g>
          <path
            d="M12 31C11 20 18 14 27 12M52 31C53 20 46 14 37 12"
            stroke={`url(#${gMain})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M9 34C13 44 21 50 32 52C43 50 51 44 55 34"
            stroke={pal.light}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M16 39C20 44 25 46 32 47C39 46 44 44 48 39"
            stroke={pal.mid}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M32 4 36 16 32 21 28 16Z" fill={`url(#${gMain})`} />
          <path d="M32 59 35 49 32 46 29 49Z" fill={pal.mid} />
        </g>
      ) : null}

      {/* ========== Level 8（万域之王）：苍蓝星翼 + 倾斜星轨 + 底部星珠 ========== */}
      {level === 8 ? (
        <g>
          <ellipse
            cx="32"
            cy="35"
            rx="22"
            ry="8.5"
            stroke={pal.accent}
            strokeWidth="1.4"
            strokeOpacity="0.82"
          />
          <path
            d="M14 28C15 17 22 12 30 11M50 28C49 17 42 12 34 11"
            stroke={`url(#${gMain})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M13 36C16 44 22 49 32 52C42 49 48 44 51 36"
            stroke={pal.light}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path d="M32 3 36 17 32 22 28 17Z" fill={`url(#${gMain})`} />
          <circle cx="32" cy="57.5" r="2.6" fill={pal.light} stroke={pal.mid} strokeWidth="1" />
          <path d="M9 28l1.2-2.4L11.4 28l-1.2 2.4Z" fill={pal.light} />
          <path d="M55 28l1.2-2.4L57.4 28l-1.2 2.4Z" fill={pal.light} />
        </g>
      ) : null}

      {/* ========== Level 9（寰宇霸主）：赤金双层圣翼 + 冠顶星芒 ========== */}
      {level === 9 ? (
        <g>
          <path
            d="M13 28C13 17 21 11 32 10C43 11 51 17 51 28"
            stroke={`url(#${gMain})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M9 33C12 44 20 50 32 53C44 50 52 44 55 33"
            stroke={pal.light}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M15 36C18 43 24 47 32 48C40 47 46 43 49 36"
            stroke={pal.mid}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M32 6 36 18 32 22 28 18Z" fill={`url(#${gMain})`} />
          <path d="M32 60 35.5 48 32 44 28.5 48Z" fill={`url(#${gMain})`} />
          <circle cx="32" cy="3.2" r="1.5" fill={pal.light} />
        </g>
      ) : null}

      {/* ========== Level 10（创世至尊）：璨金光环 + 双交叉星轨 + 圣翼 + 四角星芒 + 贯穿光柱 ========== */}
      {level === 10 ? (
        <g>
          <circle cx="32" cy="32" r="23.5" stroke={pal.mid} strokeWidth="1.15" strokeOpacity="0.72" />
          <ellipse
            cx="32"
            cy="32"
            rx="26.5"
            ry="10.5"
            transform="rotate(-24 32 32)"
            stroke={pal.light}
            strokeWidth="1.35"
            strokeOpacity="0.88"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="26.5"
            ry="10.5"
            transform="rotate(24 32 32)"
            stroke={pal.mid}
            strokeWidth="1.25"
            strokeOpacity="0.82"
          />
          <path
            d="M14 27C15 17 22 12 30 11M50 27C49 17 42 12 34 11"
            stroke={`url(#${gMain})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M11 35C14 44 22 50 32 52C42 50 50 44 53 35"
            stroke={pal.light}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path d="M32 2 36 17 32 22 28 17Z" fill={`url(#${gMain})`} />
          <path d="M32 62 35.5 47 32 43 28.5 47Z" fill={`url(#${gMain})`} />
          <path d="M12 14l1.5-3 1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5Z" fill={pal.light} />
          <path d="M52 14l1.2-2.4 1.2 2.4 2.4 1.2-2.4 1.2-1.2 2.4-1.2-2.4-2.4-1.2Z" fill={pal.light} />
          <circle cx="13" cy="49" r="1.4" fill={pal.light} />
          <circle cx="51" cy="49" r="1.4" fill={pal.light} />
        </g>
      ) : null}

      {/* ========== 公共核心：切面四角晶芒菱星（随阶层放大并叠加强光核） ========== */}
      <g>
        {/* 外部切面菱形主星 */}
        <path
          d={
            level >= 8
              ? 'M32 14 38.5 25.5 50 32 38.5 38.5 32 50 25.5 38.5 14 32 25.5 25.5Z'
              : level >= 4
                ? 'M32 16 37.5 26.5 48 32 37.5 37.5 32 48 26.5 37.5 16 32 26.5 26.5Z'
                : 'M32 18 36.5 27.5 46 32 36.5 36.5 32 46 27.5 36.5 18 32 27.5 27.5Z'
          }
          fill={`url(#${gFacet})`}
          stroke={pal.light}
          strokeWidth="1"
          strokeLinejoin="round"
        />
        {/* 立体切面暗部（右下半） */}
        <path
          d={
            level >= 8
              ? 'M32 32 50 32 38.5 38.5 32 50Z'
              : level >= 4
                ? 'M32 32 48 32 37.5 37.5 32 48Z'
                : 'M32 32 46 32 36.5 36.5 32 46Z'
          }
          fill={pal.deep}
          fillOpacity="0.45"
        />
        {/* 立体切面亮部（左上半） */}
        <path
          d={
            level >= 8
              ? 'M32 14 25.5 25.5 14 32 32 32Z'
              : level >= 4
                ? 'M32 16 26.5 26.5 16 32 32 32Z'
                : 'M32 18 27.5 27.5 18 32 32 32Z'
          }
          fill={pal.light}
          fillOpacity="0.6"
        />
        {/* 内嵌菱晶核心（2阶以上出现） */}
        {level >= 2 ? (
          <path
            d={
              level >= 9
                ? 'M32 21 36.5 27.5 43 32 36.5 36.5 32 43 27.5 36.5 21 32 27.5 27.5Z'
                : 'M32 24 35.5 28.5 40 32 35.5 35.5 32 40 28.5 35.5 24 32 28.5 28.5Z'
            }
            fill={pal.accent}
            fillOpacity={level === 10 ? '0.96' : '0.85'}
          />
        ) : null}
      </g>
    </svg>
  )
}

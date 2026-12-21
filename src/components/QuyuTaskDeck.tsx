import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { MOTION_EASE } from '@/lib/motion'

export type QuyuTaskCardKey = 'opening' | 'inspection' | 'teaching' | 'special'

export interface QuyuTaskDeckItem {
  key: QuyuTaskCardKey
  label: string
  shortLabel?: string
  count: number
  tone: 'blue' | 'mint' | 'violet' | 'coral'
  content: ReactNode
}

export interface QuyuTaskDeckProps {
  cards: QuyuTaskDeckItem[]
  /** 简洁模式（点亮「简」）：默认叠放不展开，点击展开/收起；不亮时默认展开置顶卡 */
  compactMode?: boolean
  /** 某张卡片内部正在编辑（如排期草稿/输入中）时，保持该卡展开 */
  keepOpenKey?: QuyuTaskCardKey | null
  /** 当前展开的卡片变化回调 */
  onActiveChange?: (key: QuyuTaskCardKey | null) => void
}

const DEFAULT_ORDER: QuyuTaskCardKey[] = ['opening', 'inspection', 'teaching', 'special']
const ORDER_STORAGE_KEY = 'bonbon.quyu.taskDeckOrder.v2'

function readSavedOrder(): QuyuTaskCardKey[] {
  try {
    const raw = window.localStorage.getItem(ORDER_STORAGE_KEY)
    if (!raw) return DEFAULT_ORDER
    const parsed = JSON.parse(raw)
    if (
      Array.isArray(parsed) &&
      parsed.length === DEFAULT_ORDER.length &&
      DEFAULT_ORDER.every((k) => parsed.includes(k))
    ) {
      return parsed as QuyuTaskCardKey[]
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_ORDER
}

function getShortLabel(card: QuyuTaskDeckItem): string {
  if (card.shortLabel) return card.shortLabel
  return card.label.replace(/任务$/, '')
}

export function QuyuTaskDeck({
  cards,
  compactMode = false,
  keepOpenKey = null,
  onActiveChange
}: QuyuTaskDeckProps) {
  const [order, setOrder] = useState<QuyuTaskCardKey[]>(readSavedOrder)
  const [selectedKey, setSelectedKey] = useState<QuyuTaskCardKey | null>(null)
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null)

  /* 切换到简洁模式（点亮「简」）时自动收起恢复叠放 */
  useEffect(() => {
    if (compactMode) {
      setSelectedKey(null)
    }
  }, [compactMode])

  const cardMap = new Map(cards.map((c) => [c.key, c]))
  const orderedCards = order
    .map((k) => cardMap.get(k))
    .filter((c): c is QuyuTaskDeckItem => Boolean(c))

  /* 纯点击切换，不随鼠标触碰误切：
     - 简（compactMode=true）：默认不展开，仅点击某卡展开（再点收起）
     - 详（compactMode=false）：默认展开置顶首卡，点击任意卡切换 */
  const expandedKey: QuyuTaskCardKey | null =
    keepOpenKey ??
    selectedKey ??
    (compactMode ? null : orderedCards[0]?.key ?? null)

  useEffect(() => {
    onActiveChange?.(expandedKey)
  }, [expandedKey, onActiveChange])

  const activeCard = expandedKey ? cardMap.get(expandedKey) ?? null : null

  const handlePinToFront = (key: QuyuTaskCardKey) => {
    setOrder((prev) => {
      const next: QuyuTaskCardKey[] = [key, ...prev.filter((k) => k !== key)]
      try {
        window.localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const handleCardClick = (key: QuyuTaskCardKey) => {
    if (compactMode) {
      setSelectedKey((prev) => (prev === key ? null : key))
    } else {
      setSelectedKey(key)
    }
  }

  const isStacked = expandedKey === null
  const activeSlotKey = expandedKey ?? orderedCards[0]?.key ?? 'opening'

  const orderedBySlot = (() => {
    const active = orderedCards.find((c) => c.key === activeSlotKey)
    const rest = orderedCards.filter((c) => c.key !== activeSlotKey)
    return active ? [active, ...rest] : orderedCards
  })()

  /* 50% 真透视亚克力毛玻璃（backdrop-blur-sm 4px 短半径模糊）：
     - 重叠区域如实透出后卡真实位置的模糊色块
     - 弹起高出后卡的区域仅透出页面底色，不再因 24px 大半径模糊把后卡颜色涂到前卡顶边 */
  const GLASS_TONE: Record<QuyuTaskDeckItem['tone'], string> = {
    blue: 'from-[#2563EB]/84 to-[#1D4ED8]/74 dark:from-[#3B82F6]/80 dark:to-[#1E40AF]/68',
    mint: 'from-[#059669]/84 to-[#047857]/74 dark:from-[#10B981]/78 dark:to-[#047857]/66',
    violet: 'from-[#0891B2]/84 to-[#0E7490]/74 dark:from-[#06B6D4]/78 dark:to-[#155E75]/66',
    coral: 'from-[#E11D48]/84 to-[#BE123C]/74 dark:from-[#F43F5E]/78 dark:to-[#9F1239]/66'
  }

  return (
    <div
      className={`quyu-task-deck relative isolate z-0${isStacked ? ' is-stacked' : ' is-expanded'}`}
      aria-label="任务卡片堆叠区"
    >
      {/* 等宽绝对定位 + 50% 透视毛玻璃弹起叠层 */}
      <div
        className="relative h-[78px] w-full select-none"
        role="tablist"
        aria-label="任务类型卡片"
        onMouseLeave={() => setHoveredSlot(null)}
      >
        {orderedCards.map((card) => {
          const slotIndex = Math.max(
            0,
            orderedBySlot.findIndex((c) => c.key === card.key)
          )
          const isActive = slotIndex === 0
          const isOpen = expandedKey === card.key
          const isFirstPinned = orderedCards[0]?.key === card.key
          const baseScale = 1 - slotIndex * 0.04
          const isHoveredBack = hoveredSlot !== null && hoveredSlot > 0 && slotIndex === hoveredSlot
          const targetX = slotIndex * 24
          const targetScale = isHoveredBack ? Math.min(1, baseScale + 0.03) : baseScale
          const targetY = isHoveredBack ? -8 : 0

          return (
            <motion.button
              key={card.key}
              type="button"
              role="tab"
              aria-selected={isOpen}
              initial={false}
              animate={{
                x: `${targetX}%`,
                scale: targetScale,
                y: targetY
              }}
              whileTap={{ scale: isActive ? 0.985 : Math.max(0.84, targetScale - 0.025) }}
              transition={{
                type: 'spring',
                stiffness: 320,
                damping: 24,
                mass: 0.8
              }}
              onMouseEnter={() => {
                if (!isActive) setHoveredSlot(slotIndex)
                else setHoveredSlot(null)
              }}
              onClick={() => handleCardClick(card.key)}
              style={{
                transformOrigin: 'right center',
                zIndex: 40 - slotIndex * 10
              }}
              className={`absolute bottom-0 left-0 top-0 w-[58%] cursor-pointer overflow-hidden rounded-xl border border-white/55 bg-gradient-to-br text-left text-white backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 dark:border-white/28 dark:text-slate-50 ${
                GLASS_TONE[card.tone]
              } ${
                isActive
                  ? 'shadow-[inset_0_1px_0_rgba(255,255,255,0.68),inset_0_-1px_0_rgba(0,0,0,0.08),0_10px_20px_-8px_rgba(15,23,42,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.34),inset_0_-1px_0_rgba(0,0,0,0.24),0_12px_24px_-8px_rgba(0,0,0,0.56)]'
                  : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.58),inset_0_-1px_0_rgba(0,0,0,0.08),0_8px_16px_-8px_rgba(15,23,42,0.2)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.26),0_10px_20px_-8px_rgba(0,0,0,0.5)]'
              }`}
            >
              {/* 斜向玻璃反光层 */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/5 via-white/15 to-white/30"
              />

              {/* 切换为激活态时单次斜向高光扫过（0.55s，仅播放一次） */}
              {isActive ? (
                <motion.span
                  key={`sweep-${card.key}-${activeSlotKey}`}
                  aria-hidden="true"
                  initial={{ x: '-130%' }}
                  animate={{ x: '220%' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                />
              ) : null}

              {/* 左侧激活态完整信息区：标题左置、大数字右置、置顶图钉固定右上角不重叠 */}
              <motion.div
                initial={false}
                animate={{ opacity: isActive ? 1 : 0 }}
                transition={{ duration: 0.2 }}
                className="relative z-10 flex h-full w-full items-center justify-between gap-2 px-3 py-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
              >
                <span className="min-w-0 truncate text-[clamp(14px,1.05vw,18px)] font-bold tracking-wide text-white">
                  {card.label}
                </span>
                {!isFirstPinned && isOpen ? (
                  <>
                    <span
                      role="button"
                      tabIndex={0}
                      className="absolute right-2 top-1.5 grid h-[20px] w-[20px] place-items-center rounded-full bg-white/20 text-white transition-colors hover:bg-white/35"
                      title={`置顶「${card.label}」到最前`}
                      aria-label={`置顶${card.label}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handlePinToFront(card.key)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation()
                          handlePinToFront(card.key)
                        }
                      }}
                    >
                      <Ico name="thumbtack" size={11} />
                    </span>
                    <span className="shrink-0 self-end text-[clamp(24px,2vw,30px)] font-bold leading-none tracking-tight tabular-nums text-white">
                      {card.count}
                    </span>
                  </>
                ) : (
                  <span className="shrink-0 text-[clamp(26px,2.2vw,36px)] font-bold leading-none tracking-tight tabular-nums text-white">
                    {card.count}
                  </span>
                )}
              </motion.div>

              {/* 右侧窄条露出区（后排严格右对齐，绝不遮字） */}
              <motion.div
                initial={false}
                animate={{ opacity: isActive ? 0 : 1 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-[40px] flex-col items-center justify-center gap-1 pr-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-white/90" />
                <span className="whitespace-nowrap text-[10.5px] font-semibold leading-tight text-white/95">
                  {getShortLabel(card)}
                </span>
                <span className="text-[12px] font-bold leading-none tabular-nums text-white">
                  {card.count}
                </span>
              </motion.div>
            </motion.button>
          )
        })}
      </div>

      {/* 展开的底部完整任务页 */}
      <AnimatePresence initial={false}>
        {activeCard ? (
          <motion.div
            key="deck-panel"
            className={`quyu-deck-panel is-tone-${activeCard.tone}`}
            initial={{ height: 0, opacity: 0, y: -8 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -8 }}
            transition={{
              height: { duration: 0.24, ease: MOTION_EASE },
              opacity: { duration: 0.18, ease: MOTION_EASE },
              y: { duration: 0.2, ease: MOTION_EASE }
            }}
          >
            <div className="quyu-deck-panel-inner">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeCard.key}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.16, ease: MOTION_EASE }}
                  className="quyu-deck-card-body"
                >
                  {activeCard.content}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

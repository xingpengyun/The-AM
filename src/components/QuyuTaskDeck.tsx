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

const DEFAULT_ORDER: QuyuTaskCardKey[] = ['opening', 'special', 'inspection', 'teaching']
const ORDER_STORAGE_KEY = 'bonbon.quyu.taskDeckOrder.v3'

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
  const [jumpState, setJumpState] = useState<{
    key: QuyuTaskCardKey
    fromSlot: number
    tick: number
  } | null>(null)

  /* 切换到简洁模式（点亮「简」）时自动收起恢复叠放 */
  useEffect(() => {
    if (compactMode) {
      setSelectedKey(null)
    }
  }, [compactMode])

  useEffect(() => {
    if (!jumpState) return
    const timer = window.setTimeout(() => {
      setJumpState((prev) => (prev?.tick === jumpState.tick ? null : prev))
    }, 480)
    return () => window.clearTimeout(timer)
  }, [jumpState])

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

  const handleCardClick = (key: QuyuTaskCardKey, slotIndex: number) => {
    if (slotIndex > 0) {
      setHoveredSlot(null)
      setJumpState((prev) => ({
        key,
        fromSlot: slotIndex,
        tick: (prev?.tick ?? 0) + 1
      }))
    }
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

  /* 双主题淡雅实体卡色板（呼应下方 PeixunWalletCardStack 的瓷感/金属体系，略沉稳半阶以拉开主次）：
     - 浅色模式：低饱和矿石/瓷感金属灰调，淡雅不艳丽，靠明暗层级与投影稳稳压住下方门店列表
     - 深色模式：黑曜石玄武钢 / 枪灰 / 冷青黑曜 / 暗绯玫瑰钛 + 精致微光边，与下方暗色金属卡浑然一体 */
  const GLASS_TONE: Record<QuyuTaskDeckItem['tone'], string> = {
    blue: 'from-[#E4EAF3] to-[#CDD7E6] text-[#1A2433] border-[#334E68]/[0.20] dark:from-[#2C3A4E] dark:to-[#161E29] dark:text-[#EDF3FA] dark:border-[#94B0CE]/[0.38]',
    mint: 'from-[#E2EBE8] to-[#CBDBD5] text-[#1F2F2A] border-[#3E5C52]/[0.19] dark:from-[#243833] dark:to-[#121D1A] dark:text-[#E4F0EC] dark:border-[#7CA89B]/[0.36]',
    violet: 'from-[#E7E9F0] to-[#D3D6E2] text-[#222534] border-[#4A4E69]/[0.18] dark:from-[#3B3F4D] dark:to-[#1C1F27] dark:text-[#F1F3F8] dark:border-[#B6BCCB]/[0.34]',
    coral: 'from-[#F1E8E2] to-[#E1D2C9] text-[#352620] border-[#7D5E52]/[0.20] dark:from-[#47332F] dark:to-[#201614] dark:text-[#F7EAE5] dark:border-[#CE9C8F]/[0.38]'
  }

  return (
    <div
      className={`quyu-task-deck relative z-30 overflow-visible pt-2.5${isStacked ? ' is-stacked' : ' is-expanded'}`}
      aria-label="任务卡片堆叠区"
    >
      {/* 等宽绝对定位 + 50% 透视毛玻璃弹起叠层 */}
      <div
        className="relative h-[78px] w-full overflow-visible select-none"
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
          const isJumping = Boolean(jumpState && jumpState.key === card.key && isActive)
          const targetX = slotIndex * 24
          const targetScale = baseScale
          const targetY = isHoveredBack ? -10 : 0
          const jumpFromX = jumpState ? `${jumpState.fromSlot * 24}%` : '24%'
          const jumpMidX = jumpState ? `${Math.max(8, jumpState.fromSlot * 14)}%` : '12%'
          const jumpFromScale = jumpState ? 1 - jumpState.fromSlot * 0.04 : 0.96

          return (
            <motion.button
              key={card.key}
              type="button"
              role="tab"
              aria-selected={isOpen}
              initial={false}
              animate={
                isJumping
                  ? {
                      x: [jumpFromX, jumpMidX, '0%'],
                      y: [-10, -58, 0],
                      scale: [jumpFromScale, 1.04, 1],
                      rotate: [0, -2.5, 0]
                    }
                  : {
                      x: `${targetX}%`,
                      scale: targetScale,
                      y: targetY,
                      rotate: 0
                    }
              }
              whileTap={{ scale: isActive ? 0.985 : Math.max(0.84, targetScale - 0.025) }}
              transition={
                isJumping
                  ? {
                      duration: 0.46,
                      times: [0, 0.44, 1],
                      ease: [0.22, 1, 0.36, 1]
                    }
                  : {
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      mass: 0.8
                    }
              }
              onMouseEnter={() => {
                if (!isActive) setHoveredSlot(slotIndex)
                else setHoveredSlot(null)
              }}
              onClick={() => handleCardClick(card.key, slotIndex)}
              style={{
                transformOrigin: 'right center',
                zIndex: isJumping ? 60 : 40 - slotIndex * 10
              }}
              className={`absolute bottom-0 left-0 top-0 w-[58%] cursor-pointer overflow-hidden rounded-xl border bg-gradient-to-br text-left backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50 dark:focus-visible:ring-white/50 ${
                GLASS_TONE[card.tone]
              } ${
                isActive
                  ? 'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),inset_0_-1px_0_rgba(15,23,42,0.06),0_12px_26px_-10px_rgba(15,23,42,0.26),0_3px_6px_-2px_rgba(15,23,42,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.26),inset_0_-1px_0_rgba(0,0,0,0.58),0_14px_28px_-10px_rgba(0,0,0,0.86),0_2px_6px_-1px_rgba(0,0,0,0.55)]'
                  : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.80),inset_0_-1px_0_rgba(15,23,42,0.05),0_8px_18px_-10px_rgba(15,23,42,0.19),0_2px_4px_-1px_rgba(15,23,42,0.07)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_-1px_0_rgba(0,0,0,0.45),0_10px_22px_-9px_rgba(0,0,0,0.72)]'
              }`}
            >
              {/* 柔和哑光斜向反光层 */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/[0.04] via-white/[0.14] to-white/[0.32] dark:from-white/[0.01] dark:via-white/[0.04] dark:to-white/[0.09]"
              />

              {/* 切换为激活态时单次斜向高光扫过（0.55s，仅播放一次） */}
              {isActive ? (
                <motion.span
                  key={`sweep-${card.key}-${activeSlotKey}`}
                  aria-hidden="true"
                  initial={{ x: '-130%' }}
                  animate={{ x: '220%' }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-white/45 to-transparent dark:via-white/20"
                />
              ) : null}

              {/* 左侧激活态完整信息区：标题左置、大数字右置、置顶图钉固定右上角不重叠 */}
              <motion.div
                initial={false}
                animate={{ opacity: isActive ? 1 : 0 }}
                transition={{ duration: 0.2 }}
                className="relative z-10 flex h-full w-full items-center justify-between gap-2 px-3 py-2 dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
              >
                <span className="min-w-0 truncate text-[clamp(14px,1.05vw,18px)] font-bold tracking-wide">
                  {card.label}
                </span>
                {!isFirstPinned && isOpen ? (
                  <>
                    <span
                      role="button"
                      tabIndex={0}
                      className="absolute right-2 top-1.5 grid h-[20px] w-[20px] place-items-center rounded-full bg-black/[0.08] text-current transition-colors hover:bg-black/[0.14] dark:bg-white/[0.16] dark:hover:bg-white/[0.28]"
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
                    <span className="shrink-0 self-end text-[clamp(24px,2vw,30px)] font-bold leading-none tracking-tight tabular-nums">
                      {card.count}
                    </span>
                  </>
                ) : (
                  <span className="shrink-0 text-[clamp(26px,2.2vw,36px)] font-bold leading-none tracking-tight tabular-nums">
                    {card.count}
                  </span>
                )}
              </motion.div>

              {/* 右侧窄条露出区（后排严格右对齐，绝不遮字） */}
              <motion.div
                initial={false}
                animate={{ opacity: isActive ? 0 : 1 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-[40px] flex-col items-center justify-center gap-1 pr-0.5 dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
              >
                <span className="whitespace-nowrap text-[10.5px] font-semibold leading-tight opacity-85">
                  {getShortLabel(card)}
                </span>
                <span className="text-[12px] font-bold leading-none tabular-nums">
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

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

const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85
}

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

/** 计算每张卡片在横向 3D 透视轨道上的精确几何位置与旋转角度 */
function computeCardGeometry(
  index: number,
  total: number,
  activeIndex: number
): {
  left: string
  width: string
  y: number
  scale: number
  rotateY: number
  zIndex: number
} {
  /* 1. 默认未展开：横向 3D 层叠卡片堆叠态 */
  if (activeIndex < 0) {
    if (total === 4) {
      const stacked = [
        { left: 0, width: 46, y: 0, scale: 1, rotateY: 0, zIndex: 40 },
        { left: 20, width: 44, y: 2, scale: 0.96, rotateY: -10, zIndex: 30 },
        { left: 38, width: 44, y: 4, scale: 0.92, rotateY: -15, zIndex: 20 },
        { left: 56, width: 44, y: 6, scale: 0.88, rotateY: -20, zIndex: 10 }
      ]
      const slot = stacked[index] ?? stacked[stacked.length - 1]
      return {
        left: `${slot.left}%`,
        width: `${slot.width}%`,
        y: slot.y,
        scale: slot.scale,
        rotateY: slot.rotateY,
        zIndex: slot.zIndex
      }
    }
    const step = total > 1 ? 54 / (total - 1) : 0
    return {
      left: `${index * step}%`,
      width: '46%',
      y: index * 2,
      scale: 1 - index * 0.04,
      rotateY: index === 0 ? 0 : -(8 + index * 4),
      zIndex: 40 - index * 10
    }
  }

  /* 2. 抽屉展开态：激活卡正面拉出，左右卡片 3D 侧身透视叠收 */
  const step = total >= 4 ? 13.5 : 16.5
  const stackCardW = 28
  const activeW = 100 - (total - 1) * step
  const activeLeft = activeIndex * step

  if (index === activeIndex) {
    return {
      left: `${activeLeft}%`,
      width: `${activeW}%`,
      y: -2,
      scale: 1,
      rotateY: 0,
      zIndex: 40
    }
  }

  const dist = Math.abs(index - activeIndex)
  const angle = Math.min(22, 10 + (dist - 1) * 5)

  if (index < activeIndex) {
    return {
      left: `${index * step}%`,
      width: `${stackCardW}%`,
      y: dist * 2,
      scale: Math.max(0.87, 1 - dist * 0.04),
      rotateY: angle,
      zIndex: 34 - dist * 8
    }
  }

  const rightEdge = activeLeft + activeW + dist * step
  return {
    left: `${rightEdge - stackCardW}%`,
    width: `${stackCardW}%`,
    y: dist * 2,
    scale: Math.max(0.87, 1 - dist * 0.04),
    rotateY: -angle,
    zIndex: 34 - dist * 8
  }
}

export function QuyuTaskDeck({
  cards,
  compactMode = false,
  keepOpenKey = null,
  onActiveChange
}: QuyuTaskDeckProps) {
  const [order, setOrder] = useState<QuyuTaskCardKey[]>(readSavedOrder)
  const [selectedKey, setSelectedKey] = useState<QuyuTaskCardKey | null>(null)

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
  const activeIndex = expandedKey
    ? orderedCards.findIndex((c) => c.key === expandedKey)
    : -1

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

  return (
    <div
      className={`quyu-task-deck${isStacked ? ' is-stacked' : ' is-expanded'}`}
      aria-label="任务卡片堆叠区"
    >
      {/* 绝对定位物理滑动轨道：仅点击切换，切换时所有卡片丝滑左右滑动 */}
      <div className="quyu-deck-row" role="tablist" aria-label="任务类型卡片">
        {orderedCards.map((card, index) => {
          const isOpen = expandedKey === card.key
          const isFirst = index === 0
          const isTucked = !isStacked && !isOpen
          const isTuckedLeft = isTucked && index < activeIndex
          const isTuckedRight = isTucked && index > activeIndex
          const isPeeking = isStacked && !isFirst
          const geom = computeCardGeometry(index, orderedCards.length, activeIndex)

          return (
            <motion.div
              key={card.key}
              initial={false}
              animate={{
                left: geom.left,
                width: geom.width,
                y: geom.y,
                scale: geom.scale,
                rotateY: geom.rotateY
              }}
              transition={SLIDE_SPRING}
              role="tab"
              tabIndex={0}
              aria-selected={isOpen}
              onClick={() => handleCardClick(card.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleCardClick(card.key)
                }
              }}
              className={`quyu-deck-card is-tone-${card.tone} is-depth-${index}${
                isOpen ? ' is-open' : ''
              }${isFirst ? ' is-first' : ''}${isTucked ? ' is-tucked' : ''}${
                isTuckedLeft ? ' is-tucked-left' : ''
              }${isTuckedRight ? ' is-tucked-right' : ''}${
                isPeeking ? ' is-peeking' : ''
              }`}
              style={{ zIndex: geom.zIndex }}
            >
              {isTucked ? (
                <div
                  className={`quyu-deck-tucked-inner${
                    isTuckedLeft ? ' is-align-left' : ' is-align-right'
                  }`}
                >
                  <span className="quyu-deck-dot" aria-hidden="true" />
                  <span className="quyu-deck-tucked-label">
                    {getShortLabel(card)}
                  </span>
                  <span className="quyu-deck-tucked-count">{card.count}</span>
                </div>
              ) : isPeeking ? (
                <div className="quyu-deck-peek-inner">
                  <span className="quyu-deck-dot" aria-hidden="true" />
                  <span className="quyu-deck-tucked-label">
                    {getShortLabel(card)}
                  </span>
                  <span className="quyu-deck-tucked-count">{card.count}</span>
                </div>
              ) : (
                <div className="quyu-deck-main-inner">
                  <div className="quyu-deck-card-top">
                    <span className="quyu-deck-dot" aria-hidden="true" />
                    <span className="quyu-deck-count">{card.count}</span>
                    {!isFirst && isOpen ? (
                      <button
                        type="button"
                        className="quyu-deck-pin-btn"
                        title={`置顶「${card.label}」到最前`}
                        aria-label={`置顶${card.label}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          handlePinToFront(card.key)
                        }}
                      >
                        <Ico name="thumbtack" size={12} />
                      </button>
                    ) : null}
                  </div>
                  <div className="quyu-deck-label">{card.label}</div>
                </div>
              )}
            </motion.div>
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

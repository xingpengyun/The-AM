import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { cn } from '@/lib/utils'

export interface WalletStoreCardDescriptor {
  id: string
  name: string
  metaRight: string
  isScheduled: boolean
  isOverload?: boolean
  dotClass?: string
  draggable?: boolean
  onDragStart?: (e: React.DragEvent<HTMLButtonElement>) => void
  onDragEnd?: () => void
  renderFront: () => ReactNode
}

export interface PeixunWalletCardStackProps {
  cards: WalletStoreCardDescriptor[]
  selectedId?: string | null
  onBringToFront?: (id: string) => void
  className?: string
}

interface PickingState {
  id: string
  slotIndex: number
}

const PAGE_SIZE = 10
const PULL_DURATION_MS = 560
const PICK_HOLD_MS = 260
const CARD_STEP_Y = 26
const INSET_STEP_X = 3
const MAX_INSET_STEPS = 2
const DEFAULT_CARD_HEIGHT = 196

const PULL_TRANSITION = {
  duration: 0.56,
  ease: [0.22, 1, 0.36, 1] as const
}

const PLACE_TRANSITION = {
  duration: 0.85,
  ease: [0.22, 1, 0.36, 1] as const
}

/* 10 套互不重复的高级银行卡质感色板（对应每叠 10 张，明暗交替、一目了然） */
const CARD_PALETTES = [
  {
    // 1. 暖杏桃
    surface:
      'bg-[#FFC79E] text-[#1C1917] shadow-[0_8px_22px_-10px_rgba(229,174,132,0.55)] dark:bg-[#4A301F] dark:text-[#FFE4CE]',
    dot: 'bg-[#1C1917]/50 dark:bg-[#FFC79E]'
  },
  {
    // 2. 曜石黑
    surface:
      'bg-[#18181B] text-white shadow-[0_8px_22px_-10px_rgba(0,0,0,0.48)] dark:bg-[#222228] dark:text-white',
    dot: 'bg-white/75'
  },
  {
    // 3. 品牌靛蓝
    surface:
      'bg-[#4F46E5] text-white shadow-[0_8px_22px_-10px_rgba(79,70,229,0.5)] dark:bg-[#3730A3] dark:text-white',
    dot: 'bg-white/80'
  },
  {
    // 4. 冰川天蓝
    surface:
      'bg-[#BAE6FD] text-[#0C4A6E] shadow-[0_8px_22px_-10px_rgba(56,189,248,0.42)] dark:bg-[#133A52] dark:text-[#E0F2FE]',
    dot: 'bg-[#0284C7] dark:bg-[#7DD3FC]'
  },
  {
    // 5. 森林翡翠
    surface:
      'bg-[#0F766E] text-white shadow-[0_8px_22px_-10px_rgba(15,118,110,0.48)] dark:bg-[#115E59] dark:text-[#CCFBF1]',
    dot: 'bg-[#5EEAD4]'
  },
  {
    // 6. 琥珀暖金
    surface:
      'bg-[#FDE68A] text-[#78350F] shadow-[0_8px_22px_-10px_rgba(245,158,11,0.42)] dark:bg-[#4A3611] dark:text-[#FEF3C7]',
    dot: 'bg-[#B45309] dark:bg-[#FCD34D]'
  },
  {
    // 7. 皇家紫罗兰
    surface:
      'bg-[#7C3AED] text-white shadow-[0_8px_22px_-10px_rgba(124,58,237,0.48)] dark:bg-[#5B21B6] dark:text-[#EDE9FE]',
    dot: 'bg-[#DDD6FE]'
  },
  {
    // 8. 鼠尾草薄荷
    surface:
      'bg-[#A7F3D0] text-[#064E3B] shadow-[0_8px_22px_-10px_rgba(16,185,129,0.4)] dark:bg-[#124536] dark:text-[#D1FAE5]',
    dot: 'bg-[#059669] dark:bg-[#6EE7B7]'
  },
  {
    // 9. 珊瑚玫瑰
    surface:
      'bg-[#E11D48] text-white shadow-[0_8px_22px_-10px_rgba(225,29,72,0.46)] dark:bg-[#9F1239] dark:text-[#FFE4E6]',
    dot: 'bg-[#FECDD3]'
  },
  {
    // 10. 深海钴蓝
    surface:
      'bg-[#0284C7] text-white shadow-[0_8px_22px_-10px_rgba(2,132,199,0.48)] dark:bg-[#075985] dark:text-[#E0F2FE]',
    dot: 'bg-[#BAE6FD]'
  }
] as const

export function PeixunWalletCardStack({
  cards,
  selectedId,
  onBringToFront,
  className
}: PeixunWalletCardStackProps) {
  const [orderedIds, setOrderedIds] = useState<string[]>(() => cards.map((c) => c.id))
  const [pageIndex, setPageIndex] = useState(0)
  const [picking, setPicking] = useState<PickingState | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [frontHeight, setFrontHeight] = useState(DEFAULT_CARD_HEIGHT)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const frontContentRef = useRef<HTMLDivElement | null>(null)

  /* 为每张卡绑定稳定色板（抽出跳前时颜色保持一致） */
  const paletteById = useMemo(() => {
    const map = new Map<string, (typeof CARD_PALETTES)[number]>()
    cards.forEach((c, idx) => {
      map.set(c.id, CARD_PALETTES[idx % CARD_PALETTES.length])
    })
    return map
  }, [cards])

  useEffect(() => {
    const validIds = new Set(cards.map((c) => c.id))
    setOrderedIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id))
      const added = cards.map((c) => c.id).filter((id) => !kept.includes(id))
      return [...added, ...kept]
    })
  }, [cards])

  /* 筛选变化时安全钳制页码，并取消进行中的抽出动画 */
  const totalPages = Math.max(1, Math.ceil(orderedIds.length / PAGE_SIZE))
  const safePageIndex = Math.min(pageIndex, totalPages - 1)

  useEffect(() => {
    if (pageIndex !== safePageIndex) {
      setPageIndex(safePageIndex)
    }
  }, [pageIndex, safePageIndex])

  /* 外部选中某门店（例如点击右侧甘特图条）时，自动跳到它所在那一叠并置前 */
  useEffect(() => {
    if (!selectedId) return
    const cardIdx = orderedIds.indexOf(selectedId)
    if (cardIdx === -1) return
    const targetPage = Math.floor(cardIdx / PAGE_SIZE)
    setPageIndex(targetPage)
    setOrderedIds((prev) => {
      const idx = prev.indexOf(selectedId)
      if (idx === -1) return prev
      const pageStart = targetPage * PAGE_SIZE
      const pageEnd = Math.min(prev.length, pageStart + PAGE_SIZE)
      if (idx === pageEnd - 1) return prev
      const next = prev.slice()
      next.splice(idx, 1)
      next.splice(pageEnd - 1, 0, selectedId)
      return next
    })
  }, [selectedId])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  /* 动态监听最前卡实际高度（展开内联表单时整个卡堆自动顺滑撑开） */
  useEffect(() => {
    const el = frontContentRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const next = Math.ceil(el.getBoundingClientRect().height)
      if (next > 80) setFrontHeight(next)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [orderedIds, safePageIndex, cards])

  if (cards.length === 0) return null

  const cardMap = new Map(cards.map((c) => [c.id, c]))
  const allOrderedCards = orderedIds
    .map((id) => cardMap.get(id))
    .filter((c): c is WalletStoreCardDescriptor => Boolean(c))

  if (allOrderedCards.length === 0) return null

  const pageStart = safePageIndex * PAGE_SIZE
  const visibleCards = allOrderedCards.slice(pageStart, pageStart + PAGE_SIZE)
  const totalVisible = visibleCards.length
  const backCount = Math.max(0, totalVisible - 1)
  const frontCard = visibleCards[totalVisible - 1]

  const hasBackCards = backCount > 0
  const stackHeight = backCount * CARD_STEP_Y + frontHeight

  const getSlotPosition = (slotIndex: number) => {
    const isFront = slotIndex >= backCount
    if (isFront) {
      return {
        top: backCount * CARD_STEP_Y,
        left: 0,
        right: 0
      }
    }
    const inset = Math.min(backCount - slotIndex, MAX_INSET_STEPS) * INSET_STEP_X
    return {
      top: slotIndex * CARD_STEP_Y,
      left: inset,
      right: inset
    }
  }

  const switchPage = (nextPage: number) => {
    if (nextPage < 0 || nextPage >= totalPages || nextPage === safePageIndex) return
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setPicking(null)
    setHoveredId(null)
    setPageIndex(nextPage)
  }

  const bringToFront = (cardId: string) => {
    if (picking?.id === cardId || cardId === frontCard.id) return
    const slotIndex = visibleCards.findIndex((c) => c.id === cardId)
    if (slotIndex === -1) return

    if (timerRef.current) clearTimeout(timerRef.current)
    setHoveredId(null)
    setPicking({ id: cardId, slotIndex })

    /* 阶段一（560ms + 260ms）：先在原层级向上抽出 90px 并展开卡片内容
       阶段二：更新当前页内顺序使其 zIndex 跃升至最前并滑落到前景槽位 */
    timerRef.current = setTimeout(() => {
      setOrderedIds((prev) => {
        const idx = prev.indexOf(cardId)
        if (idx === -1) return prev
        const pStart = safePageIndex * PAGE_SIZE
        const pEnd = Math.min(prev.length, pStart + PAGE_SIZE)
        const next = prev.slice()
        next.splice(idx, 1)
        next.splice(pEnd - 1, 0, cardId)
        return next
      })
      setPicking(null)
      onBringToFront?.(cardId)
      timerRef.current = null
    }, PULL_DURATION_MS + PICK_HOLD_MS)
  }

  return (
    <div className={cn('relative w-full', className)}>
      {/* 顶部抽出缓冲空间：卡片向上抽出时平滑让位 */}
      <motion.div
        initial={false}
        animate={{ paddingTop: picking ? 92 : hasBackCards ? 8 : 0 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="w-full"
      >
        <motion.div
          className="relative w-full"
          initial={false}
          animate={{ height: stackHeight }}
          transition={PLACE_TRANSITION}
        >
          {visibleCards.map((card, slotIndex) => {
            const slot = getSlotPosition(slotIndex)
            const isFront = slotIndex === totalVisible - 1
            const isPulling = picking?.id === card.id
            const isExpanded = isFront || isPulling
            const isHovered = !isExpanded && !picking && hoveredId === card.id
            const palette = paletteById.get(card.id) ?? CARD_PALETTES[0]

            /* 核心：抽出阶段保持原槽位 zIndex（从后排冒出），完成阶段跃升至 totalVisible + 5（跳到最前） */
            const targetTop = isPulling ? slot.top - 90 : slot.top
            const targetLeft = isFront ? 0 : slot.left
            const targetRight = isFront ? 0 : slot.right
            const targetZIndex = isFront ? totalVisible + 5 : slotIndex + 1

            return (
              <motion.div
                key={card.id}
                initial={false}
                animate={{
                  opacity: 1,
                  top: targetTop,
                  left: targetLeft,
                  right: targetRight,
                  y: isHovered ? -8 : 0
                }}
                onPointerEnter={() => {
                  if (!isExpanded && !picking) setHoveredId(card.id)
                }}
                onPointerLeave={() => {
                  setHoveredId((prev) => (prev === card.id ? null : prev))
                }}
                transition={{
                  ...(isPulling ? PULL_TRANSITION : PLACE_TRANSITION),
                  y: { duration: 0.28, ease: 'easeOut' }
                }}
                style={{ zIndex: targetZIndex }}
                className={cn(
                  'absolute rounded-2xl',
                  isExpanded ? '' : cn('overflow-hidden', palette.surface)
                )}
              >
                {isExpanded ? (
                  <motion.div
                    key={`expanded-${card.id}`}
                    ref={isFront ? frontContentRef : undefined}
                    initial={isPulling ? { opacity: 0.85, scale: 0.98 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={PULL_TRANSITION}
                    className={cn(
                      'w-full rounded-2xl',
                      isPulling ? 'shadow-[0_18px_40px_-14px_rgba(15,23,42,0.32)]' : ''
                    )}
                  >
                    {card.renderFront()}
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    draggable={card.draggable}
                    onDragStart={card.onDragStart}
                    onDragEnd={card.onDragEnd}
                    onClick={() => bringToFront(card.id)}
                    title={card.draggable ? '点击抽出查看详情，或直接拖入右侧时间轴排期' : '点击抽出查看详情'}
                    className={cn(
                      'flex h-[74px] w-full items-start justify-between rounded-2xl px-4 pt-2 pb-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
                      card.draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Ico name="store" size={12} className="shrink-0 opacity-85" />
                      <span className="truncate text-[12px] font-semibold tracking-tight">
                        {card.name}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          'size-1.5 rounded-full',
                          card.dotClass ?? palette.dot
                        )}
                      />
                      <span className="font-mono text-[11px] font-medium tabular-nums opacity-90">
                        {card.metaRight}
                      </span>
                    </span>
                  </button>
                )}
              </motion.div>
            )
          })}
        </motion.div>
      </motion.div>

      {/* 超过 5 家门店时显示轻量翻页条：保持卡堆精致定高，轻松翻阅 40–50 家店 */}
      {totalPages > 1 ? (
        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            aria-label="上一叠门店"
            disabled={safePageIndex <= 0}
            onClick={() => switchPage(safePageIndex - 1)}
            className="grid h-7 w-7 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[var(--neutral-5)]"
          >
            ‹
          </button>
          <span className="min-w-[44px] text-center font-mono text-[11.5px] font-semibold tabular-nums text-[var(--ink-2)]">
            {safePageIndex + 1} / {totalPages}
          </span>
          <button
            type="button"
            aria-label="下一叠门店"
            disabled={safePageIndex >= totalPages - 1}
            onClick={() => switchPage(safePageIndex + 1)}
            className="grid h-7 w-7 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink-2)] transition-all hover:bg-[var(--neutral-4)] hover:text-[var(--ink)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[var(--neutral-5)]"
          >
            ›
          </button>
        </div>
      ) : null}
    </div>
  )
}

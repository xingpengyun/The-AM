import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
const CARD_STEP_Y = 28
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

/* 10 套高端金属银行卡质感色板（Apple Wallet / 运通黑金 / 蓝宝石 / 钛金属银，深浅金属交替、一眼像真银行卡又不花哨） */
const CARD_PALETTES = [
  {
    // 1. 运通黑金（Centurion Black）
    surface:
      'bg-gradient-to-br from-[#23252C] to-[#121318] text-[#F8FAFC] border border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_16px_-6px_rgba(0,0,0,0.45)]',
    dot: 'bg-[#E5C687]'
  },
  {
    // 2. 拉丝香槟金（Champagne Gold）
    surface:
      'bg-gradient-to-br from-[#EADAC0] to-[#D6BC93] text-[#3B2E1E] border border-[#C6A87A]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_6px_14px_-6px_rgba(120,90,45,0.28)]',
    dot: 'bg-[#7A5B32]'
  },
  {
    // 3. 蓝宝石深蓝（Sapphire Navy）
    surface:
      'bg-gradient-to-br from-[#203B63] to-[#132440] text-[#F1F5F9] border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-6px_rgba(19,36,64,0.45)]',
    dot: 'bg-[#93C5FD]'
  },
  {
    // 4. 钛金属银（Titanium Silver）
    surface:
      'bg-gradient-to-br from-[#E7EAEF] to-[#D2D8E2] text-[#1E2430] border border-[#BCC4D1] shadow-[inset_0_1px_0_rgba(255,255,255,0.72),0_6px_14px_-6px_rgba(30,41,59,0.22)]',
    dot: 'bg-[#475569]'
  },
  {
    // 5. 英伦墨绿（Racing Emerald）
    surface:
      'bg-gradient-to-br from-[#1D4738] to-[#112C23] text-[#ECFDF5] border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_16px_-6px_rgba(17,44,35,0.45)]',
    dot: 'bg-[#6EE7B7]'
  },
  {
    // 6. 玫瑰金属粉（Brushed Rose Gold）
    surface:
      'bg-gradient-to-br from-[#E9CCC5] to-[#D6AEA5] text-[#4A2521] border border-[#C4968C]/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.52),0_6px_14px_-6px_rgba(110,55,48,0.25)]',
    dot: 'bg-[#8F4B42]'
  },
  {
    // 7. 勃艮第酒红（Executive Burgundy）
    surface:
      'bg-gradient-to-br from-[#5E2534] to-[#3B1520] text-[#FFF1F2] border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_16px_-6px_rgba(59,21,32,0.45)]',
    dot: 'bg-[#FDA4AF]'
  },
  {
    // 8. 雾钢蓝银（Brushed Steel Blue）
    surface:
      'bg-gradient-to-br from-[#D2DFEE] to-[#B7C8DC] text-[#1D3552] border border-[#9FB5CE] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_6px_14px_-6px_rgba(29,53,82,0.24)]',
    dot: 'bg-[#335C87]'
  },
  {
    // 9. 午夜靛紫（Midnight Indigo）
    surface:
      'bg-gradient-to-br from-[#34307D] to-[#1F1C52] text-[#EEF2FF] border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-6px_rgba(31,28,82,0.46)]',
    dot: 'bg-[#A5B4FC]'
  },
  {
    // 10. 胡桃深咖（Warm Espresso）
    surface:
      'bg-gradient-to-br from-[#48372D] to-[#2C201A] text-[#FAF5F0] border border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_16px_-6px_rgba(44,32,26,0.45)]',
    dot: 'bg-[#E6C7A3]'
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
  const expandedNodesRef = useRef<Map<string, HTMLDivElement>>(new Map())

  const registerExpandedNode = useCallback(
    (cardId: string) => (el: HTMLDivElement | null) => {
      if (el) {
        expandedNodesRef.current.set(cardId, el)
      } else {
        expandedNodesRef.current.delete(cardId)
      }
    },
    []
  )

  /* 为每张卡绑定稳定色板（抽出跳前时颜色保持一致） */
  const paletteById = useMemo(() => {
    const map = new Map<string, (typeof CARD_PALETTES)[number]>()
    cards.forEach((c, idx) => {
      map.set(c.id, CARD_PALETTES[idx % CARD_PALETTES.length])
    })
    return map
  }, [cards])

  const prevIdsRef = useRef<Set<string>>(new Set(cards.map((c) => c.id)))
  const prevScheduledRef = useRef<Map<string, boolean>>(
    new Map(cards.map((c) => [c.id, c.isScheduled]))
  )

  useEffect(() => {
    const validIds = new Set(cards.map((c) => c.id))
    const prevIds = prevIdsRef.current
    const prevScheduled = prevScheduledRef.current

    const newlyAdded = cards.map((c) => c.id).filter((id) => !prevIds.has(id))
    const unscheduledNow = cards
      .filter((c) => prevScheduled.get(c.id) === true && !c.isScheduled)
      .map((c) => c.id)

    prevIdsRef.current = validIds
    prevScheduledRef.current = new Map(cards.map((c) => [c.id, c.isScheduled]))

    /* 放回任务 / 新增单店（1~3张回到当前列表）或「全部」里由已排期退回未排期时，直接置到第 1 页最前卡 */
    const promoted =
      prevIds.size > 0 && newlyAdded.length > 0 && newlyAdded.length <= 3
        ? newlyAdded
        : unscheduledNow.length > 0 && unscheduledNow.length <= 3
          ? unscheduledNow
          : []

    setOrderedIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id))
      const added = cards.map((c) => c.id).filter((id) => !kept.includes(id))

      if (promoted.length > 0) {
        const promotedSet = new Set(promoted)
        const base = [...kept, ...added].filter((id) => !promotedSet.has(id))
        const firstPageBackCount = Math.max(0, PAGE_SIZE - promoted.length)
        const firstPageBack = base.slice(0, firstPageBackCount)
        const rest = base.slice(firstPageBackCount)
        return [...firstPageBack, ...promoted, ...rest]
      }

      return [...added, ...kept]
    })

    if (promoted.length > 0) {
      setPageIndex(0)
    }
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

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const allOrderedCards = useMemo(
    () =>
      orderedIds
        .map((id) => cardMap.get(id))
        .filter((c): c is WalletStoreCardDescriptor => Boolean(c)),
    [orderedIds, cardMap]
  )

  const pageStart = safePageIndex * PAGE_SIZE
  const visibleCards = allOrderedCards.slice(pageStart, pageStart + PAGE_SIZE)
  const totalVisible = visibleCards.length
  const backCount = Math.max(0, totalVisible - 1)
  const frontCard = visibleCards[totalVisible - 1] ?? null
  const frontCardId = frontCard?.id ?? null

  /* 按 cardId 独立追踪每张展开卡的真实 DOM，彻底避免切卡重排时旧卡卸载把新卡 ref 覆盖为 null */
  useEffect(() => {
    if (!frontCardId) return
    const el = expandedNodesRef.current.get(frontCardId)
    if (!el) return
    const update = () => {
      const next = Math.ceil(
        Math.max(el.scrollHeight, el.getBoundingClientRect().height)
      )
      if (next > 80) setFrontHeight(next)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [frontCardId])

  if (cards.length === 0 || allOrderedCards.length === 0 || !frontCard) return null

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
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
                    ref={registerExpandedNode(card.id)}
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
                      {card.isScheduled ? (
                        <span
                          className="size-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)]"
                          title="已排期"
                          aria-label="已排期"
                        />
                      ) : null}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums opacity-90">
                      {card.metaRight}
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

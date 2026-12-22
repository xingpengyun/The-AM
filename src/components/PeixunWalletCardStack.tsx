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
const PULL_DURATION_MS = 360
const PICK_HOLD_MS = 160
const CARD_STEP_Y = 34
const INSET_STEP_X = 3
const MAX_INSET_STEPS = 2
const DEFAULT_CARD_HEIGHT = 196

const PULL_TRANSITION = {
  duration: 0.36,
  ease: [0.22, 1, 0.36, 1] as const
}

const PLACE_TRANSITION = {
  duration: 0.42,
  ease: [0.22, 1, 0.36, 1] as const
}

/* 10 套双主题自适应实体卡色板：
   - 浅色：清透瓷感低饱和彩卡，明度与色相拉开层次，契合白色工作台
   - 深色：高对比黑曜石冷峻基底 + 精致微光彩边，干净高级不发灰发脏 */
const LIGHT_CARD_SHADOW =
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),inset_0_-1px_0_rgba(15,23,42,0.04),0_8px_18px_-8px_rgba(15,23,42,0.20),0_2px_4px_-1px_rgba(15,23,42,0.08)]'
const DARK_CARD_SHADOW =
  'dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_-1px_0_rgba(0,0,0,0.65),0_10px_24px_-8px_rgba(0,0,0,0.88),0_2px_6px_-1px_rgba(0,0,0,0.6)]'

const CARD_PALETTES = [
  {
    // 1. 纯白瓷面 / 拉丝黑钛
    surface: `bg-gradient-to-br from-[#FFFFFF] to-[#EEF0F4] text-[#181B22] border border-slate-900/[0.09] dark:from-[#2C3038] dark:to-[#131519] dark:text-[#F1F5F9] dark:border-white/[0.22] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#475569] dark:bg-[#CBD5E1]'
  },
  {
    // 2. 银灰金属 / 暗金黑曜（黑配流金）
    surface: `bg-gradient-to-br from-[#E4E8EE] to-[#CFD6E0] text-[#1E2430] border border-slate-700/[0.18] dark:from-[#473B23] dark:to-[#1E180D] dark:text-[#F5E6B8] dark:border-[#D4AF37]/[0.42] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#475569] dark:bg-[#E5C158]'
  },
  {
    // 3. 暖雾米白 / 枪灰金属（Gunmetal）
    surface: `bg-gradient-to-br from-[#F7F5F0] to-[#EAE5DC] text-[#2D2924] border border-[#9E9382]/[0.22] dark:from-[#525866] dark:to-[#2B2F38] dark:text-[#F8FAFC] dark:border-[#CBD5E1]/[0.34] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#6E6557] dark:bg-[#E2E8F0]'
  },
  {
    // 4. 冷石板灰 / 锻造红铜（Burnished Copper）
    surface: `bg-gradient-to-br from-[#D6DCE5] to-[#C1CAD6] text-[#1A2230] border border-slate-700/[0.22] dark:from-[#593627] dark:to-[#29170F] dark:text-[#F7E1D4] dark:border-[#D4875E]/[0.42] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#3D4B5F] dark:bg-[#E09A73]'
  },
  {
    // 5. 珍珠白灰 / 哑光碳纤维黑
    surface: `bg-gradient-to-br from-[#F3F5F8] to-[#E3E7ED] text-[#202530] border border-slate-800/[0.12] dark:from-[#21242B] dark:to-[#0D0E12] dark:text-[#E5E9F0] dark:border-[#94A3B8]/[0.24] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#4B5563] dark:bg-[#94A3B8]'
  },
  {
    // 6. 深钛灰 / 镀铬液银（Brushed Chrome）
    surface: `bg-gradient-to-br from-[#C9D0DC] to-[#B3BCCB] text-[#141923] border border-slate-800/[0.22] dark:from-[#6B7382] dark:to-[#3E444F] dark:text-[#FFFFFF] dark:border-white/[0.40] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#334155] dark:bg-[#F8FAFC]'
  },
  {
    // 7. 香槟白金 / 曜黑青铜（Blackened Brass）
    surface: `bg-gradient-to-br from-[#F4F0E8] to-[#E3DCCE] text-[#322B20] border border-[#A3967E]/[0.24] dark:from-[#403929] dark:to-[#1C1810] dark:text-[#F2E7C9] dark:border-[#C7A967]/[0.38] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#706452] dark:bg-[#D9BF82]'
  },
  {
    // 8. 雾钢蓝灰 / 玄武钢蓝（Anodized Steel）
    surface: `bg-gradient-to-br from-[#DDE4EE] to-[#C7D1DF] text-[#1C2A3D] border border-[#5A7294]/[0.20] dark:from-[#2D3847] dark:to-[#141A22] dark:text-[#E2ECF5] dark:border-[#8BA6C4]/[0.36] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#3B516E] dark:bg-[#A6BDD6]'
  },
  {
    // 9. 暖灰砂岩 / 暗绯玫瑰钛（Rose Titanium）
    surface: `bg-gradient-to-br from-[#E6E2DA] to-[#D4CEC3] text-[#2E2A23] border border-[#8F8575]/[0.22] dark:from-[#4A3031] dark:to-[#211516] dark:text-[#F7E2DF] dark:border-[#CF928A]/[0.38] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#635B4E] dark:bg-[#DFABA4]'
  },
  {
    // 10. 冷云灰 / 冷锡铅灰（Pewter Alloy）
    surface: `bg-gradient-to-br from-[#ECEFF3] to-[#D8DEE7] text-[#1F242E] border border-slate-700/[0.16] dark:from-[#454A54] dark:to-[#22252B] dark:text-[#EEF1F6] dark:border-[#B5BDC9]/[0.30] ${LIGHT_CARD_SHADOW} ${DARK_CARD_SHADOW}`,
    dot: 'bg-[#475569] dark:bg-[#CBD2DC]'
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
  const isTouchDevice = useMemo(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window),
    []
  )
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
    <div className={cn('px-wallet-stack relative w-full', className)}>
      {/* 顶部抽出缓冲空间：卡片向上抽出时平滑让位 */}
      <motion.div
        initial={false}
        animate={{ paddingTop: picking ? 94 : hasBackCards ? 8 : 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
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

            /* 抽出阶段保持原槽位 zIndex，向上抽出 -90px 露出整张真实卡片的上半部信息；
               外层垫实本卡主题色底，避免透出后面卡片的文字造成杂乱重叠 */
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
                  y: isHovered ? -8 : 0,
                  scale: isPulling ? 1.015 : 1
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse' && !isExpanded && !picking) setHoveredId(card.id)
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    setHoveredId((prev) => (prev === card.id ? null : prev))
                  }
                }}
                transition={{
                  ...(isPulling ? PULL_TRANSITION : PLACE_TRANSITION),
                  y: { duration: 0.22, ease: 'easeOut' },
                  scale: { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
                }}
                style={{ zIndex: targetZIndex }}
                className={cn(
                  'absolute rounded-2xl will-change-transform',
                  isFront
                    ? ''
                    : cn(
                        'overflow-hidden',
                        palette.surface,
                        isPulling ? 'shadow-[0_14px_30px_-10px_rgba(15,23,42,0.28)]' : ''
                      )
                )}
              >
                {isExpanded ? (
                  <motion.div
                    key={`expanded-${card.id}`}
                    ref={registerExpandedNode(card.id)}
                    initial={isPulling ? { opacity: 0.9, scale: 0.985 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={isPulling ? PULL_TRANSITION : PLACE_TRANSITION}
                    className="w-full rounded-2xl"
                  >
                    {card.renderFront()}
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    draggable={card.draggable && !isTouchDevice}
                    onDragStart={isTouchDevice ? undefined : card.onDragStart}
                    onDragEnd={isTouchDevice ? undefined : card.onDragEnd}
                    onClick={() => bringToFront(card.id)}
                    title={card.draggable ? '点击抽出查看详情，或直接拖入右侧时间轴排期' : '点击抽出查看详情'}
                    style={{ height: frontHeight }}
                    className={cn(
                      'group touch-manipulation flex w-full items-start justify-between rounded-2xl px-4 pt-2.5 pb-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/50 dark:focus-visible:ring-white/50',
                      card.draggable && !isTouchDevice ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-[#384252] transition-colors group-hover:text-[#14181F] dark:text-current">
                      <Ico name="store" size={12} className="shrink-0 opacity-80 dark:opacity-85" />
                      <span className="truncate text-[12px] font-medium tracking-tight dark:font-semibold">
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
                    <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#4B5565] transition-colors group-hover:text-[#14181F] dark:text-current dark:opacity-90">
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

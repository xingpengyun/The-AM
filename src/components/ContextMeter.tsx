import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'

/* ══ Context meter ════════════════════════════════════════
   MIT licensed — bencho.dev/licence
   A model's context window as a field of dots, one per thousand
   tokens. Each kind of content fills its own band, column by column,
   in its own strength of ink, and the empty room is a faint grid.
   Point at a chip, or at any dot, and that kind lights while the rest
   fall back, and the big number rolls to its share. Compact folds the
   conversation down: its dots go out in a ripple from the far end,
   the bands after it close up, and the count rolls down with them.

   ── EVERY DOT IS AN INDEX ───────────────────────────────
   Dot i belongs to whichever kind's running total it falls inside,
   so a dot never moves: compacting changes which kind each index
   belongs to, and the colour change is the animation. A delay that
   grows along the indices that changed makes it a ripple rather
   than a cut.

   ── THE FIGURE POPS IN ──────────────────────────────────
   The Price flow block's number pop-in, recycled: a digit that
   changes rises a hair out of a 2px blur and lands a touch past
   its mark, left to right 70ms apart — from below when the figure
   grows, from above when it shrinks. Every digit is keyed by its
   place and its value, so one that did not change never moves. */

type Kind = { id: string; name: string; k: number }
const KINDS: Kind[] = [
  { id: 'sys', name: 'System', k: 4.2 },
  { id: 'tools', name: 'Tools', k: 12.8 },
  { id: 'files', name: 'Files', k: 46.1 },
  { id: 'chat', name: 'Chat', k: 108.6 },
  { id: 'mem', name: 'Memory', k: 3.9 }
]
const CHAT_COMPACT = 30.4
const WINDOW = 200
/* 200 dots, one per thousand: 20 across, 10 down, each an exact
   11 by 11 on a 3px gap, so every one is the same true square */
const COLS = 20
const ROWS = 10
const DOT_W = 11
const DOT_H = 11
const GAP = 3
export type MeterStyle = 'Field' | 'Bar'

export interface ContextMeterItem {
  id: string
  name: string
  value: number
  subLabel?: string
}

/* Bencho palette in biggest-first order, extended for up to 8 categories */
const SLOT_PALETTE = [
  'var(--k-chat)',
  'var(--k-files)',
  'var(--k-tools)',
  'var(--k-sys)',
  'var(--k-mem)',
  'var(--k-extra-1)',
  'var(--k-extra-2)',
  'var(--k-extra-3)'
] as const

const fmtDefault = (k: number) => `${k.toFixed(1)}K`

function Roll({ text, up }: { text: string; up: boolean }) {
  const chars = text.split('')
  /* places counted from the right, so a new leading digit does not
     shift the keys of the ones already there */
  return (
    <span className="ctx-roll" aria-hidden="true">
      {chars.map((c, i) => {
        const place = chars.length - 1 - i
        if (!/[0-9]/.test(c)) {
          return (
            <span key={`s${place}`} className="ctx-sym">
              {c}
            </span>
          )
        }
        return (
          <span key={`p${place}`} className="ctx-wheel">
            <span className="ctx-digit-ghost" aria-hidden="true">
              {c}
            </span>
            <AnimatePresence initial={false}>
              <motion.span
                key={c}
                className="ctx-digit"
                initial={{ y: up ? '0.24em' : '-0.24em', opacity: 0, filter: 'blur(2px)' }}
                animate={{ y: '0em', opacity: 1, filter: 'blur(0px)' }}
                exit={{ y: up ? '-0.24em' : '0.24em', opacity: 0, filter: 'blur(2px)', transition: { duration: 0.16 } }}
                transition={{ duration: 0.5, ease: [0.34, 1.45, 0.64, 1], delay: i * 0.07 }}
              >
                {c}
              </motion.span>
            </AnimatePresence>
          </span>
        )
      })}
    </span>
  )
}

/* biggest first, as it stands before compacting: the order of the
   field, the bar and the chips alike. Fixed, so Compact shrinks the
   chat in place rather than reshuffling the bands */
const ORDER = KINDS.map((_, i) => i).sort((a, b) => KINDS[b].k - KINDS[a].k)

/* which kind each dot is, before and after compacting: running
   totals, a dot per thousand. Both are fixed, so the dots that
   differ between them — and so the ripple's delays — are too */
const ownersFor = (sizes: number[], order: number[], totalSlots: number) => {
  const out: (number | null)[] = []
  order.forEach((ci) => {
    for (let j = 0; j < Math.round(sizes[ci]) && out.length < totalSlots; j++) out.push(ci)
  })
  while (out.length < totalSlots) out.push(null)
  return out
}
const OWNERS = [
  ownersFor(
    KINDS.map((c) => c.k),
    ORDER,
    WINDOW
  ),
  ownersFor(
    KINDS.map((c) => (c.id === 'chat' ? CHAT_COMPACT : c.k)),
    ORDER,
    WINDOW
  )
]
const FIRST = OWNERS[0].findIndex((o, i) => o !== OWNERS[1][i])
const LAST = OWNERS[0].reduce<number>((l, o, i) => (o !== OWNERS[1][i] ? i : l), FIRST)
/* the whole ripple fits inside the compact sound's squeeze: every dot
   that changes has started by RIPPLE ms, so the swap lands with the
   knock at ~280 rather than trailing on for a second after it.
   1 rather than 0 for the first, since 0 reads as "unchanged" */
const RIPPLE = 220
const DELAY = OWNERS[0].map((o, i) =>
  o !== OWNERS[1][i] ? 1 + Math.round(((i - FIRST) / (LAST - FIRST || 1)) * RIPPLE) : 0
)

/* the bar's corners: OUTER at its two ends, INNER where pieces meet */
const OUTER = 6
const INNER = 2
const corners = (first: boolean, last: boolean) => ({
  borderTopLeftRadius: first ? OUTER : INNER,
  borderBottomLeftRadius: first ? OUTER : INNER,
  borderTopRightRadius: last ? OUTER : INNER,
  borderBottomRightRadius: last ? OUTER : INNER
})

export function ContextMeter({
  /* a field of dots, or one stacked bar */
  style = 'Bar',
  /* the five hues, or strengths of the ink */
  colour = 'Colour',
  /* optional custom dataset mode (e.g. issue frequency / province share) */
  items,
  total,
  title = 'Context',
  totalLabel,
  formatValue,
  selectedId = null,
  onSelect,
  showStyleToggle = false,
  fluid = false
}: {
  style?: MeterStyle
  colour?: 'Colour' | 'Mono'
  items?: ContextMeterItem[]
  total?: number
  title?: string
  totalLabel?: string
  formatValue?: (val: number) => string
  selectedId?: string | null
  onSelect?: (id: string) => void
  showStyleToggle?: boolean
  fluid?: boolean
} = {}) {
  const isCustom = Array.isArray(items)
  const [meterStyle, setMeterStyle] = useState<MeterStyle>(style)
  const activeStyle = showStyleToggle ? meterStyle : style
  const [compact, setCompact] = useState(false)
  const [hot, setHot] = useState<string | null>(null)
  /* the swap only plays once Compact has been pressed: on first paint
     there is nothing to swap from */
  const [moved, setMoved] = useState(false)
  /* custom-mode wave counter: flips data-wave a/b and replays the
     left-to-right 220ms dot ripple + bar squeeze on switch/filter/click */
  const [waveTick, setWaveTick] = useState(0)
  const prevCustomColorsRef = useRef<string[] | null>(null)
  const prevCustomSigRef = useRef<string>('')

  const customItems = items ?? []
  const customSum = customItems.reduce((a, b) => a + Math.max(0, b.value), 0)
  const customCapacity = Math.max(total ?? customSum, customSum, 1)
  const customRemaining = Math.max(0, customCapacity - customSum)

  const defaultSizes = KINDS.map((c) => (c.id === 'chat' && compact ? CHAT_COMPACT : c.k))
  const defaultUsed = defaultSizes.reduce((a, b) => a + b, 0)

  const activeId = hot ?? selectedId
  const customHotItem = isCustom
    ? customItems.find((it) => it.id === activeId) ?? null
    : null
  const defaultHotKind = !isCustom && hot ? KINDS.findIndex((c) => c.id === hot) : -1

  const target = isCustom
    ? (customHotItem ? customHotItem.value : customCapacity)
    : (defaultHotKind >= 0 ? defaultSizes[defaultHotKind] : defaultUsed)

  /* which way the wheels turn: up for more, down for less */
  const last = useRef(target)
  const up = useRef(true)
  if (target !== last.current) {
    up.current = target > last.current
    last.current = target
  }

  const fmt = formatValue ?? (isCustom ? (v: number) => `${Math.round(v)}` : fmtDefault)
  const formattedTarget = fmt(target)

  const customDotOwners = useMemo(() => {
    if (!isCustom) return null
    const totalSlots = COLS * ROWS
    /* leave a subtle 12% faint-grid tail like Bencho's original 175.6K/200K field
       when customCapacity equals customSum, so the empty dot grid breathes */
    const fillBudget =
      customRemaining > 0
        ? Math.round((customSum / customCapacity) * totalSlots)
        : Math.round(totalSlots * 0.88)
    const out: (number | null)[] = []
    customItems.forEach((it, idx) => {
      if (it.value <= 0) return
      const share = Math.max(1, Math.round((it.value / Math.max(customSum, 1)) * fillBudget))
      for (let j = 0; j < share && out.length < totalSlots; j += 1) out.push(idx)
    })
    while (out.length < totalSlots) out.push(null)
    return out
  }, [isCustom, customItems, customSum, customCapacity, customRemaining])

  const customDotColors = useMemo(() => {
    if (!customDotOwners) return []
    return customDotOwners.map((o) =>
      o === null ? 'var(--ctx-empty)' : SLOT_PALETTE[o % SLOT_PALETTE.length]
    )
  }, [customDotOwners])

  const customSig = isCustom
    ? `${activeStyle}|${customItems.map((it) => `${it.id}:${it.value}`).join(',')}`
    : ''

  const prevColorsSnapshot = prevCustomColorsRef.current

  useEffect(() => {
    if (!isCustom) return
    if (prevCustomSigRef.current && prevCustomSigRef.current !== customSig) {
      setWaveTick((t) => t + 1)
    }
    prevCustomSigRef.current = customSig
    prevCustomColorsRef.current = customDotColors
  }, [isCustom, customSig, customDotColors])

  const triggerCustomWave = () => {
    prevCustomColorsRef.current = customDotColors.map(() => 'var(--ctx-empty)')
    setWaveTick((t) => t + 1)
  }

  const customRippleMeta = useMemo(() => {
    if (!isCustom || !customDotOwners || waveTick === 0) {
      return { delays: [] as number[], swaps: [] as Array<'fill' | 'drain' | undefined>, wasColors: [] as string[] }
    }
    const prevColors = prevColorsSnapshot ?? customDotColors.map(() => 'var(--ctx-empty)')
    const changedIndices: number[] = []
    const swaps: Array<'fill' | 'drain' | undefined> = customDotColors.map((nowColor, i) => {
      const wasColor = prevColors[i] ?? 'var(--ctx-empty)'
      if (nowColor !== wasColor) {
        changedIndices.push(i)
        return nowColor === 'var(--ctx-empty)' ? 'drain' : 'fill'
      }
      return undefined
    })
    /* if all dots kept the same colour (e.g. clicking a chip), sweep filled dots cleanly */
    if (changedIndices.length === 0) {
      customDotOwners.forEach((o, i) => {
        if (o !== null) {
          changedIndices.push(i)
          swaps[i] = 'fill'
        }
      })
    }
    const first = changedIndices[0] ?? 0
    const lastIdx = changedIndices[changedIndices.length - 1] ?? first
    const span = Math.max(lastIdx - first, 1)
    const delays = customDotOwners.map((_, i) =>
      swaps[i] ? 1 + Math.round(((i - first) / span) * RIPPLE) : 0
    )
    const wasColors = customDotColors.map((_, i) =>
      prevColors[i] && prevColors[i] !== customDotColors[i] ? prevColors[i] : 'var(--ctx-empty)'
    )
    return { delays, swaps, wasColors }
  }, [isCustom, customDotOwners, customDotColors, prevColorsSnapshot, waveTick])

  const owner = OWNERS[compact ? 1 : 0]
  const was = OWNERS[compact ? 0 : 1]

  const subtitleText = isCustom
    ? customHotItem
      ? `${customHotItem.name} · 占比 ${customCapacity > 0 ? Math.round((customHotItem.value / customCapacity) * 100) : 0}%`
      : (totalLabel ?? `共 ${customItems.length} 项`)
    : defaultHotKind >= 0
      ? KINDS[defaultHotKind].name
      : `of ${WINDOW}K`

  return (
    <div
      className={fluid ? 'ctx ctx--fluid' : 'ctx'}
      data-hot={activeId || undefined}
      data-mono={colour === 'Mono' || undefined}
      onPointerLeave={() => setHot(null)}
    >
      {/* only what reads at a glance: the name, and the one action */}
      <div className="ctx-head">
        <span className="ctx-title">{title}</span>
        {isCustom ? (
          showStyleToggle ? (
            <button
              type="button"
              className="ctx-act"
              data-quiet={activeStyle === 'Field' || undefined}
              onClick={() => {
                prevCustomColorsRef.current = customDotColors.map(() => 'var(--ctx-empty)')
                setMeterStyle((v) => (v === 'Bar' ? 'Field' : 'Bar'))
                setWaveTick((t) => t + 1)
              }}
            >
              {activeStyle === 'Bar' ? '点阵' : '条形'}
            </button>
          ) : null
        ) : (
          <button
            type="button"
            className="ctx-act"
            data-quiet={compact || undefined}
            onClick={() => {
              setMoved(true)
              setCompact((v) => !v)
            }}
          >
            {compact ? 'Undo' : 'Compact'}
          </button>
        )}
      </div>
      <div className="ctx-figure" aria-live="polite">
        <span className="ctx-num">
          <span className="ctx-sr">{formattedTarget}</span>
          <Roll text={formattedTarget} up={up.current} />
        </span>
        <span className="ctx-of">{subtitleText}</span>
      </div>

      {isCustom ? (
        activeStyle === 'Bar' ? (
          <div
            className="ctx-bar"
            aria-hidden="true"
            data-wave={waveTick > 0 ? (waveTick % 2 === 1 ? 'a' : 'b') : undefined}
            onPointerLeave={() => setHot(null)}
          >
            {customItems.map((item, idx) => {
              const isLast = idx === customItems.length - 1 && customRemaining <= 0
              const colorVar = SLOT_PALETTE[idx % SLOT_PALETTE.length]
              return (
                <i
                  key={item.id}
                  className="ctx-seg"
                  data-dim={(activeId !== null && item.id !== activeId) || undefined}
                  style={
                    {
                      flexGrow: Math.max(item.value, 0.2),
                      background: colorVar,
                      cursor: onSelect ? 'pointer' : undefined,
                      '--ctx-wave': `${idx * 55}ms`,
                      '--ctx-give': idx === 0 ? 0.8 : 0.93,
                      ...corners(idx === 0, isLast)
                    } as CSSProperties
                  }
                  onPointerEnter={() => setHot(item.id)}
                  onClick={() => {
                    triggerCustomWave()
                    onSelect?.(item.id)
                  }}
                />
              )
            })}
            {customRemaining > 0 ? (
              <i
                className="ctx-seg ctx-seg-room"
                style={{ flexGrow: customRemaining, ...corners(customItems.length === 0, true) }}
                data-dim={activeId !== null || undefined}
                onPointerEnter={() => setHot(null)}
              />
            ) : null}
          </div>
        ) : (
          <div
            className="ctx-grid"
            data-wave={waveTick > 0 ? (waveTick % 2 === 1 ? 'a' : 'b') : undefined}
            style={{
              gridTemplateRows: `repeat(${ROWS}, ${DOT_H}px)`,
              gridTemplateColumns: `repeat(${COLS}, ${DOT_W}px)`,
              gap: GAP
            }}
            aria-hidden="true"
            onPointerLeave={() => setHot(null)}
          >
            {(customDotOwners ?? []).map((o, i) => {
              const item = o === null ? null : customItems[o]
              const nowColor = customDotColors[i] ?? 'var(--ctx-empty)'
              const delay = customRippleMeta.delays[i] ?? 0
              const swap = customRippleMeta.swaps[i]
              const wasColor = customRippleMeta.wasColors[i] ?? 'var(--ctx-empty)'
              return (
                <i
                  key={delay ? `${waveTick}-${i}` : i}
                  className="ctx-dot"
                  data-swap={swap}
                  data-dim={(activeId !== null && (!item || item.id !== activeId)) || undefined}
                  style={
                    {
                      background: swap === 'fill' ? wasColor : nowColor,
                      cursor: item && onSelect ? 'pointer' : undefined,
                      ...(delay
                        ? {
                            transitionDelay: `${delay}ms`,
                            animationDelay: `${delay}ms`,
                            '--was': wasColor,
                            '--now': nowColor
                          }
                        : {})
                    } as CSSProperties
                  }
                  onPointerEnter={() => setHot(item ? item.id : null)}
                  onClick={() => {
                    if (item) {
                      triggerCustomWave()
                      onSelect?.(item.id)
                    }
                  }}
                />
              )
            })}
          </div>
        )
      ) : activeStyle === 'Bar' ? (
        /* the bar: one segment per kind, as wide as its share, and the
           room left as a faint tail. Compact eases the chat's width */
        /* leaving the field, not the card, is what puts the total back */
        /* ── COMPACT SQUEEZES, IT DOES NOT RESHUFFLE ──────────
           The order is the uncompacted one, biggest first, and it
           never changes: re-sorting made the chat and the files
           cross each other mid-move. The widths are real flex-grow
           transitions rather than a layout scale, so the corners
           stay true every frame; the chat gives a squeeze as it
           folds, and a softer one runs down the bar after it.
           `data-wave` flips a/b on every press, which is what
           restarts the keyframes. */
        <div
          className="ctx-bar"
          aria-hidden="true"
          data-wave={moved ? (compact ? 'a' : 'b') : undefined}
          onPointerLeave={() => setHot(null)}
        >
          {ORDER.map((ci, n) => {
            const c = KINDS[ci]
            return (
              <i
                key={c.id}
                className="ctx-seg"
                data-kind={c.id}
                data-dim={(hot !== null && c.id !== hot) || undefined}
                /* the bar is one rounded shape cut into pieces: round at
                   its two ends, nearly square where two pieces meet */
                style={
                  {
                    flexGrow: defaultSizes[ci],
                    ...corners(n === 0, false),
                    '--ctx-wave': `${n * 55}ms`,
                    '--ctx-give': c.id === 'chat' ? 0.78 : 0.93
                  } as CSSProperties
                }
                onPointerEnter={() => setHot(c.id)}
              />
            )
          })}
          <i
            className="ctx-seg ctx-seg-room"
            style={{ flexGrow: WINDOW - defaultUsed, ...corners(false, true) }}
            data-dim={hot !== null || undefined}
            onPointerEnter={() => setHot(null)}
          />
        </div>
      ) : (
        <div
          className="ctx-grid"
          /* the field gives under the press as the bar does, its
             floor on the sound's knock */
          data-wave={moved ? (compact ? 'a' : 'b') : undefined}
          style={{
            /* fixed tracks, not fractions: a fraction lands each column on
               its own sub-pixel, and neighbouring squares round to
               different sizes */
            gridTemplateRows: `repeat(${ROWS}, ${DOT_H}px)`,
            gridTemplateColumns: `repeat(${COLS}, ${DOT_W}px)`,
            gap: GAP
          }}
          aria-hidden="true"
          onPointerLeave={() => setHot(null)}
        >
          {owner.map((o, i) => (
            <i
              /* a dot that changes kind is a new element, so its swap
                 animation starts again; the rest keep theirs */
              key={moved && DELAY[i] ? `${i}${compact ? '+' : '-'}` : i}
              className="ctx-dot"
              data-kind={o === null ? undefined : KINDS[o].id}
              data-swap={moved && DELAY[i] ? (o === null ? 'drain' : 'fill') : undefined}
              data-dim={(hot !== null && (o === null || KINDS[o].id !== hot)) || undefined}
              style={
                DELAY[i]
                  ? ({
                      transitionDelay: `${DELAY[i]}ms`,
                      animationDelay: `${DELAY[i]}ms`,
                      '--was':
                        was[i] === null ? 'var(--ctx-empty)' : `var(--k-${KINDS[was[i]!].id})`,
                      '--now': o === null ? 'var(--ctx-empty)' : `var(--k-${KINDS[o].id})`
                    } as CSSProperties)
                  : undefined
              }
              onPointerEnter={() => setHot(o === null ? null : KINDS[o].id)}
            />
          ))}
        </div>
      )}

      <div className="ctx-chips" onPointerLeave={() => setHot(null)}>
        {isCustom
          ? customItems.map((item, idx) => {
              const colorVar = SLOT_PALETTE[idx % SLOT_PALETTE.length]
              const isOn = activeId === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className="ctx-chip"
                  data-on={isOn || undefined}
                  style={onSelect ? { cursor: 'pointer' } : undefined}
                  onPointerEnter={() => setHot(item.id)}
                  onFocus={() => setHot(item.id)}
                  onBlur={() => setHot(null)}
                  onClick={() => {
                    triggerCustomWave()
                    onSelect?.(item.id)
                  }}
                >
                  <i className="ctx-swatch" style={{ background: colorVar }} />
                  <span className="truncate">{item.name}</span>
                  <span className="ctx-chip-val">{item.value}</span>
                </button>
              )
            })
          : ORDER.map((ci) => KINDS[ci]).map((c) => (
              <button
                key={c.id}
                type="button"
                className="ctx-chip"
                data-on={hot === c.id || undefined}
                onPointerEnter={() => setHot(c.id)}
                onFocus={() => setHot(c.id)}
                onBlur={() => setHot(null)}
              >
                <i className="ctx-swatch" data-kind={c.id} />
                {c.name}
              </button>
            ))}
      </div>
    </div>
  )
}

export default ContextMeter

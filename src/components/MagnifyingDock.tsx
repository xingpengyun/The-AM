import { useLayoutEffect, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import './MagnifyingDock.css'

export type MagnifyingDockItem = {
  key: string
  label: string
  icon: IconName
}

/* the dock's default set; callers can pass their own navigation items */
const DEFAULT_DOCK: MagnifyingDockItem[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'search', label: 'Search', icon: 'search' },
  { key: 'files', label: 'Files', icon: 'layers' },
  { key: 'saved', label: 'Saved', icon: 'compass' },
  { key: 'you', label: 'You', icon: 'user' }
]

/* ══ dock, distance based magnification ═══════════════════
   MIT licensed — bencho.dev/licence.
   Scale falls off with distance from the cursor rather than
   applying only to the hovered item, which is what stops it
   reading as a row of buttons that happen to grow. */

export function MagnifyingDock({
  items = DEFAULT_DOCK,
  activeKey,
  onSelect,
  ariaLabel = 'Dock',
  /* what the glyph under the cursor grows to */
  magnify = 1.32,
  /* how many neighbours either side feel it. This is the knob
     that decides whether the dock reads as a row of buttons
     that happen to grow or as a sheet being pushed up from
     underneath — at 0 it is the former, and no amount of
     magnification rescues it. */
  spread = 2,
  /* how far the nearest glyph rises out of the bar */
  lift = 8,
  /* the name that appears over whatever is under the cursor */
  labels = true,
  size = 'default',
  tone = 'glass'
}: {
  items?: MagnifyingDockItem[]
  activeKey?: string | null
  onSelect?: (key: string) => void
  ariaLabel?: string
  magnify?: number
  spread?: number
  lift?: number
  labels?: boolean
  size?: 'default' | 'lg'
  tone?: 'glass' | 'solid-glass'
}) {
  const [hover, setHover] = useState<number | null>(null)
  const [innerActive, setInnerActive] = useState(items[0]?.key ?? '')
  const active = activeKey !== undefined ? activeKey : innerActive

  const pick = (key: string) => {
    if (activeKey === undefined) setInnerActive(key)
    onSelect?.(key)
  }

  /* ── THE BAR READS THE POINTER, THE ITEMS DO NOT ─────────
     Each item used to carry its own onMouseEnter, which fails
     on a touch screen twice over. A mouse event is the smaller
     half of it — the real problem is that a touch is captured
     to whatever it started on, so sliding a finger along the
     dock keeps sending every event to the first icon you
     landed on and nothing else ever learns the finger arrived.

     One handler on the bar, and the index comes from where the
     pointer is: the nearest item centre to the pointer's x.
     Measured rather than derived from the index, because the
     items are not all the same width once one of them is
     magnified — the geometry moves as you sweep, which is
     exactly what makes a dock a dock, and an arithmetic guess
     would lag it. */
  const bar = useRef<HTMLElement | null>(null)
  const down = useRef(false)
  /* set when a finger has already chosen on lift, so the click
     the browser sends afterwards — aimed at whichever item the
     touch STARTED on, which is not the one it ended over — does
     not undo the choice. A mouse never sets it. */
  const chose = useRef(false)

  const at = (clientX: number) => {
    const nodes = bar.current?.querySelectorAll('.gdock-item')
    if (!nodes?.length) return null
    let best = 0
    let gap = Infinity
    nodes.forEach((el, i) => {
      const b = el.getBoundingClientRect()
      const d = Math.abs(clientX - (b.left + b.width / 2))
      if (d < gap) {
        gap = d
        best = i
      }
    })
    return best
  }

  const to = (i: number | null) => {
    setHover(() => i)
  }

  const track = (e: React.PointerEvent) => {
    /* a mouse magnifies on hover, the way it always did; a
       finger has to be down, or the bar would answer a scroll
       passing over it */
    if (e.pointerType !== 'mouse' && !down.current) return
    to(at(e.clientX))
  }

  return (
    <div
      className="gdock-host pointer-events-auto"
      data-surface="glass"
      data-size={size}
      data-tone={tone}
    >
      <nav
        className="gdock"
        aria-label={ariaLabel}
        ref={bar}
        /* ── CAPTURE PHASE, and no pointer capture ───────────
           Capture runs top-down, before the child can stop it.
           We do NOT call setPointerCapture so clicks on desktop
           still reach the button underneath. */
        onPointerDownCapture={(e) => {
          down.current = true
          /* disarmed HERE, not by the click: a drag may send no
             click at all, so clearing at the next gesture keeps
             a subsequent mouse click from being swallowed. */
          chose.current = false
          to(at(e.clientX))
        }}
        onPointerMoveCapture={track}
        /* With the bar holding the capture the button underneath
           never gets its click on touch, so lift is where a finger
           picks: whichever item it came to rest over. */
        onPointerUpCapture={(e) => {
          if (down.current && e.pointerType !== 'mouse') {
            const i = at(e.clientX)
            if (i !== null && items[i]) {
              chose.current = true
              if (items[i].key !== active) {
                pick(items[i].key)
              }
            }
          }
          down.current = false
          if (e.pointerType !== 'mouse') to(null)
        }}
        onPointerCancelCapture={() => {
          down.current = false
          to(null)
        }}
        onPointerLeave={() => {
          if (!down.current) to(null)
        }}
      >
        {items.map(({ key, label, icon }, i) => {
          const activeIdx = items.findIndex((item) => item.key === active)
          const focal = hover !== null ? hover : activeIdx >= 0 ? activeIdx : null
          const d = focal === null ? 99 : Math.abs(i - focal)
          /* A raised cosine over the reach: 1 under the cursor/active item,
             easing to 0 at the edge of the reach, and flat zero
             past it. */
          const f =
            d > spread ? 0 : (1 + Math.cos((Math.PI * d) / (spread + 1))) / 2
          const scale = 1 + (magnify - 1) * f
          const isActive = active === key
          return (
            <button
              key={key}
              type="button"
              className="gdock-item"
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              data-near={d <= 1 ? d : undefined}
              data-active={isActive}
              onClick={() => {
                /* the lift already chose — see `chose` */
                if (chose.current) return
                pick(key)
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* the glyph magnifies, not the button. Scaling the
                  whole item dragged the dot and the label along
                  with it. */}
              <span
                className="gdock-glyph"
                style={{ transform: `translateY(${-lift * f}px) scale(${scale})` }}
              >
                <Ico name={icon} size={size === 'lg' ? 24 : 20} strokeWidth={2} />
              </span>
            </button>
          )
        })}
        {labels && <DockTip items={items} bar={bar} at={hover} />}
      </nav>
    </div>
  )
}

/* ── ONE TIP THAT TRAVELS ─────────────────────────────────
   One pill that slides along to whichever icon is under the
   pointer and changes width to fit the new word as it goes,
   both on one short curve. It keeps the last word while it
   fades, so leaving the dock does not empty it mid-fade. */
function DockTip({
  items,
  bar,
  at
}: {
  items: MagnifyingDockItem[]
  bar: React.RefObject<HTMLElement | null>
  at: number | null
}) {
  const [last, setLast] = useState(0)
  const [place, setPlace] = useState<{ x: number; w: number } | null>(null)
  const word = useRef<HTMLSpanElement>(null)
  /* the first placing must not slide in from the bar's left edge:
     until it has been placed once it moves without a transition */
  const [ready, setReady] = useState(false)
  if (at !== null && at !== last && items[at]) setLast(at)
  const safeLast = items[last] ? last : 0

  useLayoutEffect(() => {
    const nav = bar.current
    const item = nav?.querySelectorAll<HTMLElement>('.gdock-item')[safeLast]
    const text = word.current
    if (!nav || !item || !text) return
    /* offsetLeft is layout, so the glyph's own scale does not skew it */
    const w = Math.ceil(text.scrollWidth) + 24
    setPlace({ x: item.offsetLeft + item.offsetWidth / 2 - w / 2, w })
  }, [safeLast, bar, items.length])

  useLayoutEffect(() => {
    if (!place || ready) return
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [place, ready])

  return (
    <span
      className="gdock-tip"
      aria-hidden="true"
      data-on={at !== null && !!place}
      data-ready={ready || undefined}
      style={place ? { width: place.w, transform: `translateX(${place.x}px)` } : undefined}
    >
      <span ref={word}>{items[safeLast]?.label ?? ''}</span>
    </span>
  )
}

export { MagnifyingDock as GlassDock }
export default MagnifyingDock

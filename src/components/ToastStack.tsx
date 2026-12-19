import { type ComponentType, type CSSProperties, useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  CheckCircle,
  Info,
  Warning,
  X,
  XCircle,
  type IconProps as PhosphorIconProps
} from '@phosphor-icons/react'
import './ToastStack.css'

/* ══ Toast stack (MIT licensed — bencho.dev/licence) ═══════
   Three toasts, always: the newest in front, the two before it
   tucked behind with a sliver of each showing beside (or above) it,
   a step smaller each and a barely-there grey. Point at the stack
   and it fans out into a horizontal row (or vertical list); move
   away and it gathers back up.

   ── ONE SPRING, THREE PLACES ────────────────────────────
   A toast's place is worked out from how far back it is and
   whether the stack is open, and Motion springs it there. Opening,
   closing, a toast leaving and the next arriving are all the same
   move — every toast heading for its new place on the same spring,
   a touch under critical so it settles with a hint of give.

   ── HOVER IS THE WHOLE FRAME ────────────────────────────
   The stack opens about its track, so the frame is the open row's
   (or list's) own size: hovering it is hovering the fanned items.
   Pointer over/out with a containment test rather than enter/leave.

   ── IT NEVER RUNS OUT ───────────────────────────────────
   Dismiss one and it slides away; a new one rises in at the front
   from the pool, so there are always three. */

export type ToastStackKind = 'success' | 'info' | 'error' | 'warning'

export interface ToastStackItem {
  id: number
  kind: ToastStackKind
  title: string
  body: string
  action?: string
}

const ICON: Record<ToastStackKind, ComponentType<PhosphorIconProps>> = {
  success: CheckCircle,
  info: Info,
  error: XCircle,
  warning: Warning
}

const DEFAULT_POOL: Omit<ToastStackItem, 'id'>[] = [
  { kind: 'error', title: 'Payment declined', body: 'Try another card.', action: 'Retry' },
  { kind: 'info', title: 'Kai joined your bench', body: 'They can comment and copy.' },
  { kind: 'success', title: 'brand-kit.zip uploaded', body: 'Saved to Launch week.' },
  { kind: 'warning', title: 'Storage is 92% full', body: 'Exports pause at the limit.' },
  { kind: 'success', title: 'Block saved', body: 'Swipe deck is in Favourites.' }
]

const W = 240
const H = 64
const SHOWN = 3
/* a touch under critical: it settles with a hint of give, no wobble */
const SPRING = { type: 'spring' as const, stiffness: 380, damping: 34, mass: 1 }

export function ToastStack({
  orientation = 'horizontal',
  pool = DEFAULT_POOL,
  itemWidth = W,
  itemHeight = H,
  peek = 14,
  gap = 10,
  corner = 16
}: {
  orientation?: 'horizontal' | 'vertical'
  pool?: Omit<ToastStackItem, 'id'>[]
  itemWidth?: number
  itemHeight?: number
  peek?: number
  gap?: number
  corner?: number
}) {
  /* front first; ids count up so a returning toast is a new element */
  const next = useRef(SHOWN)
  const [stack, setStack] = useState<ToastStackItem[]>(() =>
    pool.slice(0, SHOWN).map((t, i) => ({ ...t, id: i }))
  )
  const [leaving, setLeaving] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)

  const isHorizontal = orientation === 'horizontal'
  const listSpan = isHorizontal
    ? SHOWN * itemWidth + (SHOWN - 1) * gap
    : SHOWN * itemHeight + (SHOWN - 1) * gap
  const stackSpan = isHorizontal
    ? itemWidth + (SHOWN - 1) * peek
    : itemHeight + (SHOWN - 1) * peek

  const frameW = isHorizontal ? listSpan : itemWidth
  const frameH = isHorizontal ? itemHeight : listSpan

  const place = (k: number) => {
    if (isHorizontal) {
      if (open) {
        /* horizontal row: front on the left, the rest fanning right */
        return { x: k * (itemWidth + gap), y: 0, scale: 1 }
      }
      /* horizontal stack: front on the left, each tucked sliver peeking right */
      const d = Math.min(k, SHOWN - 1)
      return { x: d * peek, y: 0, scale: 1 - d * 0.05 }
    }

    if (open) {
      /* the list: front at the bottom, the rest above it */
      const top = (frameH - listSpan) / 2
      return { x: 0, y: top + (SHOWN - 1 - k) * (itemHeight + gap), scale: 1 }
    }
    /* the stack: front at the bottom, each one behind a peek higher
       and a step smaller, hanging from its top edge */
    const top = (frameH - stackSpan) / 2
    const d = Math.min(k, SHOWN - 1)
    return { x: 0, y: top + (SHOWN - 1 - d) * peek, scale: 1 - d * 0.05 }
  }

  const dismiss = (id: number) => {
    if (leaving !== null) return
    setLeaving(id)
    window.setTimeout(() => {
      setStack((s) => {
        const rest = s.filter((t) => t.id !== id)
        const n = next.current++
        const fresh = { ...pool[n % pool.length], id: n }
        return [fresh, ...rest]
      })
      setLeaving(null)
    }, 220)
  }

  const retry = (id: number) => {
    setStack((s) =>
      s.map((t) =>
        t.id === id
          ? {
              ...t,
              kind: 'success',
              title: 'Payment complete',
              body: 'Your card was charged.',
              action: undefined
            }
          : t
      )
    )
  }

  return (
    <div
      ref={root}
      className="tst"
      role="region"
      aria-label="Notifications"
      data-orientation={orientation}
      data-open={open || undefined}
      style={
        {
          width: frameW,
          height: frameH,
          maxWidth: '100%',
          ['--tst-r' as string]: `${corner}px`
        } as CSSProperties
      }
      onPointerOver={() => setOpen(true)}
      onPointerOut={(e) => {
        const to = e.relatedTarget as Node | null
        if (!to || !root.current?.contains(to)) setOpen(false)
      }}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      {stack.map((t, k) => {
        const Icon = ICON[t.kind]
        const out = leaving === t.id
        const p = place(k)
        const front = k === 0
        return (
          <motion.div
            key={t.id}
            className="tst-toast"
            data-kind={t.kind}
            data-front={front || undefined}
            style={{ width: itemWidth, height: itemHeight, zIndex: SHOWN - k }}
            initial={
              isHorizontal
                ? { x: -24, y: 0, scale: 1, opacity: 0 }
                : { x: 0, y: place(0).y + 24, scale: 1, opacity: 0 }
            }
            animate={
              out
                ? isHorizontal
                  ? { x: p.x, y: -28, scale: p.scale, opacity: 0 }
                  : { x: 60, y: p.y, scale: p.scale, opacity: 0 }
                : { x: p.x, y: p.y, scale: p.scale, opacity: 1 }
            }
            transition={out ? { duration: 0.22, ease: [0.4, 0, 1, 1] } : SPRING}
            aria-hidden={!open && !front ? true : undefined}
          >
            <span className="tst-icon">
              <Icon size={18} weight="fill" aria-hidden="true" />
            </span>
            <span className="tst-text">
              <b>{t.title}</b>
              <span>{t.body}</span>
            </span>
            {t.action ? (
              <button
                type="button"
                className="tst-act"
                tabIndex={open || front ? 0 : -1}
                onClick={() => retry(t.id)}
              >
                {t.action}
              </button>
            ) : null}
            <button
              type="button"
              className="tst-x"
              aria-label={`Dismiss ${t.title}`}
              tabIndex={open || front ? 0 : -1}
              onClick={() => dismiss(t.id)}
            >
              <X size={15} weight="bold" aria-hidden="true" />
            </button>
          </motion.div>
        )
      })}
    </div>
  )
}

export default ToastStack

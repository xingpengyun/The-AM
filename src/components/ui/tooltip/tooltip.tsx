import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { springBouncy } from '@/lib/motion'

export interface TooltipProps {
  content: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  delay?: number
  children: ReactNode
}

interface TipPos {
  top: number
  left: number
  transform: string
}

function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(hover: none), (pointer: coarse)').matches
}

/* 轻量 tooltip：桌面悬停、触屏点击触发 + 视口边界防裁切 */
export function Tooltip({ content, side = 'top', delay = 200, children }: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [pos, setPos] = useState<TipPos | null>(null)
  const id = useId()

  useEffect(() => {
    return () => window.clearTimeout(timer.current)
  }, [])

  useEffect(() => {
    if (!pos) return
    function dismiss(): void {
      window.clearTimeout(timer.current)
      setPos(null)
    }
    function onPointerDown(e: PointerEvent): void {
      if (triggerRef.current?.contains(e.target as Node)) return
      dismiss()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [pos])

  function computeAndShow(): void {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const vw = window.innerWidth
    const pad = 12
    const clampX = (x: number) => Math.max(pad + 60, Math.min(vw - pad - 60, x))
    if (side === 'right') {
      setPos({ top: r.top + r.height / 2, left: Math.min(vw - pad, r.right + 8), transform: 'translateY(-50%)' })
    } else if (side === 'left') {
      setPos({ top: r.top + r.height / 2, left: Math.max(pad, r.left - 8), transform: 'translate(-100%,-50%)' })
    } else if (side === 'bottom') {
      setPos({ top: r.bottom + 8, left: clampX(r.left + r.width / 2), transform: 'translateX(-50%)' })
    } else {
      setPos({ top: Math.max(pad + 28, r.top - 8), left: clampX(r.left + r.width / 2), transform: 'translate(-50%,-100%)' })
    }
  }

  function show(): void {
    if (isTouchDevice()) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(computeAndShow, delay)
  }

  function hide(): void {
    window.clearTimeout(timer.current)
    setPos(null)
  }

  function handleTouchClick(): void {
    if (!isTouchDevice()) return
    window.clearTimeout(timer.current)
    if (pos) {
      setPos(null)
    } else {
      computeAndShow()
      timer.current = window.setTimeout(() => setPos(null), 2200)
    }
  }

  return (
    <span
      ref={triggerRef}
      className="min-tip-trigger"
      aria-describedby={pos ? id : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={handleTouchClick}
    >
      {children}
      {createPortal(
        <AnimatePresence>
          {pos ? (
            <motion.span
              key={id}
              id={id}
              role="tooltip"
              className="min-tip"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={springBouncy}
              style={{ top: pos.top, left: pos.left, transform: pos.transform }}
            >
              {content}
            </motion.span>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </span>
  )
}

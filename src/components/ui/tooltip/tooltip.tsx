import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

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

/* 轻量 tooltip：Portal + fixed 定位，避免侧栏滚动容器裁剪，不依赖组件库 */
export function Tooltip({ content, side = 'top', delay = 200, children }: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [pos, setPos] = useState<TipPos | null>(null)
  const id = useId()

  useEffect(() => {
    return () => window.clearTimeout(timer.current)
  }, [])

  function show(): void {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const el = triggerRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      if (side === 'right') {
        setPos({ top: r.top + r.height / 2, left: r.right + 8, transform: 'translateY(-50%)' })
      } else if (side === 'left') {
        setPos({ top: r.top + r.height / 2, left: r.left - 8, transform: 'translate(-100%,-50%)' })
      } else if (side === 'bottom') {
        setPos({ top: r.bottom + 8, left: r.left + r.width / 2, transform: 'translateX(-50%)' })
      } else {
        setPos({ top: r.top - 8, left: r.left + r.width / 2, transform: 'translate(-50%,-100%)' })
      }
    }, delay)
  }

  function hide(): void {
    window.clearTimeout(timer.current)
    setPos(null)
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
    >
      {children}
      {pos
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              className="min-tip"
              style={{ top: pos.top, left: pos.left, transform: pos.transform }}
            >
              {content}
            </span>,
            document.body
          )
        : null}
    </span>
  )
}

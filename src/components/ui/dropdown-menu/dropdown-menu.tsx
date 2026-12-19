import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { springSmooth, springSnappy } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { MenuItem } from './types'

export interface DropdownMenuProps {
  items: MenuItem[]
  align?: 'start' | 'center' | 'end'
  className?: string
  onSelect?: (key: string) => void
  children: ReactNode
}

interface MenuPos {
  top: number
  left?: number
  right?: number
  transform?: string
}

/* 轻量下拉菜单：Portal + fixed 定位，支持点击外部/Esc 关闭，不依赖组件库 */
export function DropdownMenu({ items, align = 'end', className, onSelect, children }: DropdownMenuProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<MenuPos | null>(null)

  useEffect(() => {
    if (!pos) return
    function onPointerDown(e: PointerEvent): void {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setPos(null)
    }
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') setPos(null)
    }
    function onReflow(e: Event): void {
      if (e.type === 'scroll' && menuRef.current?.contains(e.target as Node)) return
      setPos(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [pos])

  function toggle(): void {
    if (pos) {
      setPos(null)
      return
    }
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const vw = window.innerWidth
    if (align === 'start') {
      setPos({ top: r.bottom + 8, left: Math.max(8, Math.min(vw - 208, r.left)) })
    } else if (align === 'center') {
      setPos({ top: r.bottom + 8, left: Math.max(106, Math.min(vw - 106, r.left + r.width / 2)), transform: 'translateX(-50%)' })
    } else {
      setPos({ top: r.bottom + 8, right: Math.max(8, vw - r.right) })
    }
  }

  return (
    <span ref={triggerRef} className="inline-flex" onClick={toggle}>
      {children}
      {createPortal(
        <AnimatePresence>
          {pos ? (
            <motion.div
              ref={menuRef}
              role="menu"
              initial={{ opacity: 0, scale: 0.95, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={springSmooth}
              className={cn(
                'fixed z-[120] min-w-[196px] rounded-[10px] border border-[var(--border)] bg-[var(--popover)] p-1.5 text-[var(--popover-foreground)] shadow-[var(--elevation-pop)]',
                className
              )}
              style={{ top: pos.top, left: pos.left, right: pos.right, transform: pos.transform }}
              onClick={(e) => e.stopPropagation()}
            >
              {items.map((item) =>
                item.separator ? (
                  <div key={item.key} className="-mx-1 my-1 h-px bg-[var(--border)]" />
                ) : (
                  <motion.button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    whileTap={{ scale: 0.97 }}
                    transition={springSnappy}
                    className="flex min-h-[44px] w-full cursor-pointer select-none items-center gap-2 rounded-[7px] px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--foreground)] outline-none transition-colors hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] md:min-h-0"
                    onClick={() => {
                      onSelect?.(item.key)
                      setPos(null)
                    }}
                  >
                    {item.icon ? (
                      <Ico name={item.icon} size={16} className="text-[var(--muted-foreground)]" />
                    ) : null}
                    <span>{item.label}</span>
                  </motion.button>
                )
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </span>
  )
}

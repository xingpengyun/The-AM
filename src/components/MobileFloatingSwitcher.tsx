import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { useWorkspaceTheme } from '@/lib/theme'

const PILL_W = 74
const PILL_H = 36
const EDGE_MARGIN = 10
const TOP_SAFE = 68
const BOTTOM_SAFE = 96
const STORAGE_KEY = 'bonbon:mobile-switcher-pos'

type DockSide = 'left' | 'right'

interface SwitcherPref {
  side: DockSide
  yRatio: number
}

function clampY(y: number, viewportH: number): number {
  const maxY = Math.max(TOP_SAFE, viewportH - PILL_H - BOTTOM_SAFE)
  return Math.min(maxY, Math.max(TOP_SAFE, y))
}

function dockX(side: DockSide, viewportW: number): number {
  return side === 'left'
    ? EDGE_MARGIN
    : Math.max(EDGE_MARGIN, viewportW - PILL_W - EDGE_MARGIN)
}

function loadPref(): SwitcherPref {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SwitcherPref>
      if (
        (parsed.side === 'left' || parsed.side === 'right') &&
        typeof parsed.yRatio === 'number' &&
        Number.isFinite(parsed.yRatio)
      ) {
        return {
          side: parsed.side,
          yRatio: Math.min(1, Math.max(0, parsed.yRatio))
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { side: 'right', yRatio: 0.78 }
}

function savePref(pref: SwitcherPref): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
  } catch {
    /* ignore */
  }
}

/**
 * 移动端可拖拽吸附悬浮切换球（管理后台 ↔ 阿蛮学院）：
 * 复用网页版 FloatingBotWidget 的自由拖动与松手贴边吸附手感，
 * 仅对已开通阿蛮学院权限的公司内部员工展示。
 */
export default function MobileFloatingSwitcher() {
  const location = useLocation()
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const inAcademy = location.pathname.startsWith('/course-manage')

  const initialPrefRef = useRef<SwitcherPref>(loadPref())
  const [side, setSide] = useState<DockSide>(initialPrefRef.current.side)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844
    const range = Math.max(1, vh - PILL_H - TOP_SAFE - BOTTOM_SAFE)
    return {
      x: dockX(initialPrefRef.current.side, vw),
      y: clampY(TOP_SAFE + initialPrefRef.current.yRatio * range, vh)
    }
  })
  const [dragging, setDragging] = useState(false)

  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  useEffect(() => {
    const onResize = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      setPos((prev) => ({
        x: dockX(side, vw),
        y: clampY(prev.y, vh)
      }))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [side])

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false
    }
    setDragging(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true
    }
    if (!d.moved) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const nextX = Math.min(vw - PILL_W - 4, Math.max(4, d.originX + dx))
    const nextY = clampY(d.originY + dy, vh)
    setPos({ x: nextX, y: nextY })
  }

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    setDragging(false)

    if (!d.moved) {
      navigate(inAcademy ? '/workbench' : '/course-manage')
      return
    }

    const vw = window.innerWidth
    const vh = window.innerHeight
    const centerX = pos.x + PILL_W / 2
    const nextSide: DockSide = centerX < vw / 2 ? 'left' : 'right'
    const snappedX = dockX(nextSide, vw)
    const snappedY = clampY(pos.y, vh)
    const range = Math.max(1, vh - PILL_H - TOP_SAFE - BOTTOM_SAFE)
    setSide(nextSide)
    setPos({ x: snappedX, y: snappedY })
    savePref({ side: nextSide, yRatio: (snappedY - TOP_SAFE) / range })
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      style={{
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${PILL_W}px`,
        height: `${PILL_H}px`,
        zIndex: 60,
        transition: dragging
          ? 'none'
          : 'left 0.34s cubic-bezier(0.22, 1, 0.36, 1), top 0.34s cubic-bezier(0.22, 1, 0.36, 1)'
      }}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        aria-label={inAcademy ? '切换到管理后台' : '切换到阿蛮学院'}
        title={inAcademy ? '点击切回管理后台，长按可拖动' : '点击进入阿蛮学院，长按可拖动'}
        style={{
          width: `${PILL_W}px`,
          height: `${PILL_H}px`,
          touchAction: 'none',
          background: isDark ? 'rgba(18, 18, 22, 0.56)' : 'rgba(255, 255, 255, 0.72)',
          backdropFilter: 'blur(22px) saturate(180%)',
          WebkitBackdropFilter: 'blur(22px) saturate(180%)',
          border: isDark
            ? '1px solid rgba(255, 255, 255, 0.14)'
            : '1px solid rgba(24, 24, 27, 0.08)',
          boxShadow: dragging
            ? isDark
              ? '0 16px 34px -8px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.24)'
              : '0 14px 30px -8px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.95)'
            : isDark
              ? '0 10px 26px -8px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.18)'
              : '0 10px 24px -8px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
          transform: dragging ? 'scale(1.06)' : 'scale(1)',
          transition: 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease'
        }}
        className={`flex cursor-grab items-center justify-center gap-1.5 rounded-full px-3 select-none active:cursor-grabbing ${
          isDark ? 'text-[#637bff]' : 'text-[#4f46e5]'
        }`}
      >
        <Ico name={inAcademy ? 'grid' : 'graduation'} size={14} className="shrink-0" />
        <span
          className={`text-[11px] leading-none font-medium tracking-[0.04em] ${
            isDark ? 'text-white/92' : 'text-[#18181b]'
          }`}
        >
          {inAcademy ? '后台' : '学院'}
        </span>
      </button>
    </div>,
    document.body
  )
}

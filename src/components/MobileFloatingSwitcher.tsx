import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'

const ORB_SIZE = 50
const EDGE_MARGIN = 12
const TOP_SAFE = 68
const BOTTOM_SAFE = 96
const STORAGE_KEY = 'bonbon:mobile-switcher-pos'

type DockSide = 'left' | 'right'

interface SwitcherPref {
  side: DockSide
  yRatio: number
}

function clampY(y: number, viewportH: number): number {
  const maxY = Math.max(TOP_SAFE, viewportH - ORB_SIZE - BOTTOM_SAFE)
  return Math.min(maxY, Math.max(TOP_SAFE, y))
}

function dockX(side: DockSide, viewportW: number): number {
  return side === 'left'
    ? EDGE_MARGIN
    : Math.max(EDGE_MARGIN, viewportW - ORB_SIZE - EDGE_MARGIN)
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
  const inAcademy = location.pathname.startsWith('/course-manage')

  const initialPrefRef = useRef<SwitcherPref>(loadPref())
  const [side, setSide] = useState<DockSide>(initialPrefRef.current.side)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390
    const vh = typeof window !== 'undefined' ? window.innerHeight : 844
    const range = Math.max(1, vh - ORB_SIZE - TOP_SAFE - BOTTOM_SAFE)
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
    const nextX = Math.min(vw - ORB_SIZE - 4, Math.max(4, d.originX + dx))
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
    const centerX = pos.x + ORB_SIZE / 2
    const nextSide: DockSide = centerX < vw / 2 ? 'left' : 'right'
    const snappedX = dockX(nextSide, vw)
    const snappedY = clampY(pos.y, vh)
    const range = Math.max(1, vh - ORB_SIZE - TOP_SAFE - BOTTOM_SAFE)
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
        width: `${ORB_SIZE}px`,
        height: `${ORB_SIZE}px`,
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
          width: `${ORB_SIZE}px`,
          height: `${ORB_SIZE}px`,
          touchAction: 'none',
          background:
            'linear-gradient(145deg, rgba(18, 62, 46, 0.90) 0%, rgba(10, 34, 25, 0.95) 100%)',
          border: '1px solid rgba(244, 225, 191, 0.38)',
          boxShadow: dragging
            ? '0 16px 34px -6px rgba(8, 28, 20, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.3)'
            : '0 10px 26px -6px rgba(8, 28, 20, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.24)',
          transform: dragging ? 'scale(1.08)' : 'scale(1)',
          transition: 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease'
        }}
        className="flex cursor-grab flex-col items-center justify-center gap-0.5 rounded-full text-[#F6E7CB] backdrop-blur-xl select-none active:cursor-grabbing"
      >
        <Ico name={inAcademy ? 'grid' : 'graduation'} size={17} />
        <span className="text-[9.5px] leading-none font-semibold tracking-tight">
          {inAcademy ? '后台' : '学院'}
        </span>
      </button>
    </div>,
    document.body
  )
}

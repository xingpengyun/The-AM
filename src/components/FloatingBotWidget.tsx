import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import EyeRobot from '@/components/EyeRobot'

const BOT_SIZE = 52
const EDGE_MARGIN = 14
const TOP_SAFE = 12
const BOTTOM_SAFE = 18
const STORAGE_KEY = 'bonbon:floating-bot-pos'

type DockSide = 'left' | 'right'

interface BotPref {
  side: DockSide
  yRatio: number
}

function clampY(y: number, viewportH: number): number {
  const maxY = Math.max(TOP_SAFE, viewportH - BOT_SIZE - BOTTOM_SAFE)
  return Math.min(maxY, Math.max(TOP_SAFE, y))
}

function dockX(side: DockSide, viewportW: number): number {
  return side === 'left'
    ? EDGE_MARGIN
    : Math.max(EDGE_MARGIN, viewportW - BOT_SIZE - EDGE_MARGIN)
}

function loadBotPref(): BotPref {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BotPref>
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
    /* ignore storage read errors */
  }
  return { side: 'right', yRatio: 0.72 }
}

function saveBotPref(pref: BotPref): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
  } catch {
    /* ignore storage write errors */
  }
}

/**
 * 全局可拖拽悬浮 Bot 挂件：
 * 复用登录页 EyeRobot 跟随目光；支持全屏自由拖动，松手自动吸附靠边停靠。
 */
export default function FloatingBotWidget() {
  const initialPrefRef = useRef<BotPref>(loadBotPref())
  const [side, setSide] = useState<DockSide>(initialPrefRef.current.side)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800
    const range = Math.max(1, vh - BOT_SIZE - TOP_SAFE - BOTTOM_SAFE)
    return {
      x: dockX(initialPrefRef.current.side, vw),
      y: clampY(TOP_SAFE + initialPrefRef.current.yRatio * range, vh)
    }
  })
  const [dragging, setDragging] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  const wrapRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  // 视口尺寸变化时保持贴边位置不越界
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

  // 点击外部或按 Esc 关闭占位气泡
  useEffect(() => {
    if (!panelOpen) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPanelOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanelOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [panelOpen])

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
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
    if (!d.moved && Math.hypot(dx, dy) > 5) {
      d.moved = true
      setPanelOpen(false)
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    const nextX = Math.min(Math.max(EDGE_MARGIN, d.originX + dx), vw - BOT_SIZE - EDGE_MARGIN)
    const nextY = clampY(d.originY + dy, vh)
    setPos({ x: nextX, y: nextY })
  }

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    setDragging(false)

    if (!d.moved) {
      setPanelOpen((v) => !v)
      return
    }

    const vw = window.innerWidth
    const vh = window.innerHeight
    const centerX = pos.x + BOT_SIZE / 2
    const nextSide: DockSide = centerX < vw / 2 ? 'left' : 'right'
    const snappedX = dockX(nextSide, vw)
    const snappedY = clampY(pos.y, vh)

    setSide(nextSide)
    setPos({ x: snappedX, y: snappedY })

    const range = Math.max(1, vh - BOT_SIZE - TOP_SAFE - BOTTOM_SAFE)
    saveBotPref({
      side: nextSide,
      yRatio: Math.min(1, Math.max(0, (snappedY - TOP_SAFE) / range))
    })
  }

  return createPortal(
    <div
      ref={wrapRef}
      style={{
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        zIndex: 60,
        transition: dragging
          ? 'none'
          : 'left 0.38s cubic-bezier(0.34, 1.56, 0.64, 1), top 0.38s cubic-bezier(0.34, 1.56, 0.64, 1)'
      }}
    >
      <button
        type="button"
        aria-label="云阿蛮智能助手（可拖动）"
        title="可拖动到任意位置，松手自动靠边"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className={`relative grid h-[52px] w-[52px] place-items-center rounded-[15px] border border-white/25 bg-transparent p-0 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.42)] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--min-blue)] ${
          dragging ? 'scale-105 cursor-grabbing' : 'cursor-grab hover:scale-105'
        }`}
        style={{ touchAction: 'none' }}
      >
        <EyeRobot />
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--min-flow-surface,#fff)] bg-emerald-500 shadow-sm"
        />
      </button>

      {panelOpen ? (
        <div
          role="dialog"
          aria-label="Bot 助手预览"
          className={`min-pop-in absolute top-1/2 w-[236px] -translate-y-1/2 rounded-2xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-3.5 shadow-[var(--elevation-pop)] ${
            side === 'right' ? 'right-[calc(100%+12px)]' : 'left-[calc(100%+12px)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-[var(--min-ink)]">云阿蛮 Bot</span>
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
              待配置
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--min-ink-2)]">
            智能助手入口已就位，功能待后续接入。可按住拖动至屏幕任意位置，松手自动靠边停靠。
          </p>
        </div>
      ) : null}
    </div>,
    document.body
  )
}

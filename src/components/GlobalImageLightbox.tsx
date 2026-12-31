import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { BACKDROP_TRANSITION, BACKDROP_VARIANTS } from '@/lib/motion'

export interface LightboxImageItem {
  src: string
  alt?: string
}

interface LightboxState {
  items: LightboxImageItem[]
  index: number
}

type Listener = (state: LightboxState) => void
const listeners = new Set<Listener>()

export function openGlobalImageLightbox(items: LightboxImageItem[], initialIndex = 0): void {
  if (items.length === 0) return
  const safeIdx = Math.max(0, Math.min(items.length - 1, initialIndex))
  listeners.forEach((fn) => fn({ items, index: safeIdx }))
}

function isEligibleImg(el: HTMLImageElement): boolean {
  const src = el.currentSrc || el.src
  if (!src || src === window.location.href) return false
  if (el.getAttribute('aria-hidden') === 'true') return false
  if (el.closest('[data-global-lightbox], [data-no-lightbox], button, a, label, .leaflet-container')) {
    return false
  }
  const rect = el.getBoundingClientRect()
  if (rect.width < 28 && rect.height < 28) return false
  return true
}

function collectGalleryForImage(clicked: HTMLImageElement): {
  items: LightboxImageItem[]
  index: number
} {
  const toItem = (img: HTMLImageElement): LightboxImageItem => ({
    src: img.currentSrc || img.src,
    alt: img.alt || ''
  })

  // 1. 直接同级多个 <img>（例如详情页图片网格）
  const parent = clicked.parentElement
  if (parent) {
    const siblingImgs = Array.from(parent.children).filter(
      (child): child is HTMLImageElement =>
        child instanceof HTMLImageElement && isEligibleImg(child)
    )
    if (siblingImgs.length > 1) {
      const idx = Math.max(0, siblingImgs.indexOf(clicked))
      return { items: siblingImgs.map(toItem), index: idx }
    }
  }

  // 2. 同级包装容器各包含一张 <img>（例如带删除按钮的缩略图网格）
  const grandParent = parent?.parentElement
  if (grandParent) {
    const wrappedImgs: HTMLImageElement[] = []
    for (const child of Array.from(grandParent.children)) {
      const imgs = child.querySelectorAll('img')
      if (imgs.length === 1 && isEligibleImg(imgs[0]!)) {
        wrappedImgs.push(imgs[0]!)
      }
    }
    if (wrappedImgs.length > 1) {
      const idx = Math.max(0, wrappedImgs.indexOf(clicked))
      return { items: wrappedImgs.map(toItem), index: idx }
    }
  }

  return { items: [toItem(clicked)], index: 0 }
}

const MIN_SCALE = 1
const MAX_SCALE = 4

export function GlobalImageLightbox() {
  const [state, setState] = useState<LightboxState | null>(null)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{
    active: boolean
    moved: boolean
    startX: number
    startY: number
    origX: number
    origY: number
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 })

  const close = useCallback(() => {
    setState(null)
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }, [])

  const resetZoom = useCallback(() => {
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }, [])

  const clampScale = (next: number) =>
    Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number(next.toFixed(2))))

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) => {
      const next = clampScale(prev + delta)
      if (next === 1) setOffset({ x: 0, y: 0 })
      return next
    })
  }, [])

  const stepImage = useCallback((delta: number) => {
    setState((prev) => {
      if (!prev || prev.items.length <= 1) return prev
      const nextIdx = (prev.index + delta + prev.items.length) % prev.items.length
      return { ...prev, index: nextIdx }
    })
    setScale(1)
    setOffset({ x: 0, y: 0 })
  }, [])

  useEffect(() => {
    const onOpen: Listener = (next) => {
      setScale(1)
      setOffset({ x: 0, y: 0 })
      setState(next)
    }
    listeners.add(onOpen)
    return () => {
      listeners.delete(onOpen)
    }
  }, [])

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!(e.target instanceof HTMLImageElement)) return
      if (!isEligibleImg(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      const gallery = collectGalleryForImage(e.target)
      setScale(1)
      setOffset({ x: 0, y: 0 })
      setState(gallery)
    }
    window.addEventListener('click', onDocClick, true)
    return () => window.removeEventListener('click', onDocClick, true)
  }, [])

  useEffect(() => {
    if (!state) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [Boolean(state)])

  useEffect(() => {
    if (!state) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        close()
        return
      }
      if (e.key === 'ArrowLeft' && state.items.length > 1) {
        e.preventDefault()
        stepImage(-1)
      } else if (e.key === 'ArrowRight' && state.items.length > 1) {
        e.preventDefault()
        stepImage(1)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        zoomBy(0.5)
      } else if (e.key === '-') {
        e.preventDefault()
        zoomBy(-0.5)
      } else if (e.key === '0') {
        e.preventDefault()
        resetZoom()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [state, close, stepImage, zoomBy, resetZoom])

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation()
    zoomBy(e.deltaY < 0 ? 0.25 : -0.25)
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    if (scale <= 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.startX
    const dy = e.clientY - dragRef.current.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true
    }
    setOffset({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy })
  }

  const handlePointerUp = () => {
    dragRef.current.active = false
    if (dragRef.current.moved) {
      window.setTimeout(() => {
        dragRef.current.moved = false
      }, 0)
    }
  }

  const handleBackdropClick = () => {
    if (dragRef.current.moved) return
    close()
  }

  const current = state ? state.items[state.index] : null
  const hasMultiple = Boolean(state && state.items.length > 1)
  const needsLightCanvas = Boolean(
    current &&
      (current.src.startsWith('data:image/svg') || /签字|签名/.test(current.alt ?? ''))
  )

  const overlay = (
    <AnimatePresence>
      {state && current ? (
        <motion.div
          key="global-image-lightbox"
          data-global-lightbox="true"
          role="dialog"
          aria-modal="true"
          aria-label="图片放大预览"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onWheel={handleWheel}
          onClick={handleBackdropClick}
          style={{ zIndex: 99999 }}
          className="fixed inset-0 flex flex-col bg-black/88 backdrop-blur-xs select-none"
        >
          {/* 顶部工具栏 */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2.5 pt-[max(14px,env(safe-area-inset-top))] text-white"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {hasMultiple ? (
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums">
                  {state.index + 1} / {state.items.length}
                </span>
              ) : null}
              {current.alt ? (
                <span className="truncate text-[13px] font-medium text-white/85">
                  {current.alt}
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="缩小"
                onClick={() => zoomBy(-0.5)}
                disabled={scale <= MIN_SCALE}
                className="grid h-8 w-8 place-items-center rounded-full bg-white/12 text-[16px] font-semibold transition hover:bg-white/22 disabled:opacity-35"
              >
                −
              </button>
              <button
                type="button"
                aria-label="重置缩放"
                onClick={resetZoom}
                className="h-8 min-w-[54px] rounded-full bg-white/12 px-2.5 font-mono text-[12px] font-semibold tabular-nums transition hover:bg-white/22"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                aria-label="放大"
                onClick={() => zoomBy(0.5)}
                disabled={scale >= MAX_SCALE}
                className="grid h-8 w-8 place-items-center rounded-full bg-white/12 text-[16px] font-semibold transition hover:bg-white/22 disabled:opacity-35"
              >
                +
              </button>
              <button
                type="button"
                aria-label="关闭预览"
                onClick={close}
                className="ml-1 grid h-8 w-8 place-items-center rounded-full bg-white/18 transition hover:bg-white/30"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </div>
          </div>

          {/* 主展示区 */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            {hasMultiple ? (
              <button
                type="button"
                aria-label="上一张"
                onClick={(e) => {
                  e.stopPropagation()
                  stepImage(-1)
                }}
                className="absolute top-1/2 left-3 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/14 text-white transition hover:bg-white/28 active:scale-95"
              >
                <Ico name="chevron-left" size={20} />
              </button>
            ) : null}

            <div
              onClick={(e) => {
                e.stopPropagation()
                if (dragRef.current.moved) return
                if (scale > 1) resetZoom()
                else setScale(2)
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transition: dragRef.current.active ? 'none' : 'transform 160ms ease'
              }}
              className={`max-h-full max-w-full ${
                scale > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-zoom-in'
              } ${needsLightCanvas ? 'rounded-2xl bg-white p-6 shadow-2xl' : ''}`}
            >
              <img
                src={current.src}
                alt={current.alt || '放大预览'}
                data-no-lightbox="true"
                draggable={false}
                className={`block rounded-2xl object-contain ${
                  needsLightCanvas
                    ? 'max-h-[72vh] max-w-[82vw]'
                    : 'max-h-[84vh] max-w-[92vw] shadow-2xl'
                }`}
              />
            </div>

            {hasMultiple ? (
              <button
                type="button"
                aria-label="下一张"
                onClick={(e) => {
                  e.stopPropagation()
                  stepImage(1)
                }}
                className="absolute top-1/2 right-3 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/14 text-white transition hover:bg-white/28 active:scale-95"
              >
                <Ico name="chevron-right" size={20} />
              </button>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : null
}

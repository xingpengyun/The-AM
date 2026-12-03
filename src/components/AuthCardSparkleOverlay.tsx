import { useLayoutEffect, useRef, useState } from 'react'
import { drawPixelSparkleWave, hashGrid, type SparkleCell } from '@/lib/pixel-sparkle'

interface CardGeom {
  w: number
  h: number
  cells: SparkleCell[]
}

const PAD = 8
const GRID_STEP = 2.5

/**
 * 沿圆角矩形外框采样窄带 2 层散落像素方阵（紧贴卡片外沿）。
 */
function buildRoundedCardCells(cardW: number, cardH: number, radius: number): SparkleCell[] {
  const cells: SparkleCell[] = []
  const seen = new Set<string>()
  const r = Math.min(radius, cardW / 2, cardH / 2)

  // 将圆角矩形周长近似展开为 0..1 连续参数 t（顺时针：上 -> 右 -> 下 -> 左）
  const topLen = Math.max(1, cardW - r * 2)
  const rightLen = Math.max(1, cardH - r * 2)
  const arcLen = (Math.PI * r) / 2
  const perimeter = (topLen + rightLen) * 2 + arcLen * 4

  const pushCell = (x: number, y: number, distAlong: number, layer: number) => {
    const gx = Math.round((x + PAD) / GRID_STEP)
    const gy = Math.round((y + PAD) / GRID_STEP)
    const key = `${gx}:${gy}`
    if (seen.has(key)) return
    seen.add(key)
    cells.push({
      x: gx * GRID_STEP,
      y: gy * GRID_STEP,
      t: ((distAlong % perimeter) + perimeter) % perimeter / perimeter,
      layer,
      seed: hashGrid(gx, gy)
    })
  }

  const pushBorderPoint = (bx: number, by: number, nx: number, ny: number, distAlong: number) => {
    pushCell(bx, by, distAlong, 0)
    pushCell(bx + nx * GRID_STEP, by + ny * GRID_STEP, distAlong, 1)
    pushCell(bx - nx * GRID_STEP, by - ny * GRID_STEP, distAlong, 1)
  }

  // 上边
  for (let x = r; x <= cardW - r; x += GRID_STEP) {
    pushBorderPoint(x, 0, 0, -1, x - r)
  }
  // 右上角
  let base = topLen
  for (let a = 0; a <= Math.PI / 2; a += GRID_STEP / Math.max(8, r)) {
    const nx = Math.sin(a)
    const ny = -Math.cos(a)
    pushBorderPoint(cardW - r + nx * r, r + ny * r, nx, ny, base + a * r)
  }
  // 右边
  base += arcLen
  for (let y = r; y <= cardH - r; y += GRID_STEP) {
    pushBorderPoint(cardW, y, 1, 0, base + (y - r))
  }
  // 右下角
  base += rightLen
  for (let a = 0; a <= Math.PI / 2; a += GRID_STEP / Math.max(8, r)) {
    const nx = Math.cos(a)
    const ny = Math.sin(a)
    pushBorderPoint(cardW - r + nx * r, cardH - r + ny * r, nx, ny, base + a * r)
  }
  // 下边
  base += arcLen
  for (let x = cardW - r; x >= r; x -= GRID_STEP) {
    pushBorderPoint(x, cardH, 0, 1, base + (cardW - r - x))
  }
  // 左下角
  base += topLen
  for (let a = 0; a <= Math.PI / 2; a += GRID_STEP / Math.max(8, r)) {
    const nx = -Math.sin(a)
    const ny = Math.cos(a)
    pushBorderPoint(r + nx * r, cardH - r + ny * r, nx, ny, base + a * r)
  }
  // 左边
  base += arcLen
  for (let y = cardH - r; y >= r; y -= GRID_STEP) {
    pushBorderPoint(0, y, -1, 0, base + (cardH - r - y))
  }
  // 左上角
  base += rightLen
  for (let a = 0; a <= Math.PI / 2; a += GRID_STEP / Math.max(8, r)) {
    const nx = -Math.cos(a)
    const ny = -Math.sin(a)
    pushBorderPoint(r + nx * r, r + ny * r, nx, ny, base + a * r)
  }

  return cells
}

/**
 * 登录卡片外沿宽带像素方阵流光（参考 vibrant.design）。
 */
export default function AuthCardSparkleOverlay({ radius = 28 }: { radius?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [geom, setGeom] = useState<CardGeom | null>(null)

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const card = canvas?.parentElement
    if (!card) return

    const measure = () => {
      const w = card.clientWidth
      const h = card.clientHeight
      if (w <= 0 || h <= 0) return
      setGeom({
        w: w + PAD * 2,
        h: h + PAD * 2,
        cells: buildRoundedCardCells(w, h, radius)
      })
    }

    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(card)
    return () => ro?.disconnect()
  }, [radius])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !geom) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(geom.w * dpr))
    canvas.height = Math.max(1, Math.round(geom.h * dpr))

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let rafId = 0
    const start = performance.now()

    const renderFrame = (now: number) => {
      const timeSec = (now - start) / 1000
      const waveT = (timeSec * 0.16) % 1
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark'

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, geom.w, geom.h)
      drawPixelSparkleWave(ctx, geom.cells, waveT, 0.16, timeSec, isDark, true, 1.8)

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame(start)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [geom])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: `${-PAD}px`,
        top: `${-PAD}px`,
        width: geom ? `${geom.w}px` : '100%',
        height: geom ? `${geom.h}px` : '100%',
        pointerEvents: 'none',
        zIndex: 2
      }}
    />
  )
}

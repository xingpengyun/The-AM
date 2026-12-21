import { useEffect, useRef } from 'react'

interface Snowflake {
  x: number
  y: number
  r: number
  vy: number
  vx: number
  phase: number
  alpha: number
}

/**
 * 冬季细雪与顶边贴合积雪层（纯 Canvas 2D，pointer-events: none）：
 * - 雪层底边精确贴合卡片左右 18px 圆角弧线（无缝衔接、无硬截断）
 * - 雪层顶边为柔和起伏的浅冰白雪脊，两侧随圆角弧度自然收薄消失
 */
export default function WinterSnowOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const FALL_H = 148 // 画布在卡片顶边上方延伸的飘雪高度
    const CARD_RADIUS = 16 // 与 .min-flow-shell border-radius: 16px 对齐
    const DRIFT_PAD = CARD_RADIUS + 4 // 容纳左右圆角弧线落差
    const TOTAL_H = FALL_H + DRIFT_PAD
    const BIN_SIZE = 6
    const MAX_DRIFT = 6.8

    let cssW = 0
    let dpr = 1
    let bins: Float32Array = new Float32Array(0)
    let flakes: Snowflake[] = []
    let rafId = 0
    let lastTs = 0

    /** 计算卡片顶边在水平坐标 x 处的精确 Y（含左右 18px 圆角弧线） */
    function cardTopY(x: number): number {
      const r = Math.min(CARD_RADIUS, cssW * 0.5)
      if (x < r) {
        const dx = r - x
        return FALL_H + r - Math.sqrt(Math.max(0, r * r - dx * dx))
      }
      if (x > cssW - r) {
        const dx = x - (cssW - r)
        return FALL_H + r - Math.sqrt(Math.max(0, r * r - dx * dx))
      }
      return FALL_H
    }

    /** 圆角坡面处的雪厚自然收薄系数：平直边=1，越往圆角下方越薄至 0 */
    function cornerTaper(x: number): number {
      const r = Math.min(CARD_RADIUS, cssW * 0.5)
      const inset = 6 // 从圆角开始稍微往内就自然收薄
      if (x < r + inset) {
        const u = Math.max(0, Math.min(1, (x - 4) / Math.max(1, r + inset - 4)))
        return u * u * (3 - 2 * u)
      }
      if (x > cssW - (r + inset)) {
        const u = Math.max(
          0,
          Math.min(1, (cssW - 4 - x) / Math.max(1, r + inset - 4))
        )
        return u * u * (3 - 2 * u)
      }
      return 1
    }

    function seedInitialDrift() {
      const n = bins.length
      if (n === 0) return
      for (let i = 0; i < n; i += 1) {
        const x = (i / Math.max(1, n - 1)) * cssW
        const t = i / Math.max(1, n - 1)
        const wave =
          0.62 +
          0.18 * Math.sin(t * Math.PI * 6.5 + 0.5) +
          0.12 * Math.sin(t * Math.PI * 13.8 + 2.0) +
          0.08 * Math.sin(t * Math.PI * 25.0 + 1.1)
        bins[i] = Math.min(MAX_DRIFT, cornerTaper(x) * wave * 5.6)
      }
    }

    function createFlake(randomY: boolean): Snowflake {
      const r = 1.0 + Math.random() * 1.9
      return {
        x: Math.random() * Math.max(1, cssW),
        y: randomY ? Math.random() * FALL_H : -6 - Math.random() * 28,
        r,
        vy: 14 + r * 8.5 + Math.random() * 7,
        vx: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.42 + Math.random() * 0.46
      }
    }

    function resize() {
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const nextW = Math.max(120, Math.round(rect.width))
      const nextDpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
      if (nextW === cssW && nextDpr === dpr) return
      cssW = nextW
      dpr = nextDpr
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(TOTAL_H * dpr)

      const count = Math.max(24, Math.ceil(cssW / BIN_SIZE) + 1)
      bins = new Float32Array(count)
      seedInitialDrift()

      const flakeCount = Math.min(68, Math.max(22, Math.round(cssW / 24)))
      flakes = Array.from({ length: flakeCount }, () => createFlake(true))
    }

    function sampleDrift(x: number): number {
      const n = bins.length
      if (n === 0) return 0
      const f = (x / Math.max(1, cssW)) * (n - 1)
      const i0 = Math.max(0, Math.min(n - 1, Math.floor(f)))
      const i1 = Math.max(0, Math.min(n - 1, i0 + 1))
      const t = f - i0
      return bins[i0] * (1 - t) + bins[i1] * t
    }

    function drawDrift() {
      if (!ctx) return
      const n = bins.length
      if (n < 2) return

      const startX = 3
      const endX = cssW - 3

      ctx.save()
      ctx.beginPath()

      // 顶边：按 1px 步长平滑绘制，圆角坡面处无折角阶梯
      for (let x = startX; x <= endX; x += 1) {
        const y = cardTopY(x) - sampleDrift(x) * cornerTaper(x)
        if (x === startX) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }

      // 底边：按 1px 步长精确贴合卡片 18px 圆角弧线（无间隙/无断层）
      for (let x = endX; x >= startX; x -= 1) {
        ctx.lineTo(x, cardTopY(x) + 0.5)
      }
      ctx.closePath()

      const grad = ctx.createLinearGradient(0, FALL_H - MAX_DRIFT, 0, FALL_H + 6)
      grad.addColorStop(0, 'rgba(248, 251, 255, 0.98)')
      grad.addColorStop(0.55, 'rgba(226, 236, 249, 0.96)')
      grad.addColorStop(1, 'rgba(210, 224, 242, 0.94)')
      ctx.fillStyle = grad
      ctx.fill()
      ctx.restore()
    }

    function relaxBins() {
      for (let i = 1; i < bins.length - 1; i += 1) {
        bins[i] = (bins[i - 1] + bins[i] * 2 + bins[i + 1]) * 0.25
      }
      bins[0] = 0
      bins[bins.length - 1] = 0
      for (let i = 1; i < bins.length - 1; i += 1) {
        const x = (i / Math.max(1, bins.length - 1)) * cssW
        const cap = MAX_DRIFT * cornerTaper(x)
        if (bins[i] > cap) bins[i] = cap
      }
    }

    function renderFrame(ts: number) {
      if (!ctx) return
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016
      lastTs = ts

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cssW, TOTAL_H)

      if (!reducedMotion) {
        const t = ts * 0.001
        for (let i = 0; i < flakes.length; i += 1) {
          const f = flakes[i]
          f.y += f.vy * dt
          f.x += (f.vx + Math.sin(t * 1.15 + f.phase) * 14) * dt

          if (f.x < -8) f.x = cssW + 8
          if (f.x > cssW + 8) f.x = -8

          const idx = Math.min(
            bins.length - 1,
            Math.max(0, Math.round((f.x / Math.max(1, cssW)) * (bins.length - 1)))
          )
          const groundY = cardTopY(f.x) - (bins[idx] ?? 0)

          if (f.y >= groundY) {
            const taper = cornerTaper(f.x)
            bins[idx] = Math.min(
              MAX_DRIFT * taper,
              bins[idx] + f.r * 0.05 * taper
            )
            flakes[i] = createFlake(false)
            continue
          }

          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`
          ctx.fill()
        }
        relaxBins()
      }

      drawDrift()

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    resize()
    const ro = new ResizeObserver(() => resize())
    ro.observe(canvas)
    rafId = requestAnimationFrame(renderFrame)

    return () => {
      ro.disconnect()
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -top-[148px] left-0 right-0 z-[5] h-[170px] w-full"
    />
  )
}

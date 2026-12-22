import { useEffect, useRef } from 'react'

interface AppsStarfieldOverlayProps {
  active: boolean
}

interface Star {
  x: number
  y: number
  z: number
  color: string
  baseSize: number
  twinklePhase: number
  twinkleSpeed: number
}

const STAR_COLORS = [
  '#FFFFFF',
  '#E9D5FF',
  '#C4B5FD',
  '#93C5FD',
  '#FDE68A',
  '#A5F3FC',
  '#FBCFE8'
] as const

const IDLE_COUNT = 34
const WARP_COUNT = 82
const MAX_STARS = WARP_COUNT
const IDLE_SPEED = 0.0014
const WARP_SPEED = 0.0048

function resetStar(star: Star, randomDepth: boolean) {
  // 从中心略微向外分散生成，避免星星正中贴脸闪烁
  const angle = Math.random() * Math.PI * 2
  const radius = 0.06 + Math.pow(Math.random(), 0.72) * 0.94
  star.x = Math.cos(angle) * radius
  star.y = Math.sin(angle) * radius
  star.z = randomDepth ? 0.14 + Math.random() * 0.86 : 0.9 + Math.random() * 0.1
  star.color = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]
  star.baseSize = 0.65 + Math.random() * 1.15
  star.twinklePhase = Math.random() * Math.PI * 2
  star.twinkleSpeed = 0.02 + Math.random() * 0.04
}

export default function AppsStarfieldOverlay({ active }: AppsStarfieldOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeRef = useRef(active)

  useEffect(() => {
    activeRef.current = active
  }, [active])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    const stars: Star[] = Array.from({ length: MAX_STARS }, () => {
      const s: Star = {
        x: 0,
        y: 0,
        z: 1,
        color: '#FFFFFF',
        baseSize: 1,
        twinklePhase: 0,
        twinkleSpeed: 0.03
      }
      resetStar(s, true)
      return s
    })

    let width = 0
    let height = 0
    let dpr = 1
    let speed = IDLE_SPEED
    let visibleCount = IDLE_COUNT
    let nebulaGlow = 0.18
    let rafId = 0

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const drawFrame = () => {
      const isWarp = activeRef.current
      const targetSpeed = isWarp ? WARP_SPEED : IDLE_SPEED
      const targetCount = isWarp ? WARP_COUNT : IDLE_COUNT
      const targetGlow = isWarp ? 0.56 : 0.18

      speed += (targetSpeed - speed) * 0.08
      visibleCount += (targetCount - visibleCount) * 0.1
      nebulaGlow += (targetGlow - nebulaGlow) * 0.09

      const cx = width * 0.5
      const cy = height * 0.5
      const fov = Math.max(width, height) * 0.62

      ctx.clearRect(0, 0, width, height)

      // 中心紫雾星云辉光：触碰加速时柔和绽放
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(width, height) * 0.72)
      grad.addColorStop(0, `rgba(139, 92, 246, ${nebulaGlow.toFixed(3)})`)
      grad.addColorStop(0.45, `rgba(88, 28, 135, ${(nebulaGlow * 0.36).toFixed(3)})`)
      grad.addColorStop(1, 'rgba(10, 8, 20, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      const count = Math.round(visibleCount)
      const warpFactor = Math.max(0, (speed - IDLE_SPEED) / (WARP_SPEED - IDLE_SPEED))

      for (let i = 0; i < MAX_STARS; i++) {
        const s = stars[i]
        if (!reducedMotion) {
          s.z -= speed
          s.twinklePhase += s.twinkleSpeed
        }

        if (s.z <= 0.08) {
          resetStar(s, false)
          continue
        }

        if (i >= count) continue

        const sx = cx + (s.x / s.z) * fov
        const sy = cy + (s.y / s.z) * fov

        if (sx < -24 || sx > width + 24 || sy < -24 || sy > height + 24) {
          resetStar(s, false)
          continue
        }

        const depth = Math.min(1, Math.max(0, 1 - s.z))
        const twinkle = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(s.twinklePhase)
        const alpha = Math.min(1, depth * 1.45) * (0.68 + warpFactor * 0.32) * twinkle
        const radius = s.baseSize * (0.45 + depth * (1.35 + warpFactor * 0.5))

        // 靠近镜头的星点附带柔和微光晕，保留精致「星星点点」质感
        if (depth > 0.55 && radius > 1.1) {
          ctx.beginPath()
          ctx.arc(sx, sy, radius * 2.2, 0, Math.PI * 2)
          ctx.fillStyle = s.color
          ctx.globalAlpha = alpha * 0.16
          ctx.fill()
        }

        ctx.beginPath()
        ctx.arc(sx, sy, radius, 0, Math.PI * 2)
        ctx.fillStyle = s.color
        ctx.globalAlpha = alpha
        ctx.fill()
      }

      ctx.globalAlpha = 1
    }

    resize()
    drawFrame()

    // 侧栏展开/收起时只标记脏尺寸，合并到下一帧 RAF 统一重算 canvas 缓冲区，避免同步阻塞布局
    let needsResize = false
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            needsResize = true
            if (reducedMotion) {
              resize()
              drawFrame()
              needsResize = false
            }
          })
        : null
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement)
    }

    let lastDraw = 0
    const tick = (ts: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick)
        return
      }
      if (ts - lastDraw >= 16) {
        lastDraw = ts
        if (needsResize) {
          resize()
          needsResize = false
        }
        drawFrame()
      }
      rafId = window.requestAnimationFrame(tick)
    }

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick)
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer?.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 h-full w-full"
    />
  )
}

import { useEffect, useRef } from 'react'

interface AppsStarfieldOverlayProps {
  active: boolean
}

interface Star {
  x: number
  y: number
  z: number
  color: string
  rgb: string
  baseSize: number
  tier: 'dust' | 'star'
  twinklePhase: number
  twinkleSpeed: number
  baseAlpha: number
}

const STAR_PALETTE = [
  { hex: '#FFFFFF', rgb: '255, 255, 255', weight: 46 },
  { hex: '#EEF2FF', rgb: '238, 242, 255', weight: 22 },
  { hex: '#DDD6FE', rgb: '221, 214, 254', weight: 14 },
  { hex: '#CFFAFE', rgb: '207, 250, 254', weight: 8 },
  { hex: '#BAE6FD', rgb: '186, 230, 253', weight: 5 },
  { hex: '#FEF3C7', rgb: '254, 243, 199', weight: 5 }
] as const

const TOTAL_WEIGHT = STAR_PALETTE.reduce((sum, item) => sum + item.weight, 0)

function pickStarColor() {
  let r = Math.random() * TOTAL_WEIGHT
  for (const item of STAR_PALETTE) {
    r -= item.weight
    if (r <= 0) return item
  }
  return STAR_PALETTE[0]
}

const IDLE_COUNT = 82
const WARP_COUNT = 152
const MAX_STARS = WARP_COUNT
const IDLE_SPEED = 0.0022
const WARP_SPEED = 0.0072

function resetStar(star: Star, randomDepth: boolean, index: number) {
  // 极坐标分布，从中心向四周自然扩散，保留星辰扑面而来的纵深感
  const angle = Math.random() * Math.PI * 2
  const radius = 0.05 + Math.pow(Math.random(), 0.72) * 0.95
  star.x = Math.cos(angle) * radius
  star.y = Math.sin(angle) * radius
  star.z = randomDepth ? 0.1 + Math.random() * 0.9 : 0.88 + Math.random() * 0.12

  const palette = pickStarColor()
  star.color = palette.hex
  star.rgb = palette.rgb

  // 全部为细腻圆点：大多数是极细微尘点，少数是带微晕的亮星点
  const isBright = index % 5 === 0
  star.tier = isBright ? 'star' : 'dust'
  star.baseSize = isBright ? 0.58 + Math.random() * 0.34 : 0.3 + Math.random() * 0.34
  star.twinklePhase = Math.random() * Math.PI * 2
  star.twinkleSpeed = isBright ? 0.04 + Math.random() * 0.055 : 0.025 + Math.random() * 0.045
  star.baseAlpha = isBright ? 0.78 + Math.random() * 0.22 : 0.45 + Math.random() * 0.4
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

    const stars: Star[] = Array.from({ length: MAX_STARS }, (_, idx) => {
      const s: Star = {
        x: 0,
        y: 0,
        z: 1,
        color: '#FFFFFF',
        rgb: '255, 255, 255',
        baseSize: 0.5,
        tier: 'dust',
        twinklePhase: 0,
        twinkleSpeed: 0.03,
        baseAlpha: 0.6
      }
      resetStar(s, true, idx)
      return s
    })

    let width = 0
    let height = 0
    let dpr = 1
    let speed = IDLE_SPEED
    let visibleCount = IDLE_COUNT
    let nebulaGlow = 0.14
    let rafId = 0

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      // 保留更高 DPR，确保细小星点边缘锐利
      dpr = Math.min(window.devicePixelRatio || 1, 2)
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
      const targetGlow = isWarp ? 0.36 : 0.14

      speed += (targetSpeed - speed) * 0.08
      visibleCount += (targetCount - visibleCount) * 0.1
      nebulaGlow += (targetGlow - nebulaGlow) * 0.09

      const cx = width * 0.5
      const cy = height * 0.5
      const fov = Math.max(width, height) * 0.62

      ctx.clearRect(0, 0, width, height)

      // 柔和的中心星云微光，随悬停加速轻柔绽放
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(width, height) * 0.72)
      grad.addColorStop(0, `rgba(139, 92, 246, ${nebulaGlow.toFixed(3)})`)
      grad.addColorStop(0.46, `rgba(88, 28, 135, ${(nebulaGlow * 0.34).toFixed(3)})`)
      grad.addColorStop(1, 'rgba(10, 8, 20, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, width, height)

      const count = Math.round(visibleCount)
      const warpFactor = Math.max(0, (speed - IDLE_SPEED) / (WARP_SPEED - IDLE_SPEED))

      for (let i = 0; i < MAX_STARS; i++) {
        const s = stars[i]
        if (!reducedMotion) {
          s.z -= speed
          s.twinklePhase += s.twinkleSpeed * (1 + warpFactor * 0.5)
        }

        if (s.z <= 0.07) {
          resetStar(s, false, i)
          continue
        }

        if (i >= count) continue

        // 真 3D 透视投影：恢复星星由远及近、扑面而来的穿梭感
        const sx = cx + (s.x / s.z) * fov
        const sy = cy + (s.y / s.z) * fov

        if (sx < -12 || sx > width + 12 || sy < -12 || sy > height + 12) {
          resetStar(s, false, i)
          continue
        }

        const depth = Math.min(1, Math.max(0, 1 - s.z))
        // 远处平滑渐显，避免中心突兀闪出
        const fadeIn = Math.min(1, depth * 2.4)
        // 用高次幂正弦波做出明显「一闪一闪」的星光呼吸感
        const wave = reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(s.twinklePhase)
        const twinkle =
          s.tier === 'star'
            ? 0.25 + 0.75 * Math.pow(wave, 1.8)
            : 0.3 + 0.7 * Math.pow(wave, 1.4)

        const alpha = Math.min(1, fadeIn * s.baseAlpha * twinkle * (0.9 + warpFactor * 0.2))
        if (alpha <= 0.03) continue

        // 近大远小但严格限制最大半径（上限 ~1.35px），保证永远是精致的小圆点而不是大圆斑
        const radius = Math.min(
          1.35,
          s.baseSize * (0.42 + depth * (0.92 + warpFactor * 0.28))
        )

        if (s.tier === 'star' && depth > 0.35) {
          ctx.globalAlpha = 1
          const glowR = radius * 3.2
          const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR)
          glow.addColorStop(0, `rgba(${s.rgb}, ${(alpha * 0.48).toFixed(3)})`)
          glow.addColorStop(0.4, `rgba(${s.rgb}, ${(alpha * 0.12).toFixed(3)})`)
          glow.addColorStop(1, `rgba(${s.rgb}, 0)`)
          ctx.fillStyle = glow
          ctx.beginPath()
          ctx.arc(sx, sy, glowR, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.fillStyle = s.color
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.arc(sx, sy, radius, 0, Math.PI * 2)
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

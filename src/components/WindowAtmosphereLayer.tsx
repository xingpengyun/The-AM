import { useEffect, useRef } from 'react'

export type WindowThemeId =
  | 'window-1'
  | 'window-2'
  | 'window-3'
  | 'window-4'
  | 'window-5'
  | 'window-6'
  | 'window-7'
  | 'window-8'
  | 'window-9'
  | 'window-10'

export interface WindowAtmosphereLayerProps {
  theme: WindowThemeId | null | undefined
  /** banner 用于皮肤选择卡片顶部预览条；screen 用于完整页面 */
  variant?: 'screen' | 'banner'
  /** bg 仅渲染 z-0 背景壁纸层；fg 仅渲染 z-5 前景边缘动效层；both 两者都渲染 */
  layer?: 'bg' | 'fg' | 'both'
  /** 手机模拟器或卡片内部设为 true（position: absolute），全屏设为 false（position: fixed） */
  contained?: boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  phase: number
  rot: number
  vRot: number
  kind: 'snow' | 'rain' | 'leaf' | 'dapple' | 'streak' | 'dust'
  /** 限制在顶部或左右边缘活动，避免遮挡阅读中心 */
  edgeBias: 'left' | 'right' | 'top' | 'any'
}

function createParticles(theme: WindowThemeId, w: number, h: number, isBanner: boolean): Particle[] {
  const list: Particle[] = []
  const edgePick = (i: number): Particle['edgeBias'] =>
    i % 3 === 0 ? 'left' : i % 3 === 1 ? 'right' : 'top'

  const spawnPos = (bias: Particle['edgeBias']) => {
    if (bias === 'left') return { x: Math.random() * w * 0.22, y: Math.random() * h }
    if (bias === 'right') return { x: w - Math.random() * w * 0.22, y: Math.random() * h }
    if (bias === 'top') return { x: Math.random() * w, y: Math.random() * h * 0.28 }
    return { x: Math.random() * w, y: Math.random() * h }
  }

  if (theme === 'window-10') {
    // 雪夜暖灯：低密度、多景深虚化慢速飘雪（含少量大号虚化雪斑，opacity 0.35–0.68）
    const count = isBanner ? 10 : 22
    for (let i = 0; i < count; i++) {
      const bias = isBanner ? 'any' : edgePick(i)
      const pos = spawnPos(bias)
      const isBokeh = i % 5 === 0
      list.push({
        x: pos.x,
        y: pos.y,
        vx: -0.16 + Math.random() * 0.32,
        vy: isBokeh ? 0.24 + Math.random() * 0.2 : 0.35 + Math.random() * 0.4,
        size: isBokeh ? (isBanner ? 5 : 10) + Math.random() * 6 : 2 + Math.random() * 3.2,
        alpha: isBokeh ? 0.32 + Math.random() * 0.16 : 0.45 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
        rot: 0,
        vRot: 0,
        kind: 'snow',
        edgeBias: bias
      })
    }
  } else if (theme === 'window-4' || theme === 'window-6' || theme === 'window-9') {
    // 细雨（初春 / 梅雨 / 夜雨）：边缘与顶部清晰可见的纤细斜向雨丝
    const count = isBanner ? 10 : theme === 'window-6' ? 24 : 18
    for (let i = 0; i < count; i++) {
      const bias = isBanner ? 'any' : i % 4 === 0 ? 'top' : i % 2 === 0 ? 'left' : 'right'
      const pos = spawnPos(bias)
      list.push({
        x: pos.x,
        y: pos.y,
        vx: -1.1 - Math.random() * 0.6,
        vy: 4.2 + Math.random() * 2.4,
        size: 20 + Math.random() * (isBanner ? 12 : 24),
        alpha: 0.38 + Math.random() * 0.28,
        phase: 0,
        rot: 0,
        vRot: 0,
        kind: 'rain',
        edgeBias: bias
      })
    }
    // 梅雨额外添加 3 条沿左右边缘极慢滑落的水痕高光
    if (theme === 'window-6') {
      const streaks = isBanner ? 2 : 4
      for (let i = 0; i < streaks; i++) {
        const isLeft = i % 2 === 0
        list.push({
          x: isLeft ? 8 + Math.random() * 22 : w - 8 - Math.random() * 22,
          y: Math.random() * h,
          vx: 0,
          vy: 0.3 + Math.random() * 0.22,
          size: isBanner ? 18 : 42 + Math.random() * 24,
          alpha: 0.45 + Math.random() * 0.22,
          phase: 0,
          rot: 0,
          vRot: 0,
          kind: 'streak',
          edgeBias: isLeft ? 'left' : 'right'
        })
      }
    }
  } else if (theme === 'window-7') {
    // 秋日银杏：半透明金黄银杏叶从右上向左下边缘飘落
    const count = isBanner ? 4 : 8
    for (let i = 0; i < count; i++) {
      const bias = isBanner ? 'any' : i % 2 === 0 ? 'right' : 'top'
      const pos = spawnPos(bias)
      list.push({
        x: pos.x,
        y: pos.y,
        vx: -0.42 - Math.random() * 0.32,
        vy: 0.42 + Math.random() * 0.36,
        size: isBanner ? 7 + Math.random() * 4 : 11 + Math.random() * 7,
        alpha: 0.42 + Math.random() * 0.26,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.025,
        kind: 'leaf',
        edgeBias: bias
      })
    }
  } else if (theme === 'window-5') {
    // 绿荫斑驳：顶部与边缘缓慢摇曳的暖阳光斑
    const count = isBanner ? 3 : 6
    for (let i = 0; i < count; i++) {
      const bias = isBanner ? 'any' : edgePick(i)
      const pos = spawnPos(bias)
      list.push({
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        size: isBanner ? 18 + Math.random() * 14 : 38 + Math.random() * 34,
        alpha: 0.35 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        rot: 0,
        vRot: 0,
        kind: 'dapple',
        edgeBias: bias
      })
    }
  } else if (theme === 'window-3') {
    // 晴日百叶：顶部/边缘浮动的暖金微尘光粒，配合 CSS 35° 百叶光带
    const count = isBanner ? 6 : 14
    for (let i = 0; i < count; i++) {
      const bias = isBanner ? 'any' : edgePick(i)
      const pos = spawnPos(bias)
      list.push({
        x: pos.x,
        y: pos.y,
        vx: 0.1 + Math.random() * 0.18,
        vy: -0.08 - Math.random() * 0.14,
        size: 1.6 + Math.random() * 2.6,
        alpha: 0.42 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        rot: 0,
        vRot: 0,
        kind: 'dust',
        edgeBias: bias
      })
    }
  }

  return list
}

function drawGinkgoLeaf(ctx: CanvasRenderingContext2D, r: number, alpha: number) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#d4882a'
  ctx.beginPath()
  ctx.moveTo(0, r * 0.6)
  ctx.bezierCurveTo(-r * 0.9, r * 0.1, -r * 1.1, -r * 0.7, -r * 0.2, -r * 0.75)
  ctx.quadraticCurveTo(0, -r * 0.35, 0, -r * 0.25)
  ctx.quadraticCurveTo(0, -r * 0.35, r * 0.2, -r * 0.75)
  ctx.bezierCurveTo(r * 1.1, -r * 0.7, r * 0.9, r * 0.1, 0, r * 0.6)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function WindowAtmosphereLayer({
  theme,
  variant = 'screen',
  layer = 'both',
  contained = false
}: WindowAtmosphereLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isBanner = variant === 'banner'
  const showBg = layer === 'bg' || layer === 'both'
  const showFg = layer === 'fg' || layer === 'both'

  useEffect(() => {
    if (!showFg || !theme) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const hasParticles =
      theme === 'window-3' ||
      theme === 'window-4' ||
      theme === 'window-5' ||
      theme === 'window-6' ||
      theme === 'window-7' ||
      theme === 'window-9' ||
      theme === 'window-10'

    if (!hasParticles) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      return
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let w = 0
    let h = 0
    let particles: Particle[] = []
    let rafId = 0

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      w = Math.max(1, rect.width)
      h = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      particles = createParticles(theme, w, h, isBanner)
    }

    const draw = (ts: number) => {
      ctx.clearRect(0, 0, w, h)
      const isNightRain = theme === 'window-9'

      for (const p of particles) {
        if (!reducedMotion) {
          p.phase += 0.016
          if (p.kind === 'snow') {
            p.x += p.vx + Math.sin(p.phase) * 0.22
            p.y += p.vy
            if (p.y > h + 18) {
              p.y = -18
              p.x = Math.random() * w
            }
          } else if (p.kind === 'rain') {
            p.x += p.vx
            p.y += p.vy
            if (p.y > h + p.size || p.x < -30) {
              p.y = -p.size
              p.x =
                p.edgeBias === 'left'
                  ? Math.random() * w * 0.28
                  : p.edgeBias === 'right'
                    ? w * 0.72 + Math.random() * w * 0.35
                    : Math.random() * w
            }
          } else if (p.kind === 'streak') {
            p.y += p.vy
            if (p.y > h + p.size) p.y = -p.size
          } else if (p.kind === 'leaf') {
            p.x += p.vx + Math.sin(p.phase * 1.1) * 0.28
            p.y += p.vy
            p.rot += p.vRot
            if (p.y > h + 24 || p.x < -24) {
              p.y = -18
              p.x = w * 0.55 + Math.random() * w * 0.55
            }
          } else if (p.kind === 'dust') {
            p.x += p.vx + Math.sin(p.phase) * 0.14
            p.y += p.vy
            if (p.y < -12) p.y = h + 12
            if (p.x > w + 12) p.x = -12
          }
        }

        if (p.kind === 'snow') {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size)
          g.addColorStop(0, `rgba(255, 250, 240, ${p.alpha.toFixed(3)})`)
          g.addColorStop(0.5, `rgba(240, 236, 228, ${(p.alpha * 0.42).toFixed(3)})`)
          g.addColorStop(1, 'rgba(240, 236, 228, 0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'rain') {
          ctx.strokeStyle = isNightRain
            ? `rgba(222, 236, 248, ${p.alpha.toFixed(3)})`
            : `rgba(62, 106, 126, ${p.alpha.toFixed(3)})`
          ctx.lineWidth = isNightRain ? 1.15 : 1.05
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.size * 0.24, p.y + p.size)
          ctx.stroke()
        } else if (p.kind === 'streak') {
          const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.size)
          g.addColorStop(0, 'rgba(255, 255, 255, 0)')
          g.addColorStop(0.7, `rgba(255, 255, 255, ${(p.alpha * 0.72).toFixed(3)})`)
          g.addColorStop(1, `rgba(255, 255, 255, ${p.alpha.toFixed(3)})`)
          ctx.strokeStyle = g
          ctx.lineWidth = 2.2
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x, p.y + p.size)
          ctx.stroke()
        } else if (p.kind === 'leaf') {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          drawGinkgoLeaf(ctx, p.size, p.alpha)
          ctx.restore()
        } else if (p.kind === 'dapple') {
          const pulse = 0.75 + 0.25 * Math.sin(p.phase * 0.65 + ts * 0.0001)
          const r = p.size * (0.94 + 0.08 * pulse)
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
          g.addColorStop(0, `rgba(255, 248, 206, ${(p.alpha * pulse).toFixed(3)})`)
          g.addColorStop(0.55, `rgba(220, 238, 198, ${(p.alpha * 0.35 * pulse).toFixed(3)})`)
          g.addColorStop(1, 'rgba(220, 238, 198, 0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'dust') {
          const twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.4)
          ctx.fillStyle = `rgba(255, 242, 204, ${(p.alpha * twinkle).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    resize()
    draw(0)

    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement)

    if (!reducedMotion) {
      const loop = (ts: number) => {
        if (!document.hidden) draw(ts)
        rafId = window.requestAnimationFrame(loop)
      }
      rafId = window.requestAnimationFrame(loop)
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      ro?.disconnect()
    }
  }, [theme, showFg, isBanner])

  if (!theme) return null

  return (
    <>
      {showBg ? (
        <div
          className={`win-bg-layer${contained ? ' is-contained' : ''}`}
          aria-hidden="true"
        />
      ) : null}

      {showFg ? (
        <div
          className={`win-fg-layer${contained ? ' is-contained' : ''}`}
          aria-hidden="true"
        >
          {/* 轻柔环境光束（位于顶角与边缘） */}
          {theme === 'window-1' ? (
            <svg
              viewBox="0 0 360 360"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full"
              style={{ opacity: 0.14, filter: 'blur(1px)' }}
              fill="none"
            >
              <line x1="116" y1="0" x2="116" y2="360" stroke="#4f6b73" strokeWidth="6" />
              <line x1="0" y1="126" x2="360" y2="126" stroke="#4f6b73" strokeWidth="5" />
            </svg>
          ) : null}
          {theme === 'window-2' ? <div className="win-curtain-beam" /> : null}
          {theme === 'window-3' ? <div className="win-blinds-beam" /> : null}
          {theme === 'window-8' ? <div className="win-sunset-beam" /> : null}
          {theme === 'window-9' || theme === 'window-10' ? (
            <div className="win-lamp-beam" />
          ) : null}

          {/* 轻量前景天气粒子 Canvas */}
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </div>
      ) : null}
    </>
  )
}

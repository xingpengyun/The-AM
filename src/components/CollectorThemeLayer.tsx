import { useEffect, useRef } from 'react'

export type CollectorThemeId =
  | 'lv-1'
  | 'lv-2'
  | 'lv-3'
  | 'lv-4'
  | 'lv-5'
  | 'lv-6'
  | 'lv-7'
  | 'lv-8'
  | 'lv-9'
  | 'lv-10'

export interface CollectorThemeLayerProps {
  theme: CollectorThemeId | null | undefined
  variant?: 'screen' | 'banner'
  layer?: 'bg' | 'fg' | 'both'
  contained?: boolean
}

interface AmbientParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  phase: number
  speed: number
  rot: number
  vRot: number
  tilt: number
  vTilt: number
  color: string
  kind: 'cross' | 'bubble' | 'leaf' | 'dust' | 'vapor' | 'bokeh' | 'foil' | 'gold' | 'star' | 'firefly' | 'sakura' | 'lantern'
}

interface Ripple {
  x: number
  y: number
  r: number
  maxR: number
  alpha: number
  speed: number
  color: string
  double?: boolean
}

interface Meteor {
  x: number
  y: number
  vx: number
  vy: number
  len: number
  life: number
  maxLife: number
}

interface BurstParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  color: string
  kind: 'dot' | 'spark' | 'foil' | 'cross'
}

function createAmbient(theme: CollectorThemeId, w: number, h: number, isBanner: boolean): AmbientParticle[] {
  const list: AmbientParticle[] = []
  const countScale = isBanner ? 0.38 : 1

  if (theme === 'lv-1') {
    const n = Math.max(4, Math.round(12 * countScale))
    for (let i = 0; i < n; i++) {
      const edgeX = i % 2 === 0 ? Math.random() * w * 0.28 : w * 0.72 + Math.random() * w * 0.28
      list.push({
        x: edgeX,
        y: Math.random() * h * (i % 3 === 0 ? 0.3 : 0.92),
        vx: 0,
        vy: 0,
        size: 3.5 + Math.random() * 3.5,
        alpha: 0.45 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        speed: 0.055 + Math.random() * 0.04,
        rot: i % 3 === 0 ? Math.PI / 4 : 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: '#2c2c2a',
        kind: 'cross'
      })
    }
  } else if (theme === 'lv-2') {
    // 18–24 颗清晰可见、大小错落、带高光反射的半透晶莹气泡
    const n = Math.max(6, Math.round(22 * countScale))
    for (let i = 0; i < n; i++) {
      const onLeft = i % 2 === 0
      const x = isBanner
        ? Math.random() * w
        : onLeft
          ? Math.random() * w * 0.32
          : w * 0.68 + Math.random() * w * 0.32
      list.push({
        x,
        y: Math.random() * h,
        vx: 0,
        vy: -(0.75 + Math.random() * 0.85), // 6–10s 周期穿过屏幕
        size: 4 + Math.random() * 8.5,
        alpha: 0.48 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        speed: 0.03 + Math.random() * 0.03,
        rot: 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: '#7db4d8',
        kind: 'bubble'
      })
    }
  } else if (theme === 'lv-3') {
    // 10–14 片半透明淡绿小叶片/孢子随微风摇曳飘落 + 3D 翻面旋转
    const n = Math.max(4, Math.round(13 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w * 1.15,
        y: Math.random() * h,
        vx: -(0.45 + Math.random() * 0.45),
        vy: 0.65 + Math.random() * 0.6,
        size: 6 + Math.random() * 6,
        alpha: 0.48 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        speed: 0.035 + Math.random() * 0.025,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.04,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.04 + Math.random() * 0.045,
        color: i % 2 === 0 ? '#5e9676' : '#80b090',
        kind: 'leaf'
      })
    }
  } else if (theme === 'lv-4') {
    // 25 颗暖金色阳光微尘
    const n = Math.max(8, Math.round(25 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0.14 + Math.random() * 0.22,
        vy: -(0.12 + Math.random() * 0.24),
        size: 1.5 + Math.random() * 3.2,
        alpha: 0.48 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2,
        speed: 0.045 + Math.random() * 0.04,
        rot: 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: i % 3 === 0 ? '#f6d28e' : '#d29755',
        kind: 'dust'
      })
    }
  } else if (theme === 'lv-5') {
    // 底部与边缘流动的细碎水汽光点
    const n = Math.max(7, Math.round(20 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w,
        y: isBanner ? Math.random() * h : h * 0.55 + Math.random() * h * 0.45,
        vx: 0.35 + Math.random() * 0.45,
        vy: -(0.08 + Math.random() * 0.16),
        size: 2 + Math.random() * 4.5,
        alpha: 0.38 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        speed: 0.03 + Math.random() * 0.025,
        rot: 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: '#6b94c9',
        kind: 'vapor'
      })
    }
  } else if (theme === 'lv-6') {
    // 淡紫暮光微闪光斑（配合每 3s 绽放的同心圆水波涟漪）
    const n = Math.max(4, Math.round(12 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h * 0.72,
        vx: 0,
        vy: -(0.06 + Math.random() * 0.1),
        size: 2.8 + Math.random() * 4.5,
        alpha: 0.42 + Math.random() * 0.32,
        phase: Math.random() * Math.PI * 2,
        speed: 0.045 + Math.random() * 0.035,
        rot: 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: i % 2 === 0 ? '#a892cf' : '#e8d8f0',
        kind: 'bokeh'
      })
    }
  } else if (theme === 'lv-7') {
    // 12–16 片朱红 / 金箔微屑缓缓飘落并闪烁金属反光
    const n = Math.max(5, Math.round(15 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.35) * 0.45,
        vy: 0.55 + Math.random() * 0.55,
        size: 2.8 + Math.random() * 3.8,
        alpha: 0.62 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        speed: 0.08 + Math.random() * 0.06,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.07,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.07 + Math.random() * 0.07,
        color: i % 3 === 0 ? '#d8a84a' : i % 3 === 1 ? '#f2d38a' : '#c9402e',
        kind: 'foil'
      })
    }
  } else if (theme === 'lv-8') {
    // 暮夜萤火：20 只暖金绿发光萤火虫轻盈飞舞
    const n = Math.max(6, Math.round(20 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.45,
        size: 2.2 + Math.random() * 2.6,
        alpha: 0.78 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        speed: 0.045 + Math.random() * 0.04,
        rot: 0,
        vRot: 0,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.018 + Math.random() * 0.02,
        color: i % 3 === 0 ? '#fff5b8' : '#e4dc78',
        kind: 'firefly'
      })
    }
  } else if (theme === 'lv-9') {
    // 落樱夜岚：22 片粉白樱花瓣随风翻飞飘落
    const n = Math.max(7, Math.round(22 * countScale))
    for (let i = 0; i < n; i++) {
      list.push({
        x: Math.random() * w * 1.15,
        y: Math.random() * h,
        vx: -(0.55 + Math.random() * 0.55),
        vy: 0.62 + Math.random() * 0.65,
        size: 5.5 + Math.random() * 5.2,
        alpha: 0.65 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        speed: 0.032 + Math.random() * 0.025,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.045,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.045 + Math.random() * 0.04,
        color: i % 3 === 0 ? '#ffe6ee' : i % 3 === 1 ? '#f7b7ca' : '#eba0b8',
        kind: 'sakura'
      })
    }
  } else if (theme === 'lv-10') {
    // 天灯祈愿：12 盏暖金孔明灯冉冉升起 + 18 颗暖光微粒
    const lCount = isBanner ? 4 : 12
    for (let i = 0; i < lCount; i++) {
      const depth = 0.55 + Math.random() * 0.7
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.14,
        vy: -(0.32 + depth * 0.34),
        size: (isBanner ? 7 : 10) * depth + Math.random() * 3,
        alpha: 0.62 + depth * 0.28,
        phase: Math.random() * Math.PI * 2,
        speed: 0.03 + Math.random() * 0.03,
        rot: (Math.random() - 0.5) * 0.08,
        vRot: 0,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.018 + Math.random() * 0.012,
        color: '#ffcf7a',
        kind: 'lantern'
      })
    }
    const orbCount = Math.max(6, Math.round(18 * countScale))
    for (let i = 0; i < orbCount; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -(0.2 + Math.random() * 0.28),
        size: 1.5 + Math.random() * 2.2,
        alpha: 0.5 + Math.random() * 0.38,
        phase: Math.random() * Math.PI * 2,
        speed: 0.045 + Math.random() * 0.04,
        rot: 0,
        vRot: 0,
        tilt: 0,
        vTilt: 0,
        color: i % 2 === 0 ? '#ffe5ad' : '#ffb868',
        kind: 'bokeh'
      })
    }
  }

  return list
}

function drawFourPoint(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  const w = Math.max(0.45, r * 0.24)
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.quadraticCurveTo(w * 0.45, -w * 0.45, r, 0)
  ctx.quadraticCurveTo(w * 0.45, w * 0.45, 0, r)
  ctx.quadraticCurveTo(-w * 0.45, w * 0.45, -r, 0)
  ctx.quadraticCurveTo(-w * 0.45, -w * 0.45, 0, -r)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function CollectorThemeLayer({
  theme,
  variant = 'screen',
  layer = 'both',
  contained = false
}: CollectorThemeLayerProps) {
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

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let w = 1
    let h = 1
    let ambient: AmbientParticle[] = []
    let ripples: Ripple[] = []
    let meteors: Meteor[] = []
    let bursts: BurstParticle[] = []
    let rafId = 0
    let lastRippleAt = 0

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
      ambient = createAmbient(theme, w, h, isBanner)
    }

    const spawnClickBurst = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect()
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return
      }
      const x = clientX - rect.left
      const y = clientY - rect.top

      const ringColorMap: Record<CollectorThemeId, string> = {
        'lv-1': 'rgba(44, 44, 42, 0.55)',
        'lv-2': 'rgba(92, 152, 194, 0.72)',
        'lv-3': 'rgba(66, 128, 92, 0.65)',
        'lv-4': 'rgba(184, 124, 64, 0.65)',
        'lv-5': 'rgba(62, 108, 178, 0.65)',
        'lv-6': 'rgba(132, 102, 184, 0.72)',
        'lv-7': 'rgba(202, 62, 46, 0.72)',
        'lv-8': 'rgba(233, 214, 126, 0.78)',
        'lv-9': 'rgba(244, 182, 200, 0.85)',
        'lv-10': 'rgba(247, 197, 114, 0.88)'
      }

      ripples.push({
        x,
        y,
        r: 4,
        maxR: theme === 'lv-10' ? 56 : 44,
        alpha: 0.9,
        speed: 1.9,
        color: ringColorMap[theme],
        double: theme === 'lv-6' || theme === 'lv-10' || theme === 'lv-2'
      })

      const burstCount = theme === 'lv-7' || theme === 'lv-10' || theme === 'lv-9' ? 10 : 7
      const paletteMap: Record<CollectorThemeId, string[]> = {
        'lv-1': ['#2c2c2a', '#666660'],
        'lv-2': ['#ffffff', '#8bc2e4', '#5c9ac2'],
        'lv-3': ['#4e8c68', '#86bd99', '#d8e8dc'],
        'lv-4': ['#d9a05b', '#f5d292', '#a67549'],
        'lv-5': ['#4d80c7', '#94b8e8', '#ffffff'],
        'lv-6': ['#9e84c9', '#d4c0f0', '#ffffff'],
        'lv-7': ['#c93b2a', '#e6b85c', '#f6dc96'],
        'lv-8': ['#fff5b8', '#e9d67e', '#86d6c6'],
        'lv-9': ['#ffe6ee', '#f4b6c8', '#c6a4f0'],
        'lv-10': ['#fff4d2', '#f7c572', '#e89644']
      }
      const colors = paletteMap[theme]
      const kind: BurstParticle['kind'] =
        theme === 'lv-1'
          ? 'cross'
          : theme === 'lv-7'
            ? 'foil'
            : theme === 'lv-8' || theme === 'lv-9' || theme === 'lv-10'
              ? 'spark'
              : 'dot'

      for (let i = 0; i < burstCount; i++) {
        const a = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.4
        const spd = 1.6 + Math.random() * 2.4
        bursts.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: kind === 'spark' ? 4 + Math.random() * 4 : 2.2 + Math.random() * 2.8,
          life: 0,
          maxLife: 28 + Math.random() * 12,
          color: colors[i % colors.length],
          kind
        })
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (isBanner || reducedMotion) return
      spawnClickBurst(e.clientX, e.clientY)
    }

    if (!isBanner) {
      window.addEventListener('pointerdown', onPointerDown, { passive: true })
    }

    const draw = (ts: number) => {
      ctx.clearRect(0, 0, w, h)

      // LV.6 每 3 秒自动在画面中上/边缘绽放一圈明显可见的同心圆水波涟漪
      if (theme === 'lv-6' && !reducedMotion && ts - lastRippleAt > (isBanner ? 2200 : 2800)) {
        lastRippleAt = ts
        const rx = w * (0.18 + Math.random() * 0.64)
        const ry = h * (0.14 + Math.random() * 0.48)
        ripples.push({
          x: rx,
          y: ry,
          r: 6,
          maxR: isBanner ? 34 : 78,
          alpha: 0.68,
          speed: isBanner ? 0.55 : 0.72,
          color: 'rgba(116, 92, 168, 0.72)',
          double: true
        })
      }

      // LV.8 / LV.9 / LV.10 的核心形态均为鲜明可见的具象元素（萤火虫 / 樱花瓣 / 灵蝶）

      // 绘制常驻粒子
      for (const p of ambient) {
        if (!reducedMotion) {
          p.phase += p.speed
          if (p.kind === 'bubble') {
            p.x += Math.sin(p.phase) * 0.45
            p.y += p.vy
            if (p.y < -20) {
              p.y = h + 16
              p.x = isBanner
                ? Math.random() * w
                : Math.random() > 0.5
                  ? Math.random() * w * 0.34
                  : w * 0.66 + Math.random() * w * 0.34
            }
          } else if (p.kind === 'leaf') {
            p.x += p.vx + Math.sin(p.phase) * 0.55
            p.y += p.vy
            p.rot += p.vRot
            p.tilt += p.vTilt
            if (p.y > h + 20 || p.x < -20) {
              p.y = -14
              p.x = w * 0.45 + Math.random() * w * 0.7
            }
          } else if (p.kind === 'foil') {
            p.x += p.vx + Math.sin(p.phase) * 0.45
            p.y += p.vy
            p.rot += p.vRot
            p.tilt += p.vTilt
            if (p.y > h + 16) {
              p.y = -12
              p.x = Math.random() * w
            }
          } else if (p.kind === 'firefly') {
            p.tilt += p.vTilt
            p.x += p.vx + Math.sin(p.tilt) * 0.55
            p.y += p.vy + Math.cos(p.tilt * 0.8) * 0.38
            if (p.x < -16) p.x = w + 16
            if (p.x > w + 16) p.x = -16
            if (p.y < -16) p.y = h + 16
            if (p.y > h + 16) p.y = -16
          } else if (p.kind === 'sakura') {
            p.x += p.vx + Math.sin(p.phase) * 0.65
            p.y += p.vy
            p.rot += p.vRot
            p.tilt += p.vTilt
            if (p.y > h + 20 || p.x < -20) {
              p.y = -14
              p.x = w * 0.25 + Math.random() * w * 0.9
            }
          } else if (p.kind === 'lantern') {
            p.tilt += p.vTilt
            p.x += p.vx + Math.sin(p.tilt) * 0.28
            p.y += p.vy
            if (p.y < -p.size * 2.5) {
              p.y = h + p.size * 2
              p.x = Math.random() * w
            }
          } else if (p.kind === 'dust' || p.kind === 'vapor' || p.kind === 'bokeh' || p.kind === 'gold' || p.kind === 'star') {
            p.x += p.vx + Math.sin(p.phase * 0.7) * 0.14
            p.y += p.vy
            if (p.y < -12) p.y = h + 12
            if (p.x > w + 12) p.x = -12
            if (p.x < -12) p.x = w + 12
          }
        }

        const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(p.phase))
        const a = p.alpha * twinkle

        if (p.kind === 'cross') {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.strokeStyle = p.color
          ctx.globalAlpha = a
          ctx.lineWidth = 1.15
          ctx.beginPath()
          ctx.moveTo(-p.size, 0)
          ctx.lineTo(p.size, 0)
          ctx.moveTo(0, -p.size)
          ctx.lineTo(0, p.size)
          ctx.stroke()
          ctx.restore()
        } else if (p.kind === 'bubble') {
          const g = ctx.createRadialGradient(
            p.x - p.size * 0.3,
            p.y - p.size * 0.3,
            p.size * 0.1,
            p.x,
            p.y,
            p.size
          )
          g.addColorStop(0, `rgba(255, 255, 255, ${(p.alpha * 0.92).toFixed(3)})`)
          g.addColorStop(0.55, `rgba(176, 214, 238, ${(p.alpha * 0.32).toFixed(3)})`)
          g.addColorStop(0.88, `rgba(116, 166, 200, ${(p.alpha * 0.45).toFixed(3)})`)
          g.addColorStop(1, 'rgba(116, 166, 200, 0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
          // 气泡高光弧点
          ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * 0.95).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(p.x - p.size * 0.32, p.y - p.size * 0.32, Math.max(1, p.size * 0.2), 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'leaf') {
          const flipX = Math.max(0.22, Math.abs(Math.cos(p.tilt)))
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.scale(flipX, 1)
          ctx.globalAlpha = p.alpha
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.moveTo(0, -p.size)
          ctx.quadraticCurveTo(p.size * 0.72, -p.size * 0.15, 0, p.size)
          ctx.quadraticCurveTo(-p.size * 0.72, -p.size * 0.15, 0, -p.size)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        } else if (p.kind === 'foil') {
          const glint = Math.abs(Math.cos(p.tilt))
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.scale(Math.max(0.25, glint), 1)
          ctx.globalAlpha = p.alpha * (0.5 + 0.5 * glint)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.size * 0.55, -p.size * 0.4, p.size * 1.1, p.size * 0.8)
          ctx.restore()
        } else if (p.kind === 'dust' || p.kind === 'bokeh' || p.kind === 'vapor') {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2.2)
          g.addColorStop(0, p.color)
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.save()
          ctx.globalAlpha = a
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        } else if (p.kind === 'firefly') {
          const glowR = p.size * 5.2
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
          g.addColorStop(0, `rgba(255, 248, 192, ${a.toFixed(3)})`)
          g.addColorStop(0.32, `rgba(232, 218, 112, ${(a * 0.55).toFixed(3)})`)
          g.addColorStop(1, 'rgba(134, 214, 198, 0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#fffce0'
          ctx.globalAlpha = a
          ctx.beginPath()
          ctx.arc(p.x, p.y, Math.max(1.2, p.size * 0.65), 0, Math.PI * 2)
          ctx.fill()
        } else if (p.kind === 'sakura') {
          const flip = Math.max(0.26, Math.abs(Math.cos(p.tilt)))
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.scale(flip, 1)
          ctx.globalAlpha = p.alpha
          ctx.fillStyle = p.color
          // 经典樱花缺口花瓣轮廓
          const r = p.size
          ctx.beginPath()
          ctx.moveTo(0, r * 0.85)
          ctx.bezierCurveTo(-r * 0.95, r * 0.2, -r * 0.9, -r * 0.75, -r * 0.2, -r * 0.85)
          ctx.lineTo(0, -r * 0.52)
          ctx.lineTo(r * 0.2, -r * 0.85)
          ctx.bezierCurveTo(r * 0.9, -r * 0.75, r * 0.95, r * 0.2, 0, r * 0.85)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        } else if (p.kind === 'lantern') {
          const glowFlicker = 0.85 + 0.15 * Math.sin(p.phase * 1.4)
          const r = p.size
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot + Math.sin(p.tilt) * 0.05)
          // 柔和暖橙灯晕
          const lg = ctx.createRadialGradient(0, r * 0.1, 0, 0, r * 0.1, r * 2.8)
          lg.addColorStop(0, `rgba(255, 206, 118, ${(0.42 * p.alpha * glowFlicker).toFixed(3)})`)
          lg.addColorStop(0.45, `rgba(240, 148, 62, ${(0.16 * p.alpha * glowFlicker).toFixed(3)})`)
          lg.addColorStop(1, 'rgba(240, 148, 62, 0)')
          ctx.fillStyle = lg
          ctx.beginPath()
          ctx.arc(0, r * 0.1, r * 2.8, 0, Math.PI * 2)
          ctx.fill()
          // 孔明灯纸罩轮廓（上圆润、下微收）
          const bodyG = ctx.createLinearGradient(0, -r * 0.85, 0, r * 0.75)
          bodyG.addColorStop(0, '#ffd88a')
          bodyG.addColorStop(0.55, '#f2a84c')
          bodyG.addColorStop(1, '#fff1c4')
          ctx.globalAlpha = p.alpha * 0.92
          ctx.fillStyle = bodyG
          ctx.beginPath()
          ctx.moveTo(-r * 0.56, -r * 0.72)
          ctx.quadraticCurveTo(0, -r * 1.02, r * 0.56, -r * 0.72)
          ctx.lineTo(r * 0.36, r * 0.62)
          ctx.quadraticCurveTo(0, r * 0.76, -r * 0.36, r * 0.62)
          ctx.closePath()
          ctx.fill()
          // 底部暖白烛芯亮光
          ctx.fillStyle = '#fff9df'
          ctx.globalAlpha = p.alpha * glowFlicker
          ctx.beginPath()
          ctx.ellipse(0, r * 0.52, r * 0.24, r * 0.16, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        } else if (p.kind === 'gold' || p.kind === 'star') {
          const glowR = p.size * 2.6
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
          g.addColorStop(0, p.color)
          g.addColorStop(0.38, p.color)
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.save()
          ctx.globalAlpha = a * 0.42
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = a
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, Math.max(0.8, p.size * 0.78), 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }

      // 绘制同心水波涟漪（LV.6 常驻 + 所有阶层点击扩散）
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        rp.r += rp.speed
        const prog = rp.r / rp.maxR
        if (prog >= 1) {
          ripples.splice(i, 1)
          continue
        }
        const fade = rp.alpha * (1 - prog)
        ctx.save()
        ctx.strokeStyle = rp.color
        ctx.globalAlpha = fade
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
        ctx.stroke()
        if (rp.double && rp.r > 8) {
          ctx.globalAlpha = fade * 0.65
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.arc(rp.x, rp.y, rp.r * 0.68, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }

      // 绘制 LV.10 纤细流星 / 棱镜扫光
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i]
        m.x += m.vx
        m.y += m.vy
        m.life += 1
        const prog = m.life / m.maxLife
        if (prog >= 1) {
          meteors.splice(i, 1)
          continue
        }
        const fade = Math.sin(prog * Math.PI)
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * (m.len / 7.5), m.y - m.vy * (m.len / 7.5))
        g.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`)
        g.addColorStop(0.4, `rgba(184, 212, 255, ${(fade * 0.65).toFixed(3)})`)
        g.addColorStop(1, 'rgba(214, 186, 255, 0)')
        ctx.strokeStyle = g
        ctx.lineWidth = 1.8
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(m.x, m.y)
        ctx.lineTo(m.x - m.vx * (m.len / 7.5), m.y - m.vy * (m.len / 7.5))
        ctx.stroke()
      }

      // 绘制点击迸射微粒
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]
        b.x += b.vx
        b.y += b.vy
        b.vx *= 0.94
        b.vy *= 0.94
        b.life += 1
        const prog = b.life / b.maxLife
        if (prog >= 1) {
          bursts.splice(i, 1)
          continue
        }
        const a = 1 - prog
        if (b.kind === 'spark') {
          drawFourPoint(ctx, b.x, b.y, b.size * (1 - prog * 0.3), b.color, a)
        } else if (b.kind === 'cross') {
          ctx.save()
          ctx.strokeStyle = b.color
          ctx.globalAlpha = a
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.moveTo(b.x - 3.5, b.y)
          ctx.lineTo(b.x + 3.5, b.y)
          ctx.moveTo(b.x, b.y - 3.5)
          ctx.lineTo(b.x, b.y + 3.5)
          ctx.stroke()
          ctx.restore()
        } else if (b.kind === 'foil') {
          ctx.save()
          ctx.translate(b.x, b.y)
          ctx.rotate(prog * 4)
          ctx.globalAlpha = a
          ctx.fillStyle = b.color
          ctx.fillRect(-b.size * 0.6, -b.size * 0.35, b.size * 1.2, b.size * 0.7)
          ctx.restore()
        } else {
          ctx.save()
          ctx.globalAlpha = a
          ctx.fillStyle = b.color
          ctx.beginPath()
          ctx.arc(b.x, b.y, b.size * (1 - prog * 0.4), 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }
    }

    resize()
    draw(0)

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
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
      if (!isBanner) window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [theme, showFg, isBanner])

  if (!theme) return null

  return (
    <>
      {showBg ? (
        <div
          className={`lv-bg-layer${contained ? ' is-contained' : ''}`}
          aria-hidden="true"
        >
          {/* 已挂载 10 张专属高清壁纸（/themes/lv-1.webp .. lv-10.webp），保持纯净完整展示，避免叠加重复的静态 SVG 线条 */}
        </div>
      ) : null}

      {/* 粒子与光效位于背景层（z-index: 0），从卡片缝隙和顶部透出，绝不遮挡文字与视频封面 */}
      {showFg ? (
        <div
          className={`lv-fg-layer${contained ? ' is-contained' : ''}`}
          aria-hidden="true"
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        </div>
      ) : null}
    </>
  )
}

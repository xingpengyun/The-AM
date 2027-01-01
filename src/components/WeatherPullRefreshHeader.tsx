import { useEffect, useRef } from 'react'
import { useTheme } from '@/lib/theme'

export type WeatherPullState = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done'

export interface WeatherPullRefreshHeaderProps {
  pullY: number
  state: WeatherPullState
  /** 触发刷新的阈值高度（px） */
  threshold?: number
  /** 是否正在手指/鼠标拖拽中（拖拽期间关闭回弹过渡避免延迟） */
  dragging?: boolean
  /** 是否在顶部叠加 iOS 安全区高度（置于吸顶标题栏上方时传 true） */
  safeAreaTop?: boolean
}

const CANVAS_W = 148
const CANVAS_H = 56
const DOT_STEP = 3.1
const DOT_RADIUS = 1.24

const AMBIENT_STARS: Array<{ x: number; y: number; phase: number; warm: boolean }> = [
  { x: 14, y: 12, phase: 0.2, warm: false },
  { x: 38, y: 11, phase: 1.7, warm: true },
  { x: 12, y: 45, phase: 2.9, warm: true },
  { x: 132, y: 20, phase: 0.9, warm: false },
  { x: 126, y: 31, phase: 2.1, warm: false },
  { x: 130, y: 31, phase: 3.4, warm: false }
]

/**
 * 3D 点阵土星下拉刷新头：
 * - 离散点阵球体 + 实时 3D 光照与云带明暗
 * - 倾斜土星外环（前后景深遮挡 + 卡西尼环缝 + 前沿亮白高光），下拉时随进度环绕铺开，刷新时持续环绕自转
 * - 适配浅色 & 深色双主题，遵守 prefers-reduced-motion
 */
export default function WeatherPullRefreshHeader({
  pullY,
  state,
  threshold = 72,
  dragging = false,
  safeAreaTop = false
}: WeatherPullRefreshHeaderProps) {
  const theme = useTheme()
  const isDark = theme === 'dark'
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const refreshStartRef = useRef<number | null>(null)

  const visible = pullY > 0 || state !== 'idle'
  const progress = Math.max(0, Math.min(1, pullY / threshold))
  const isRefreshing = state === 'refreshing'
  const isDone = state === 'done'

  const stateRef = useRef({ progress, state, isDark })
  stateRef.current = { progress, state, isDark }

  // 进入 refreshing 时记录起始时间，让星环从 0% 慢慢生长至完整
  useEffect(() => {
    if (state === 'refreshing') {
      refreshStartRef.current = performance.now()
    } else {
      refreshStartRef.current = null
    }
  }, [state])

  useEffect(() => {
    if (!visible) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(CANVAS_W * dpr)
    canvas.height = Math.round(CANVAS_H * dpr)

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let raf = 0
    const startTs = performance.now()

    const render = (now: number) => {
      const { progress: prog, state: st, isDark: dark } = stateRef.current
      const t = reduced ? 0 : (now - startTs) / 1000
      const refreshing = st === 'refreshing'
      const done = st === 'done'

      // 计算星环完整度 [0, 1]：
      // - 下拉中：从 0%（无星环，只有土星球体）随下拉进度慢慢生长至 100%
      // - 刷新中：从 0% 沿轨道慢慢生长闭合至 ~99%（与右侧百分比实时同步）
      // - 完成态 / 就绪态：完整 100% 星环
      let ringCompletion = 0
      if (done || st === 'ready') {
        ringCompletion = 1
      } else if (refreshing) {
        if (reduced) {
          ringCompletion = 0.72
        } else {
          const rStart = refreshStartRef.current ?? now
          const elapsed = Math.max(0, (now - rStart) / 1000)
          if (elapsed <= 0.85) {
            const u = elapsed / 0.85
            ringCompletion = 0.94 * (1 - Math.pow(1 - u, 2.2))
          } else {
            ringCompletion = 0.94 + 0.05 * (1 - Math.exp(-(elapsed - 0.85) * 0.9))
          }
        }
      } else {
        ringCompletion = prog
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)

      const cx = CANVAS_W * 0.49
      const cy = CANVAS_H * 0.52
      const R = 14.2
      const rInner = 18.2
      const rOuter = 38.5
      const roll = -0.34 // ~ -19.5deg 经典土星倾角
      const cosRoll = Math.cos(roll)
      const sinRoll = Math.sin(roll)
      const pitch = 0.36 // 环面俯仰角（形成 3D 前后椭圆透视）
      const sinPitch = Math.sin(pitch)
      const cosPitch = Math.cos(pitch)

      // 星环沿轨道从左下方起始，随 ringCompletion 慢慢绕土星长完整一圈
      const arcStart = -Math.PI * 0.88
      const arcSweep = ringCompletion * Math.PI * 2
      const isCompleteRing = ringCompletion >= 0.995
      const spinPhase = t * 3.8

      // 1. 周围微星点（随星环完整度逐渐点亮）
      const starReveal = 0.25 + 0.75 * ringCompletion
      for (const star of AMBIENT_STARS) {
        const tw = 0.45 + 0.55 * Math.sin(t * 2.1 + star.phase)
        const alphaScale = starReveal * (0.42 + 0.45 * tw)
        ctx.fillStyle = star.warm
          ? dark
            ? `rgba(214, 175, 124, ${alphaScale})`
            : `rgba(180, 122, 52, ${alphaScale * 0.9})`
          : dark
            ? `rgba(186, 198, 218, ${alphaScale})`
            : `rgba(113, 113, 122, ${alphaScale * 0.85})`
        ctx.beginPath()
        ctx.arc(star.x, star.y, 1.3, 0, Math.PI * 2)
        ctx.fill()
      }

      // 2. 离散 LED 点阵网格采样：真 3D 球面 + 倾斜星环 Z-buffer 遮挡
      const cols = Math.floor(CANVAS_W / DOT_STEP)
      const rows = Math.floor(CANVAS_H / DOT_STEP)

      for (let row = 1; row < rows; row++) {
        const gy = row * DOT_STEP + 0.5
        for (let col = 1; col < cols; col++) {
          const gx = col * DOT_STEP + 0.5
          const dx = gx - cx
          const dy = gy - cy

          // A. 球体命中测试
          const d2 = dx * dx + dy * dy
          const hitSphere = d2 <= R * R
          const zSphere = hitSphere ? Math.sqrt(R * R - d2) : -999

          // B. 倾斜星环平面命中测试（arcSweep <= 0.02 时完全不画星环）
          const rx = dx * cosRoll + dy * sinRoll
          const ry = -dx * sinRoll + dy * cosRoll
          const planeY = ry / sinPitch
          const planeZ = ry * (cosPitch / sinPitch) // 正值=球前，负值=球后
          const rr = Math.hypot(rx, planeY)

          let hitRing = arcSweep > 0.02 && rr >= rInner && rr <= rOuter
          // 卡西尼环缝（外环中段留一道极细暗缝，增加真实质感）
          const inCassini = rr > 28.4 && rr < 30.2
          if (inCassini) hitRing = false

          let ringAngleNorm = 0
          let ringHeadBoost = 0
          if (hitRing) {
            // 计算当前点在环上的方位角 [0, 2π)
            const rawAngle = Math.atan2(planeY, rx)
            let rel = (rawAngle - arcStart) % (Math.PI * 2)
            if (rel < 0) rel += Math.PI * 2
            ringAngleNorm = rel

            if (!isCompleteRing && rel > arcSweep) {
              hitRing = false
            } else if (!isCompleteRing) {
              // 生长前端高亮：让星环生长的前沿清晰可见
              const distBehindTip = Math.max(0, arcSweep - rel)
              ringHeadBoost = Math.exp(-(distBehindTip * distBehindTip) / 0.22)
            } else {
              // 完整星环后，保留柔和的轨道流光波峰
              let waveDist = (rawAngle - spinPhase) % (Math.PI * 2)
              if (waveDist < 0) waveDist += Math.PI * 2
              const distToHead = Math.min(waveDist, Math.PI * 2 - waveDist)
              ringHeadBoost = Math.exp(-(distToHead * distToHead) / 0.45) * 0.75
            }
          }

          if (!hitSphere && !hitRing) continue

          // C. 3D 景深决策：环在球前画环，环在球后且球命中则画球
          const drawRing = hitRing && (!hitSphere || planeZ > zSphere * 0.12)

          let color: string
          if (drawRing) {
            // 前景穿球高光白带（复刻参考图中间那一排亮白点）
            const frontEquatorHighlight =
              planeZ > 0 && Math.abs(rx) < R * 1.15 && rr < rInner + 5.2
            const ringBand = 0.5 + 0.5 * Math.sin(rr * 0.85 + spinPhase * 0.4)
            const orbitShade = 0.58 + 0.42 * Math.cos(ringAngleNorm - spinPhase * 0.5)
            const lum = Math.min(
              1,
              (planeZ > 0 ? 0.62 : 0.42) + ringBand * 0.16 + orbitShade * 0.14 + ringHeadBoost * 0.36
            )

            if (frontEquatorHighlight || ringHeadBoost > 0.72 || done) {
              color = dark ? '#FFFDF5' : '#FFFFFF'
              if (!dark && !frontEquatorHighlight && !done) {
                color = '#F5C469'
              }
            } else if (lum > 0.76) {
              color = dark ? '#F5DEAC' : '#E0A854'
            } else if (lum > 0.58) {
              color = dark ? '#C9B18A' : '#B88946'
            } else {
              color = dark ? '#968367' : '#8F6A38'
            }
          } else {
            // 球体表面：3D 方向光照 + 土星赤道云带 + 外环投下的细微阴影（随星环完整度显现）
            const nx = dx / R
            const ny = dy / R
            const nz = zSphere / R
            const diff = Math.max(0, nx * 0.35 - ny * 0.38 + nz * 0.85)
            const band = Math.sin((ny * cosRoll - nx * sinRoll) * 11) * 0.1
            const ringShadow = Math.abs(ry + 1.8) < 2.2 ? -0.14 * ringCompletion : 0
            const lum = Math.max(0.08, Math.min(1, diff * 0.88 + band + ringShadow + 0.12))

            if (lum > 0.82) {
              color = dark ? '#F7DF9E' : '#E6AE54'
            } else if (lum > 0.64) {
              color = dark ? '#E3A44F' : '#CF872E'
            } else if (lum > 0.44) {
              color = dark ? '#C77D30' : '#B3691E'
            } else {
              color = dark ? '#94561E' : '#854A14'
            }
          }

          ctx.fillStyle = color
          ctx.beginPath()
          ctx.arc(gx, gy, DOT_RADIUS, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (!reduced) {
        raf = requestAnimationFrame(render)
      }
    }

    raf = requestAnimationFrame(render)
    return () => cancelAnimationFrame(raf)
  }, [visible])

  if (!visible) return null

  const outerHeight = safeAreaTop
    ? `calc(${Math.max(0, pullY)}px + env(safe-area-inset-top, 0px))`
    : `${Math.max(0, pullY)}px`

  return (
    <div
      aria-live="polite"
      aria-label={isRefreshing ? '正在刷新' : isDone ? '刷新完成' : '下拉刷新'}
      style={{
        height: outerHeight,
        paddingTop: safeAreaTop ? 'env(safe-area-inset-top, 0px)' : undefined,
        opacity: isRefreshing || isDone ? 1 : Math.min(1, progress * 1.4),
        transition: dragging
          ? 'none'
          : 'height 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease'
      }}
      className="pointer-events-none relative flex w-full shrink-0 items-center justify-center overflow-hidden select-none"
    >
      <div
        className="flex items-center justify-center"
        style={{
          transform: `scale(${isRefreshing || isDone ? 1 : 0.86 + progress * 0.14})`,
          transition: dragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: CANVAS_W, height: CANVAS_H }}
          className="block shrink-0"
          aria-hidden="true"
        />
      </div>
    </div>
  )
}

import { useEffect, useRef } from 'react'

/* 复刻 PaceUI Reset Password 10 的 3D Rolodex / 翻页色片 Canvas 渲染器：
   使用真实 3D 顶点透视投影 + 画家算法深度排序，14 片渐变玻璃色片绕水平中轴
   从上方稳健平滑翻折向下（约 1.35s 经过一次中轴），外沿自然透视张开成双扇梯形 */

const BLADE_COUNT = 12
const FLIP_SPEED_BLADES_PER_SEC = 0.68 // 约每 1.45 秒翻过 1 片

interface BladePalette {
  outer: [number, number, number]
  mid: [number, number, number]
  hinge: [number, number, number]
}

const PALETTES: BladePalette[] = [
  { outer: [250, 204, 21], mid: [249, 115, 22], hinge: [154, 52, 18] },   // 金黄 → 亮橙 → 深焦橙
  { outer: [251, 146, 60], mid: [239, 68, 68], hinge: [127, 29, 29] },    // 暖橙 → 珊瑚红 → 暗红
  { outer: [129, 140, 248], mid: [79, 70, 229], hinge: [49, 46, 129] },   // 冰蓝紫 → 靛蓝 → 深靛
  { outer: [96, 165, 250], mid: [99, 102, 241], hinge: [55, 48, 163] },   // 天青蓝 → 宝蓝 → 深蓝紫
  { outer: [192, 132, 252], mid: [139, 92, 246], hinge: [76, 29, 149] },  // 浅紫 → 电光紫 → 暗紫
  { outer: [244, 114, 182], mid: [217, 70, 239], hinge: [112, 26, 117] }, // 粉玫 → 品红 → 深洋红
  { outer: [253, 224, 71], mid: [245, 158, 11], hinge: [146, 64, 14] }    // 柠檬金 → 琥珀 → 深褐金
]

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function samplePalette(idx: number): BladePalette {
  const n = PALETTES.length
  const i0 = ((Math.floor(idx) % n) + n) % n
  const i1 = (i0 + 1) % n
  const f = idx - Math.floor(idx)
  const a = PALETTES[i0]
  const b = PALETTES[i1]
  return {
    outer: [lerp(a.outer[0], b.outer[0], f), lerp(a.outer[1], b.outer[1], f), lerp(a.outer[2], b.outer[2], f)],
    mid: [lerp(a.mid[0], b.mid[0], f), lerp(a.mid[1], b.mid[1], f), lerp(a.mid[2], b.mid[2], f)],
    hinge: [lerp(a.hinge[0], b.hinge[0], f), lerp(a.hinge[1], b.hinge[1], f), lerp(a.hinge[2], b.hinge[2], f)]
  }
}

function rgb(c: [number, number, number], a: number): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a.toFixed(3)})`
}

export default function LoginFlipStack() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let width = 0
    let height = 0
    let phase = 0
    let raf = 0
    let last = performance.now()

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = () => {
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.5
      const cy = height * 0.5
      // 更高更窄，几乎占满整个左侧展示区高度，与右侧形成清晰克制的留白边界
      const bladeHalfW = Math.min(width * 0.19, 118)
      const bladeLen = Math.min(height * 0.44, 300)
      const camDist = Math.max(height * 0.86, 480)
      const hingeGap = 4 // 中轴紧凑镂空黑缝，靠上下叶片内沿透明过渡自然露底

      // 收集所有叶片并按 z（距离镜头远近）排序
      const items: {
        theta: number
        zOuter: number
        t: number
        pal: BladePalette
      }[] = []

      for (let i = 0; i < BLADE_COUNT; i++) {
        // 向下滚动：随 phase 增大，叶片从顶部 (t=0) 经中轴 (t=0.5) 滑向底部 (t=1)
        const u = ((i + phase) % BLADE_COUNT + BLADE_COUNT) % BLADE_COUNT
        const t = u / BLADE_COUNT
        // 非线性向中轴聚拢：靠近中心更密集、向上下两端自然舒展
        const c = (t - 0.5) * 2
        const eased = Math.sign(c) * Math.pow(Math.abs(c), 1.32)
        const theta = Math.PI * 0.5 + eased * (Math.PI * 0.5 - 0.08)
        const zOuter = bladeLen * Math.sin(theta)
        const pal = samplePalette((i / BLADE_COUNT) * PALETTES.length)
        items.push({ theta, zOuter, t, pal })
      }

      // 画家算法：先画远离镜头的上下端，再画贴近镜头的正中翻折片
      items.sort((a, b) => a.zOuter - b.zOuter)

      for (const item of items) {
        const { theta, zOuter, t, pal } = item
        const scale = camDist / (camDist - zOuter)
        const dirY = Math.cos(theta) >= 0 ? -1 : 1
        const yHinge = cy + dirY * hingeGap
        const yOuter = yHinge - bladeLen * Math.cos(theta) * (0.94 + (scale - 1) * 0.08)
        const halfOuterW = bladeHalfW * scale

        // 两端淡入淡出融入 #181818 背景；整体保持半透让下层斜边清晰透出（复刻箭头所指叠加透视感）
        const edgeFade = Math.min(1, t * 5.2, (1 - t) * 5.2)
        const alpha = Math.pow(edgeFade, 0.72) * 0.72
        if (alpha <= 0.01) continue

        ctx.beginPath()
        ctx.moveTo(cx - bladeHalfW, yHinge)
        ctx.lineTo(cx + bladeHalfW, yHinge)
        ctx.lineTo(cx + halfOuterW, yOuter)
        ctx.lineTo(cx - halfOuterW, yOuter)
        ctx.closePath()

        // 叶片内沿从透明/暗色过渡出饱满色阶，自然露出中轴 #181818 真实黑缝
        const grad = ctx.createLinearGradient(0, yHinge, 0, yOuter)
        grad.addColorStop(0, 'rgba(24, 24, 24, 0)')
        grad.addColorStop(0.18, rgb(pal.hinge, alpha * 0.62))
        grad.addColorStop(0.56, rgb(pal.mid, alpha * 0.84))
        grad.addColorStop(1, rgb(pal.outer, alpha * 0.94))

        ctx.fillStyle = grad
        ctx.fill()

        // 左右两侧轻量暗角渐隐，让后排叶片的斜边从半透翼缘清晰透出来
        const sideGrad = ctx.createLinearGradient(cx - halfOuterW, 0, cx + halfOuterW, 0)
        sideGrad.addColorStop(0, 'rgba(20, 20, 22, 0.34)')
        sideGrad.addColorStop(0.18, 'rgba(20, 20, 22, 0.04)')
        sideGrad.addColorStop(0.5, 'rgba(20, 20, 22, 0)')
        sideGrad.addColorStop(0.82, 'rgba(20, 20, 22, 0.04)')
        sideGrad.addColorStop(1, 'rgba(20, 20, 22, 0.34)')
        ctx.fillStyle = sideGrad
        ctx.fill()
      }
    }

    resize()
    draw()

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement)
    }

    if (!reduced) {
      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        phase = (phase + dt * FLIP_SPEED_BLADES_PER_SEC) % BLADE_COUNT
        draw()
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }

    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer?.disconnect()
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-y-0 left-0 z-0 hidden overflow-hidden md:block"
      style={{
        width: 'var(--auth-split, 50%)',
        background: '#181818'
      }}
    >
      <div className="h-full w-full py-6">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import yunamanBannerSrc from '@/assets/yunaman-banner-logo.png'

/*
 * 云阿蛮顶部竹节量化线场互动横幅（同源于 "Identity, in lines." 算法规范）
 * ------------------------------------------------------------------
 * 1. 仅采样一次：在脱离 DOM 的 120×60（5× 超采样 = 600×300）临时 Canvas 上渲染云阿蛮 Logo，
 *    按 Rec. 709 计算相对绿底（#006444）的净亮度，保存只读 Float32Array 后立即归零释放临时画布。
 * 2. 比例恒定与全宽竹林场：横幅全宽铺设 180 列 × 30 段竹节竖线，Logo 居中严格保持 540:223 原始比例
 *    （约占中间 60 列 × 30 段，绝不随屏幕宽窄拉伸变形），两侧自然延展为微光竹丝底场。
 * 3. 四档量化：阈值 0.12 / 0.42 / 0.89，线宽 0.38 / 1.12 / 2.28 / 3.80，
 *    透明度 0.15 / 0.64 / 0.93 / 1.0，平头线帽，按档位分组每帧仅 4 次 stroke()。
 * 4. 可复现流动噪声：xorshift32 (seed 7319) 128×128 格点表，平滑双线性插值缓慢下流。
 * 5. 阻尼弹簧与确定性检测框：指针/触控径向散开复位（刚度 145、阻尼 19），积分图 7×7 窗口 NMS 追踪。
 */

const LOGO_ASPECT = 540 / 223
const SRC_COLS = 120
const SRC_ROWS = 60
const SUPERSAMPLE = 5

const FIELD_COLS = 180
const FIELD_ROWS = 60
const FIELD_SEGS = FIELD_ROWS / 2 // 严格每列 30 段竹节竖线
const BRAND_SEED = 19

const THRESHOLDS = [0.12, 0.42, 0.89] as const
const WEIGHTS = [0.38, 1.12, 2.28, 3.8] as const
const ALPHAS = [0.15, 0.64, 0.93, 1] as const

/* ---------------- 共享 128×128 xorshift (seed 7319) 噪声表 ---------------- */
const NOISE_SIZE = 128
const NOISE_MASK = NOISE_SIZE - 1
const noiseGrid = (() => {
  const table = new Float32Array(NOISE_SIZE * NOISE_SIZE)
  let state = 7319
  for (let i = 0; i < table.length; i += 1) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    table[i] = ((state >>> 0) / 4294967295) * 2 - 1
  }
  return table
})()

function sampleValueNoise(x: number, y: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const tx = x - xi
  const ty = y - yi
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)

  const x0 = xi & NOISE_MASK
  const x1 = (xi + 1) & NOISE_MASK
  const y0 = (yi & NOISE_MASK) * NOISE_SIZE
  const y1 = ((yi + 1) & NOISE_MASK) * NOISE_SIZE

  const n00 = noiseGrid[y0 + x0]
  const n10 = noiseGrid[y0 + x1]
  const n01 = noiseGrid[y1 + x0]
  const n11 = noiseGrid[y1 + x1]

  const nx0 = n00 + (n10 - n00) * sx
  const nx1 = n01 + (n11 - n01) * sx
  return nx0 + (nx1 - nx0) * sy
}

/* ---------------- 全局只采样一次云阿蛮 Logo 亮度表 ---------------- */
let cachedLogoField: Float32Array | null = null
let samplingPromise: Promise<Float32Array> | null = null

function loadLogoFieldOnce(): Promise<Float32Array> {
  if (cachedLogoField) return Promise.resolve(cachedLogoField)
  if (samplingPromise) return samplingPromise

  samplingPromise = new Promise<Float32Array>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      try {
        const offW = SRC_COLS * SUPERSAMPLE
        const offH = SRC_ROWS * SUPERSAMPLE
        const tempCanvas = document.createElement('canvas')
        tempCanvas.width = offW
        tempCanvas.height = offH
        const ctx = tempCanvas.getContext('2d')
        if (!ctx) {
          tempCanvas.width = 0
          tempCanvas.height = 0
          reject(new Error('Canvas 2D unavailable'))
          return
        }

        /* 用原图左上角精确绿底铺满，再将原图等比居中绘制 */
        ctx.drawImage(img, 0, 0, 1, 1, 0, 0, offW, offH)
        const scale = Math.min(
          (offW * 0.98) / img.naturalWidth,
          (offH * 0.98) / img.naturalHeight
        )
        const drawW = img.naturalWidth * scale
        const drawH = img.naturalHeight * scale
        ctx.drawImage(img, (offW - drawW) * 0.5, (offH - drawH) * 0.5, drawW, drawH)

        /* 只读取一次像素数据（Rec. 709 相对绿底归一化） */
        const pixels = ctx.getImageData(0, 0, offW, offH).data
        const bgLum =
          (0.2126 * pixels[0] + 0.7152 * pixels[1] + 0.0722 * pixels[2]) / 255
        const denom = Math.max(0.05, 1 - bgLum)

        const field = new Float32Array(SRC_COLS * SRC_ROWS)
        const invSamples = 1 / (SUPERSAMPLE * SUPERSAMPLE)

        for (let gy = 0; gy < SRC_ROWS; gy += 1) {
          for (let gx = 0; gx < SRC_COLS; gx += 1) {
            let sum = 0
            const startY = gy * SUPERSAMPLE
            const startX = gx * SUPERSAMPLE
            for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
              const rowOffset = ((startY + sy) * offW + startX) * 4
              for (let sx = 0; sx < SUPERSAMPLE; sx += 1) {
                const idx = rowOffset + sx * 4
                const lum =
                  (0.2126 * pixels[idx] +
                    0.7152 * pixels[idx + 1] +
                    0.0722 * pixels[idx + 2]) /
                  255
                sum += Math.max(0, Math.min(1, (lum - bgLum) / denom))
              }
            }
            field[gy * SRC_COLS + gx] = sum * invSamples
          }
        }

        /* 立即清空释放脱离 DOM 的临时画布 */
        tempCanvas.width = 0
        tempCanvas.height = 0
        cachedLogoField = field
        resolve(field)
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Sample failed'))
      }
    }
    img.onerror = () => reject(new Error('Logo load failed'))
    img.src = yunamanBannerSrc
  })

  return samplingPromise
}

function sampleLogoBilinear(field: Float32Array, u: number, v: number): number {
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0
  const fx = u * (SRC_COLS - 1)
  const fy = v * (SRC_ROWS - 1)
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(SRC_COLS - 1, x0 + 1)
  const y1 = Math.min(SRC_ROWS - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0

  const v00 = field[y0 * SRC_COLS + x0]
  const v10 = field[y0 * SRC_COLS + x1]
  const v01 = field[y1 * SRC_COLS + x0]
  const v11 = field[y1 * SRC_COLS + x1]

  const top = v00 + (v10 - v00) * tx
  const bot = v01 + (v11 - v01) * tx
  return top + (bot - top) * ty
}

/* 使用已存亮度表绘制左上角微型线条小标（不使用图片或 SVG） */
function drawMiniMarkFromField(
  canvas: HTMLCanvasElement,
  field: Float32Array,
  strokeColor: string
): void {
  const dpr = Math.max(1, window.devicePixelRatio || 1)
  const cssSize = 22
  canvas.width = Math.round(cssSize * dpr)
  canvas.height = Math.round(cssSize * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssSize, cssSize)
  ctx.strokeStyle = strokeColor
  ctx.lineCap = 'butt'

  const miniCols = 11
  const miniSegs = 7
  const srcColSpan = Math.floor(SRC_COLS * 0.34)
  const pad = 3
  const w = cssSize - pad * 2
  const h = cssSize - pad * 2

  ctx.beginPath()
  ctx.lineWidth = 1.15
  for (let mc = 0; mc < miniCols; mc += 1) {
    const sc = Math.min(SRC_COLS - 1, Math.floor(((mc + 0.5) / miniCols) * srcColSpan))
    const x = pad + ((mc + 0.5) / miniCols) * w
    for (let ms = 0; ms < miniSegs; ms += 1) {
      const sr = Math.min(SRC_ROWS - 2, Math.floor((ms / miniSegs) * (SRC_ROWS - 1)))
      const val = (field[sr * SRC_COLS + sc] + field[(sr + 1) * SRC_COLS + sc]) * 0.5
      if (val > 0.25) {
        ctx.moveTo(x, pad + (ms / miniSegs) * h + 0.3)
        ctx.lineTo(x, pad + ((ms + 1) / miniSegs) * h - 0.3)
      }
    }
  }
  ctx.stroke()
}

interface DetectionSlot {
  active: boolean
  targetX: number
  targetY: number
  targetW: number
  targetH: number
  x: number
  y: number
  vx: number
  vy: number
  alpha: number
  fadingOut: boolean
  pendingTarget: { x: number; y: number; w: number; h: number } | null
}

function createEmptySlot(): DetectionSlot {
  return {
    active: false,
    targetX: 0,
    targetY: 0,
    targetW: 9,
    targetH: 9,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    alpha: 0,
    fadingOut: false,
    pendingTarget: null
  }
}

export interface YunamanLineBannerProps {
  deptName?: string
}

export default function YunamanLineBanner({ deptName }: YunamanLineBannerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const [supported, setSupported] = useState(true)
  const [motionEnabled, setMotionEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  const [statusLabel, setStatusLabel] = useState('FIELD READY')

  const motionRef = useRef(motionEnabled)
  motionRef.current = motionEnabled
  const refreshLoopRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const probe = document.createElement('canvas')
    if (!probe.getContext('2d') || typeof Path2D === 'undefined') {
      setSupported(false)
      return
    }

    const stageEl = stageRef.current
    const canvasEl = canvasRef.current
    if (!stageEl || !canvasEl) return

    let disposed = false
    let logoField: Float32Array | null = null

    const totalSegs = FIELD_COLS * FIELD_SEGS
    const offX = new Float32Array(totalSegs)
    const offY = new Float32Array(totalSegs)
    const velX = new Float32Array(totalSegs)
    const velY = new Float32Array(totalSegs)
    const curBri = new Float32Array(totalSegs)

    const liveGrid = new Float32Array(FIELD_COLS * FIELD_ROWS)
    const integral = new Float32Array((FIELD_COLS + 1) * (FIELD_ROWS + 1))
    const slots: DetectionSlot[] = [createEmptySlot(), createEmptySlot(), createEmptySlot()]

    let cssW = 0
    let cssH = 0
    let cachedDpr = 0
    let bgColor = '#006444'
    let lineColor = '#F5FBF8'
    let detectColor = '#7EF7D4'

    let pointerInside = false
    let keyboardFocused = false
    let pendingClientX = 0
    let pendingClientY = 0
    let hasPendingPointer = false
    let pointerX = 0
    let pointerY = 0
    let lastPulseX = -9999
    let lastPulseY = -9999
    let pulse = 0

    let inView = true
    let pageVisible = !document.hidden
    let rafId = 0
    let elapsedSec = 0
    let lastTimeMs = 0
    let lastScanMs = -1000
    let currentStatus = 'FIELD READY'

    function updateStatus(next: string): void {
      if (currentStatus !== next) {
        currentStatus = next
        setStatusLabel(next)
      }
    }

    function refreshThemeColors(): void {
      if (!stageEl) return
      const styles = getComputedStyle(stageEl)
      const bg = styles.getPropertyValue('--yunaman-bg').trim()
      const ln = styles.getPropertyValue('--yunaman-line').trim()
      const dt = styles.getPropertyValue('--yunaman-detect').trim()
      if (bg) bgColor = bg
      if (ln) lineColor = ln
      if (dt) detectColor = dt
    }

    function syncCanvasBacking(): boolean {
      if (!canvasEl) return false
      const rect = canvasEl.getBoundingClientRect()
      const nextW = Math.max(1, Math.round(rect.width))
      const nextH = Math.max(1, Math.round(rect.height))
      const nextDpr = Math.max(1, window.devicePixelRatio || 1)
      if (nextW === cssW && nextH === cssH && nextDpr === cachedDpr) {
        return false
      }
      cssW = nextW
      cssH = nextH
      cachedDpr = nextDpr
      canvasEl.width = Math.round(cssW * cachedDpr)
      canvasEl.height = Math.round(cssH * cachedDpr)
      refreshThemeColors()
      if (miniCanvasRef.current && logoField) {
        drawMiniMarkFromField(miniCanvasRef.current, logoField, lineColor)
      }
      return true
    }

    function getDrawBounds() {
      const padX = Math.max(20, Math.round(cssW * 0.045))
      const padTop = 6
      const padBottom = 6
      const drawW = Math.max(120, cssW - padX * 2)
      const drawH = Math.max(60, cssH - padTop - padBottom)
      const cellW = drawW / FIELD_COLS
      const cellH = drawH / FIELD_ROWS

      /* 首页横幅适度放大并垂直居中「云阿蛮」Logo 区域（窄屏等比缩放，确保两侧留白） */
      const idealLogoW = drawH * LOGO_ASPECT * 1.18
      const maxLogoW = drawW * 0.78
      const logoW = Math.min(maxLogoW, idealLogoW)
      const ratioScale = idealLogoW > 0 ? logoW / idealLogoW : 1
      const logoH = drawH * 0.92 * ratioScale
      const logoLeft = padX + (drawW - logoW) * 0.5
      const logoTop = padTop + (drawH - logoH) * 0.5

      return {
        left: padX,
        top: padTop,
        drawW,
        drawH,
        cellW,
        cellH,
        logoLeft,
        logoTop,
        logoW,
        logoH
      }
    }

    function runDeterministicScan(instantSnap: boolean): void {
      if (!logoField) return
      const bounds = getDrawBounds()
      liveGrid.fill(0)

      for (let c = 0; c < FIELD_COLS; c += 1) {
        const baseX = bounds.left + (c + 0.5) * bounds.cellW
        for (let s = 0; s < FIELD_SEGS; s += 1) {
          const idx = c * FIELD_SEGS + s
          const b = curBri[idx]
          if (b < THRESHOLDS[0]) continue

          const dispX = baseX + offX[idx]
          const dispY = bounds.top + (s * 2 + 1) * bounds.cellH + offY[idx]
          const gx = (dispX - bounds.left) / bounds.cellW - 0.5
          const gyTop = (dispY - bounds.top) / bounds.cellH - 0.5

          const c0 = Math.floor(gx)
          const wx1 = gx - c0
          const wx0 = 1 - wx1

          for (let rowOff = 0; rowOff < 2; rowOff += 1) {
            const ry = Math.round(gyTop + rowOff)
            if (ry < 0 || ry >= FIELD_ROWS) continue
            if (c0 >= 0 && c0 < FIELD_COLS) {
              liveGrid[ry * FIELD_COLS + c0] += b * wx0
            }
            if (c0 + 1 >= 0 && c0 + 1 < FIELD_COLS) {
              liveGrid[ry * FIELD_COLS + c0 + 1] += b * wx1
            }
          }
        }
      }

      const stride = FIELD_COLS + 1
      integral.fill(0)
      for (let r = 1; r <= FIELD_ROWS; r += 1) {
        let rowSum = 0
        const srcRow = (r - 1) * FIELD_COLS
        const dstRow = r * stride
        const prevRow = (r - 1) * stride
        for (let c = 1; c <= FIELD_COLS; c += 1) {
          rowSum += liveGrid[srcRow + (c - 1)]
          integral[dstRow + c] = integral[prevRow + c] + rowSum
        }
      }

      const win = 7
      const invArea = 1 / (win * win)
      const candidates: Array<{ cx: number; cy: number; gx: number; gy: number; score: number }> = []
      let maxRaw = 0

      for (let r = 0; r <= FIELD_ROWS - win; r += 1) {
        const r0 = r * stride
        const r1 = (r + win) * stride
        for (let c = 0; c <= FIELD_COLS - win; c += 1) {
          const sum =
            integral[r1 + c + win] - integral[r0 + c + win] - integral[r1 + c] + integral[r0 + c]
          const avg = sum * invArea
          if (avg > maxRaw) maxRaw = avg
          if (avg >= 0.04) {
            candidates.push({ gx: c, gy: r, cx: c + 3.5, cy: r + 3.5, score: avg })
          }
        }
      }

      if (maxRaw < 0.04) {
        for (const slot of slots) slot.fadingOut = true
        return
      }

      const minKeep = maxRaw * 0.48
      const activePrev = slots.filter((s) => s.active && !s.fadingOut)
      const filtered = candidates
        .filter((item) => item.score >= minKeep)
        .map((item) => {
          let bonus = 0
          for (const prev of activePrev) {
            const dx = item.cx - (prev.targetX + prev.targetW * 0.5)
            const dy = item.cy - (prev.targetY + prev.targetH * 0.5)
            const b = 0.025 * Math.exp(-(dx * dx + dy * dy) / 128)
            if (b > bonus) bonus = b
          }
          return { ...item, rankScore: item.score + bonus }
        })
        .sort((a, b) => b.rankScore - a.rankScore)

      function selectWithNms(minDist: number) {
        const picked: typeof filtered = []
        const minSq = minDist * minDist
        for (const cand of filtered) {
          let tooClose = false
          for (const p of picked) {
            const dx = cand.cx - p.cx
            const dy = cand.cy - p.cy
            if (dx * dx + dy * dy < minSq) {
              tooClose = true
              break
            }
          }
          if (!tooClose) {
            picked.push(cand)
            if (picked.length === 3) break
          }
        }
        return picked
      }

      let picked = selectWithNms(16)
      if (picked.length < 2) picked = selectWithNms(12)

      const targets = picked.map((p) => {
        const x0 = Math.max(0, p.gx - 1)
        const y0 = Math.max(0, p.gy - 1)
        const x1 = Math.min(FIELD_COLS, p.gx + win + 1)
        const y1 = Math.min(FIELD_ROWS, p.gy + win + 1)
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
      })

      const usedTargets = new Set<number>()
      const matchedSlots = new Set<number>()

      for (let si = 0; si < slots.length; si += 1) {
        const slot = slots[si]
        if (!slot.active) continue
        let bestIdx = -1
        let bestDistSq = 12 * 12
        for (let ti = 0; ti < targets.length; ti += 1) {
          if (usedTargets.has(ti)) continue
          const dx = targets[ti].x - slot.targetX
          const dy = targets[ti].y - slot.targetY
          const dSq = dx * dx + dy * dy
          if (dSq <= bestDistSq) {
            bestDistSq = dSq
            bestIdx = ti
          }
        }
        if (bestIdx >= 0) {
          usedTargets.add(bestIdx)
          matchedSlots.add(si)
          const t = targets[bestIdx]
          slot.targetX = t.x
          slot.targetY = t.y
          slot.targetW = t.w
          slot.targetH = t.h
          slot.fadingOut = false
          slot.pendingTarget = null
          if (instantSnap) {
            slot.x = t.x
            slot.y = t.y
            slot.vx = 0
            slot.vy = 0
            slot.alpha = 1
          }
        }
      }

      const remaining = targets.filter((_, idx) => !usedTargets.has(idx))
      let remCursor = 0

      for (let si = 0; si < slots.length; si += 1) {
        if (matchedSlots.has(si)) continue
        const slot = slots[si]
        const nextT = remaining[remCursor]
        if (nextT) {
          remCursor += 1
          if (!slot.active || slot.alpha < 0.04 || instantSnap) {
            slot.active = true
            slot.targetX = nextT.x
            slot.targetY = nextT.y
            slot.targetW = nextT.w
            slot.targetH = nextT.h
            slot.x = nextT.x
            slot.y = nextT.y
            slot.vx = 0
            slot.vy = 0
            slot.fadingOut = false
            slot.pendingTarget = null
            slot.alpha = instantSnap ? 1 : slot.alpha
          } else {
            slot.fadingOut = true
            slot.pendingTarget = nextT
          }
        } else if (slot.active) {
          slot.fadingOut = true
          slot.pendingTarget = null
          if (instantSnap) {
            slot.active = false
            slot.alpha = 0
          }
        }
      }
    }

    function stepAndRender(nowMs: number, isStaticFrame = false): void {
      if (!canvasEl || !logoField) return
      syncCanvasBacking()
      const ctx = canvasEl.getContext('2d')
      if (!ctx) return

      const rawDt = lastTimeMs > 0 ? Math.max(0, (nowMs - lastTimeMs) / 1000) : 0
      lastTimeMs = nowMs
      const dt = isStaticFrame ? 0 : Math.min(1 / 30, rawDt)
      if (!isStaticFrame && motionRef.current) {
        elapsedSec += dt
      }

      const bounds = getDrawBounds()

      if (hasPendingPointer) {
        hasPendingPointer = false
        const rect = canvasEl.getBoundingClientRect()
        pointerX = pendingClientX - rect.left
        pointerY = pendingClientY - rect.top
        const movedSq =
          (pointerX - lastPulseX) * (pointerX - lastPulseX) +
          (pointerY - lastPulseY) * (pointerY - lastPulseY)
        if (movedSq > 1.5 * 1.5) {
          pulse = 1
          lastPulseX = pointerX
          lastPulseY = pointerY
        }
      }

      /* 作用半径严格等于 Logo 绘制区域宽度的四分之一 */
      const radius = bounds.logoW * 0.25
      const springK = 145
      const springD = 19

      ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0)
      ctx.fillStyle = bgColor
      ctx.fillRect(0, 0, cssW, cssH)

      const tierCoords: [number[], number[], number[], number[]] = [[], [], [], []]
      const segHalfH = Math.max(1, bounds.cellH - 0.35)

      for (let c = 0; c < FIELD_COLS; c += 1) {
        const gx = bounds.left + (c + 0.5) * bounds.cellW
        const u = (gx - bounds.logoLeft) / bounds.logoW
        const nx = c * 0.15 + BRAND_SEED

        for (let s = 0; s < FIELD_SEGS; s += 1) {
          const idx = c * FIELD_SEGS + s
          const r0 = s * 2
          const yRow0 = bounds.top + (r0 + 0.5) * bounds.cellH
          const yRow1 = bounds.top + (r0 + 1.5) * bounds.cellH
          const v0 = (yRow0 - bounds.logoTop) / bounds.logoH
          const v1 = (yRow1 - bounds.logoTop) / bounds.logoH

          const baseLum =
            u >= 0 && u <= 1
              ? (sampleLogoBilinear(logoField, u, v0) + sampleLogoBilinear(logoField, u, v1)) * 0.5
              : 0

          const ny = s * 0.16 - elapsedSec * 0.17
          const n = sampleValueNoise(nx, ny)
          const adj = baseLum * 0.94 + n * 0.12 * (0.25 + baseLum * 0.75)
          curBri[idx] = adj

          const gy = bounds.top + (r0 + 1) * bounds.cellH

          if (!isStaticFrame && motionRef.current && dt > 0) {
            let targetDx = 0
            let targetDy = 0
            if (pointerInside && pulse > 0.002) {
              const rx = gx - pointerX
              const ry = gy - pointerY
              const dist = Math.hypot(rx, ry)
              if (dist < radius && dist > 0.0001) {
                const inf = Math.max(0, 1 - dist / radius)
                const push = inf * inf * pulse * 25
                targetDx = (rx / dist) * push
                targetDy = (ry / dist) * push * 0.58
              }
            }
            const ax = (targetDx - offX[idx]) * springK - velX[idx] * springD
            const ay = (targetDy - offY[idx]) * springK - velY[idx] * springD
            velX[idx] += ax * dt
            velY[idx] += ay * dt
            offX[idx] += velX[idx] * dt
            offY[idx] += velY[idx] * dt
          } else if (!motionRef.current) {
            offX[idx] = 0
            offY[idx] = 0
            velX[idx] = 0
            velY[idx] = 0
          }

          let tier = 0
          if (adj >= THRESHOLDS[2]) tier = 3
          else if (adj >= THRESHOLDS[1]) tier = 2
          else if (adj >= THRESHOLDS[0]) tier = 1

          const drawX = gx + offX[idx]
          const drawY = gy + offY[idx]
          tierCoords[tier].push(drawX, drawY - segHalfH, drawX, drawY + segHalfH)
        }
      }

      if (!isStaticFrame && dt > 0) {
        pulse *= Math.exp(-dt * 5.5)
      }

      const weightScale = bounds.cellW / 5.25
      ctx.strokeStyle = lineColor
      ctx.lineCap = 'butt'

      for (let t = 0; t < 4; t += 1) {
        const coords = tierCoords[t]
        if (coords.length === 0) continue
        ctx.globalAlpha = ALPHAS[t]
        ctx.lineWidth = WEIGHTS[t] * weightScale
        ctx.beginPath()
        for (let i = 0; i < coords.length; i += 4) {
          ctx.moveTo(coords[i], coords[i + 1])
          ctx.lineTo(coords[i + 2], coords[i + 3])
        }
        ctx.stroke()
      }
      ctx.globalAlpha = 1

      const overlayWanted = pointerInside || keyboardFocused
      updateStatus(
        !motionRef.current
          ? 'STATIC FRAME'
          : overlayWanted
            ? 'TRACKING FIELD'
            : 'IDLE FLOW'
      )

      if (overlayWanted && (nowMs - lastScanMs >= 100 || isStaticFrame)) {
        lastScanMs = nowMs
        runDeterministicScan(!motionRef.current || isStaticFrame)
      } else if (!overlayWanted) {
        for (const slot of slots) {
          if (slot.active) {
            slot.fadingOut = true
            slot.pendingTarget = null
            if (!motionRef.current || isStaticFrame) {
              slot.active = false
              slot.alpha = 0
            }
          }
        }
      }

      if (!isStaticFrame && motionRef.current && dt > 0) {
        const subSteps = Math.max(1, Math.ceil(dt / (1 / 120)))
        const subDt = dt / subSteps
        const alphaLerp = 1 - Math.exp(-dt * 16)

        for (const slot of slots) {
          if (!slot.active) continue
          for (let step = 0; step < subSteps; step += 1) {
            const ax = (slot.targetX - slot.x) * 144 - slot.vx * 24
            const ay = (slot.targetY - slot.y) * 144 - slot.vy * 24
            slot.vx += ax * subDt
            slot.vy += ay * subDt
            slot.x += slot.vx * subDt
            slot.y += slot.vy * subDt
          }
          if (Math.abs(slot.targetX - slot.x) < 0.005 && Math.abs(slot.vx) < 0.01) {
            slot.x = slot.targetX
            slot.vx = 0
          }
          if (Math.abs(slot.targetY - slot.y) < 0.005 && Math.abs(slot.vy) < 0.01) {
            slot.y = slot.targetY
            slot.vy = 0
          }

          if (slot.fadingOut) {
            slot.alpha += (0 - slot.alpha) * alphaLerp
            if (slot.alpha < 0.04) {
              if (slot.pendingTarget) {
                const pt = slot.pendingTarget
                slot.targetX = pt.x
                slot.targetY = pt.y
                slot.targetW = pt.w
                slot.targetH = pt.h
                slot.x = pt.x
                slot.y = pt.y
                slot.vx = 0
                slot.vy = 0
                slot.pendingTarget = null
                slot.fadingOut = false
              } else {
                slot.alpha = 0
                slot.active = false
              }
            }
          } else {
            slot.alpha += (1 - slot.alpha) * alphaLerp
          }
        }
      }

      const visibleSlots = slots.filter((s) => s.active && s.alpha >= 0.02)
      if (visibleSlots.length > 1) {
        ctx.strokeStyle = detectColor
        ctx.lineWidth = 1
        for (let i = 0; i < visibleSlots.length - 1; i += 1) {
          const a = visibleSlots[i]
          const b = visibleSlots[i + 1]
          const linkAlpha = Math.min(a.alpha, b.alpha) * 0.55
          if (linkAlpha <= 0.02) continue
          const ax = bounds.left + (a.x + a.targetW * 0.5) * bounds.cellW
          const ay = bounds.top + (a.y + a.targetH * 0.5) * bounds.cellH
          const bx = bounds.left + (b.x + b.targetW * 0.5) * bounds.cellW
          const by = bounds.top + (b.y + b.targetH * 0.5) * bounds.cellH
          ctx.globalAlpha = linkAlpha
          ctx.beginPath()
          ctx.moveTo(ax, ay)
          ctx.lineTo(bx, by)
          ctx.stroke()
        }
      }

      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace'
      for (const slot of visibleSlots) {
        const bx = bounds.left + slot.x * bounds.cellW
        const by = bounds.top + slot.y * bounds.cellH
        const bw = slot.targetW * bounds.cellW
        const bh = slot.targetH * bounds.cellH

        ctx.globalAlpha = slot.alpha * 0.12
        ctx.fillStyle = detectColor
        ctx.fillRect(bx, by, bw, bh)

        ctx.globalAlpha = slot.alpha * 0.65
        ctx.strokeStyle = detectColor
        ctx.lineWidth = 1
        ctx.strokeRect(bx, by, bw, bh)

        const corner = Math.min(7, bw * 0.25, bh * 0.25)
        ctx.globalAlpha = slot.alpha
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.moveTo(bx, by + corner)
        ctx.lineTo(bx, by)
        ctx.lineTo(bx + corner, by)
        ctx.moveTo(bx + bw - corner, by)
        ctx.lineTo(bx + bw, by)
        ctx.lineTo(bx + bw, by + corner)
        ctx.moveTo(bx, by + bh - corner)
        ctx.lineTo(bx, by + bh)
        ctx.lineTo(bx + corner, by + bh)
        ctx.moveTo(bx + bw - corner, by + bh)
        ctx.lineTo(bx + bw, by + bh)
        ctx.lineTo(bx + bw, by + bh - corner)
        ctx.stroke()

        const settled = slot.x === slot.targetX && slot.y === slot.targetY
        const labelX = settled ? String(slot.targetX) : slot.x.toFixed(1)
        const labelY = settled ? String(slot.targetY) : slot.y.toFixed(1)
        ctx.fillStyle = detectColor
        ctx.fillText(`[${labelX},${labelY}]`, bx + 2, Math.max(28, by - 4))
      }
      ctx.globalAlpha = 1
    }

    function shouldAnimateContinuously(): boolean {
      return Boolean(logoField && motionRef.current && inView && pageVisible && !disposed)
    }

    function stopLoop(): void {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    function tick(now: number): void {
      rafId = 0
      if (!shouldAnimateContinuously()) return
      stepAndRender(now, false)
      rafId = requestAnimationFrame(tick)
    }

    function ensureRunningOrStatic(): void {
      if (!logoField || disposed) return
      if (shouldAnimateContinuously()) {
        if (!rafId) {
          lastTimeMs = performance.now()
          rafId = requestAnimationFrame(tick)
        }
      } else {
        stopLoop()
        lastTimeMs = performance.now()
        stepAndRender(lastTimeMs, true)
      }
    }

    refreshLoopRef.current = ensureRunningOrStatic

    const ro = new ResizeObserver(() => {
      if (!logoField || disposed) return
      syncCanvasBacking()
      if (!shouldAnimateContinuously()) {
        stepAndRender(performance.now(), true)
      }
    })
    ro.observe(canvasEl)

    let dprMedia: MediaQueryList | null = null
    const bindDprWatcher = () => {
      if (dprMedia) dprMedia.removeEventListener('change', onDprChange)
      dprMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      dprMedia.addEventListener('change', onDprChange)
    }
    function onDprChange(): void {
      bindDprWatcher()
      if (!logoField || disposed) return
      syncCanvasBacking()
      if (!shouldAnimateContinuously()) {
        stepAndRender(performance.now(), true)
      }
    }
    bindDprWatcher()

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        inView = entry.isIntersecting
        lastTimeMs = 0
        ensureRunningOrStatic()
      },
      { threshold: 0.05 }
    )
    io.observe(stageEl)

    const onVisibility = () => {
      pageVisible = !document.hidden
      lastTimeMs = 0
      ensureRunningOrStatic()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const onPointerEnter = (e: PointerEvent) => {
      pointerInside = true
      pendingClientX = e.clientX
      pendingClientY = e.clientY
      hasPendingPointer = true
      pulse = 1
      ensureRunningOrStatic()
    }
    const onPointerMove = (e: PointerEvent) => {
      pointerInside = true
      pendingClientX = e.clientX
      pendingClientY = e.clientY
      hasPendingPointer = true
      if (!shouldAnimateContinuously() && logoField) {
        stepAndRender(performance.now(), true)
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      pointerInside = true
      pendingClientX = e.clientX
      pendingClientY = e.clientY
      hasPendingPointer = true
      pulse = 1
      ensureRunningOrStatic()
    }
    const onPointerLeave = () => {
      pointerInside = false
      if (!shouldAnimateContinuously() && logoField) {
        stepAndRender(performance.now(), true)
      }
    }
    const onFocus = () => {
      keyboardFocused = true
      ensureRunningOrStatic()
    }
    const onBlur = () => {
      keyboardFocused = false
      ensureRunningOrStatic()
    }

    stageEl.addEventListener('pointerenter', onPointerEnter)
    stageEl.addEventListener('pointermove', onPointerMove)
    stageEl.addEventListener('pointerdown', onPointerDown)
    stageEl.addEventListener('pointerleave', onPointerLeave)
    stageEl.addEventListener('focus', onFocus)
    stageEl.addEventListener('blur', onBlur)

    void loadLogoFieldOnce()
      .then((loaded) => {
        if (disposed) return
        logoField = loaded
        syncCanvasBacking()
        if (miniCanvasRef.current) {
          drawMiniMarkFromField(miniCanvasRef.current, loaded, lineColor)
        }
        ensureRunningOrStatic()
      })
      .catch(() => {
        if (!disposed) setSupported(false)
      })

    return () => {
      disposed = true
      refreshLoopRef.current = null
      stopLoop()
      ro.disconnect()
      io.disconnect()
      if (dprMedia) dprMedia.removeEventListener('change', onDprChange)
      document.removeEventListener('visibilitychange', onVisibility)
      stageEl.removeEventListener('pointerenter', onPointerEnter)
      stageEl.removeEventListener('pointermove', onPointerMove)
      stageEl.removeEventListener('pointerdown', onPointerDown)
      stageEl.removeEventListener('pointerleave', onPointerLeave)
      stageEl.removeEventListener('focus', onFocus)
      stageEl.removeEventListener('blur', onBlur)
    }
  }, [])

  useEffect(() => {
    refreshLoopRef.current?.()
  }, [motionEnabled])

  return (
    <section
      ref={stageRef}
      tabIndex={0}
      aria-label={`云阿蛮品牌互动线场横幅${deptName ? ` · ${deptName}` : ''}`}
      className="ym-line-stage"
    >
      <div className="ym-line-card">
        {supported ? (
          <>
            <div className="ym-line-hud-top">
              <div className="ym-line-brand">
                <canvas
                  ref={miniCanvasRef}
                  className="ym-line-mini-canvas"
                  aria-hidden="true"
                />
                <b>云阿蛮 · YUN A MAN</b>
                {deptName ? (
                  <span className="ym-line-dept-tag">{deptName}</span>
                ) : null}
              </div>

              <div className="ym-line-controls">
                <span className="ym-line-status">{statusLabel}</span>
                <button
                  type="button"
                  className="ym-line-motion-btn"
                  aria-pressed={motionEnabled}
                  onClick={(e) => {
                    e.stopPropagation()
                    setMotionEnabled((prev) => !prev)
                  }}
                >
                  {motionEnabled ? '动效：开启' : '动效：静止'}
                </button>
              </div>
            </div>

            <canvas ref={canvasRef} className="ym-line-canvas" aria-hidden="true" />

            <div className="ym-line-hud-bottom" aria-hidden="true">
              <span>云南生烫牛肉米线 · 只做云南好米线</span>
              <span>One mark · A field of light · Four line weights</span>
            </div>
          </>
        ) : (
          <div className="ym-line-fallback">当前浏览器暂不支持 Canvas 2D 线场渲染</div>
        )}
      </div>
    </section>
  )
}

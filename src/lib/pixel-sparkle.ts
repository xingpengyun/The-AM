export interface SparkleCell {
  /** 像素格左上角 X（CSS 像素） */
  x: number
  /** 像素格左上角 Y（CSS 像素） */
  y: number
  /** 沿路径归一化位置 0..1 */
  t: number
  /** 距中心线的网格层距（0 = 贴线，1/2 = 向外散开） */
  layer: number
  /** 固定伪随机值 0..1 */
  seed: number
}

const PALETTE_LIGHT = [
  '#6366f1',
  '#8b5cf6',
  '#a855f7',
  '#ec4899',
  '#f59e0b',
  '#06b6d4',
  '#db2777',
  '#3b82f6'
]

const PALETTE_DARK = [
  '#ffffff',
  '#c084fc',
  '#818cf8',
  '#f472b6',
  '#fbbf24',
  '#22d3ee',
  '#e879f9',
  '#a78bfa'
]

export function hashGrid(gx: number, gy: number): number {
  const n = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

/**
 * 在 Canvas 上绘制类似 vibrant.design 的多排微粒方阵流光。
 */
export function drawPixelSparkleWave(
  ctx: CanvasRenderingContext2D,
  cells: SparkleCell[],
  waveT: number,
  halfSpan: number,
  timeSec: number,
  isDark: boolean,
  wrapAround: boolean,
  pixelSize = 2.6
): void {
  const palette = isDark ? PALETTE_DARK : PALETTE_LIGHT

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i]!
    let dist = Math.abs(cell.t - waveT)
    if (wrapAround && dist > 0.5) {
      dist = 1 - dist
    }
    if (dist > halfSpan) continue

    const envelope = 1 - dist / halfSpan
    const smooth = envelope * envelope * (3 - 2 * envelope)

    // 越靠近中心边框越密集，外层逐步稀疏散落，形成宽带方块矩阵
    const densityGate =
      cell.layer === 0 ? 0.14 : cell.layer === 1 ? 0.36 : cell.layer === 2 ? 0.6 : 0.78
    if (cell.seed < densityGate - smooth * 0.16) continue

    const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 8.5 + cell.seed * 31.4)
    const layerFade =
      cell.layer === 0 ? 1 : cell.layer === 1 ? 0.88 : cell.layer === 2 ? 0.68 : 0.46
    const alpha = Math.min(1, smooth * twinkle * layerFade)
    if (alpha < 0.08) continue

    const colorIdx = Math.floor(((cell.seed * 17 + Math.floor(timeSec * 3.5)) % 1) * palette.length)
    const color = palette[Math.abs(colorIdx) % palette.length]!

    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = cell.layer <= 1 ? 5 : 3
    ctx.fillRect(cell.x, cell.y, pixelSize, pixelSize)
  }

  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
}

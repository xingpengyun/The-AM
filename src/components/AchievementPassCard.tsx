import { useEffect, useMemo, useRef, useState } from 'react'

export interface PassStageSpec {
  id: string
  code: string
  label: string
  roleTag: string
  serial: string
  minScore: number
  palette: [string, string, string, string] // WebGL 流金着色器色阶
  accent: string
  sealColors: [string, string, string]
}

export const PASS_STAGES: readonly PassStageSpec[] = [
  {
    id: 'stage-1',
    code: 'init',
    label: '初阶',
    roleTag: 'FOUNDATION',
    serial: '№ 0100',
    minScore: 0,
    palette: ['#0f172a', '#475569', '#94a3b8', '#f1f5f9'],
    accent: '#cbd5e1',
    sealColors: ['#94a3b8', '#f8fafc', '#64748b']
  },
  {
    id: 'stage-2',
    code: 'core',
    label: '进阶',
    roleTag: 'MEMBER',
    serial: '№ 0065',
    minScore: 120,
    palette: ['#082f49', '#0284c7', '#38bdf8', '#e0f2fe'],
    accent: '#7dd3fc',
    sealColors: ['#38bdf8', '#e0f2fe', '#818cf8']
  },
  {
    id: 'stage-3',
    code: 'pro',
    label: '精进',
    roleTag: 'EXPERT',
    serial: '№ 0035',
    minScore: 300,
    palette: ['#451a03', '#b45309', '#f59e0b', '#fef3c7'],
    accent: '#fcd34d',
    sealColors: ['#f59e0b', '#fef3c7', '#fb7185']
  },
  {
    id: 'stage-4',
    code: 'gold',
    label: '大师',
    roleTag: 'MASTER',
    serial: '№ 0012',
    minScore: 560,
    palette: ['#450a03', '#c2410c', '#facc15', '#fffde6'],
    accent: '#fde047',
    sealColors: ['#a78bfa', '#38bdf8', '#f472b6']
  },
  {
    id: 'stage-5',
    code: 'apex',
    label: '典范',
    roleTag: 'APEX',
    serial: '№ 0001',
    minScore: 900,
    palette: ['#18122b', '#a855f7', '#fde047', '#ffffff'],
    accent: '#f5e6c8',
    sealColors: ['#f5e6c8', '#c4b5fd', '#7dd3fc']
  }
]

/** 标准 Code 39 条形码编码表（真实可扫、零依赖、高密度矢量锐利呈现） */
const CODE39_MAP: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw',
  C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn',
  G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn',
  K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww',
  O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn',
  S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw',
  W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '*': 'nwnnwnwnn'
}

function Code39BarcodeSvg({ value }: { value: string }) {
  const { rects, totalWidth } = useMemo(() => {
    const clean = `*${value.toUpperCase().replace(/[^0-9A-Z-]/g, '')}*`
    const bars: Array<{ x: number; w: number }> = []
    let x = 0
    for (let c = 0; c < clean.length; c++) {
      const pattern = CODE39_MAP[clean[c]] ?? CODE39_MAP['0']
      for (let i = 0; i < pattern.length; i++) {
        const w = pattern[i] === 'w' ? 3 : 1.15
        if (i % 2 === 0) bars.push({ x, w })
        x += w
      }
      x += 1.4 // 字符间隔
    }
    return { rects: bars, totalWidth: x }
  }, [value])

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 32`}
      preserveAspectRatio="none"
      className="h-8 w-full"
      aria-label={`通行证条形码 ${value}`}
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={0} width={r.w} height={32} fill="#ffffff" fillOpacity="0.95" />
      ))}
    </svg>
  )
}

const CARD_W = 280
const CARD_H = 400
const NOTCH_Y = 306 // 票根虚线纵坐标（距卡片底部 94px）
const NOTCH_R = 9 // 左右半圆票券凹槽半径
const TICKET_CLIP_PATH = `M 18 0 H ${CARD_W - 18} A 18 18 0 0 1 ${CARD_W} 18 V ${NOTCH_Y - NOTCH_R} A ${NOTCH_R} ${NOTCH_R} 0 0 0 ${CARD_W} ${NOTCH_Y + NOTCH_R} V ${CARD_H - 18} A 18 18 0 0 1 ${CARD_W - 18} ${CARD_H} H 18 A 18 18 0 0 1 0 ${CARD_H - 18} V ${NOTCH_Y + NOTCH_R} A ${NOTCH_R} ${NOTCH_R} 0 0 0 0 ${NOTCH_Y - NOTCH_R} V 18 A 18 18 0 0 1 18 0 Z`
const TICKET_CLIP = `path('${TICKET_CLIP_PATH}')`
const IDLE_T = 0 // 静置态：右上角圆润微翘折角
const MAX_T = 1 // 最大撕开态：水平对折到卡片正中（约 50% 处，完整露出上半流光区）

/** 计算半平面 nx*x + ny*y <= c 与矩形 [0,W]×[0,H] 的交集多边形（Sutherland-Hodgman 裁剪） */
function clipRectHalfPlane(
  w: number,
  h: number,
  nx: number,
  ny: number,
  c: number
): Array<[number, number]> {
  const input: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h]
  ]
  const out: Array<[number, number]> = []
  const inside = (p: [number, number]) => nx * p[0] + ny * p[1] <= c + 1e-4

  for (let i = 0; i < input.length; i++) {
    const a = input[i]
    const b = input[(i + 1) % input.length]
    const da = nx * a[0] + ny * a[1] - c
    const db = nx * b[0] + ny * b[1] - c
    const aIn = inside(a)
    const bIn = inside(b)
    if (aIn) out.push(a)
    if (aIn !== bIn) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

function toPolygonCss(pts: Array<[number, number]>): string {
  if (pts.length < 3) return 'polygon(0 0, 0 0, 0 0)'
  return `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(', ')})`
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const n = parseInt(clean, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

// 视网膜级「金光闪闪」液态流金 + 钻闪星芒 + 倾斜高光着色器
const FRAG_SRC = `
precision highp float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_tilt;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// 璀璨十字星芒（奢侈品级钻闪光斑）
float starFlare(vec2 uv, vec2 center, float size, float twinkle) {
  vec2 d = (uv - center) / size;
  float dist = length(d);
  float core = exp(-dist * 5.2);
  float crossH = exp(-abs(d.y) * 18.0) * exp(-abs(d.x) * 2.2);
  float crossV = exp(-abs(d.x) * 18.0) * exp(-abs(d.y) * 2.2);
  float diag1 = exp(-abs(d.x + d.y) * 16.0) * exp(-abs(d.x - d.y) * 3.0) * 0.45;
  float diag2 = exp(-abs(d.x - d.y) * 16.0) * exp(-abs(d.x + d.y) * 3.0) * 0.45;
  return (core + (crossH + crossV) * 0.72 + diag1 + diag2) * twinkle;
}

// 金箔细闪微粒层（随时间与倾角闪烁）
float glitterLayer(vec2 uv, float scale, float t, vec2 tilt) {
  vec2 gv = uv * scale;
  vec2 id = floor(gv);
  vec2 f = fract(gv) - 0.5;
  float rnd = hash21(id);
  vec2 offset = (vec2(hash21(id + 13.7), hash21(id + 71.3)) - 0.5) * 0.62;
  float dist = length(f - offset);
  float phase = rnd * 6.2831 + t * (2.6 + rnd * 3.8) + dot(tilt, id * 0.14);
  float flash = pow(max(0.0, sin(phase)), 14.0);
  return smoothstep(0.18, 0.0, dist) * flash * step(0.42, rnd);
}

void main() {
  vec2 uv = v_uv;
  vec2 aspectUv = vec2(uv.x, uv.y * 1.42);
  vec2 p = (uv - 0.5) * vec2(1.7, 2.4) + u_tilt * 0.16;
  float t = u_time * 0.42;

  // 1. 液态熔金流动底纹
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.75)), fbm(p + vec2(5.2, -t * 0.6)));
  vec2 r = vec2(fbm(p + 2.2 * q + vec2(1.7, t * 0.5)), fbm(p + 2.2 * q + vec2(8.3, -t * 0.45)));
  float f = fbm(p + 1.9 * r);

  // 2. 斜向扫过的高亮金光光束
  float beamPos = fract(t * 0.22 + dot(u_tilt, vec2(0.04, -0.02)));
  float diagCoord = uv.x * 0.72 + uv.y * 0.58;
  float sweep1 = exp(-pow((diagCoord - beamPos * 1.4 + 0.15) * 5.2, 2.0));
  float sweep2 = exp(-pow((diagCoord - fract(beamPos + 0.5) * 1.4 + 0.15) * 7.5, 2.0)) * 0.65;

  // 3. 丝绸焦散脊线
  float ribbon = pow(clamp(1.0 - abs(sin((p.x * 2.4 + p.y * 1.5 + r.x * 3.6 - t * 1.3) * 1.3)), 0.0, 1.0), 2.8);

  vec3 col = mix(u_c0, u_c1, smoothstep(0.12, 0.68, f));
  col = mix(col, u_c2, smoothstep(0.24, 0.85, f * 0.85 + ribbon * 0.6 + sweep1 * 0.45));
  col += u_c3 * (ribbon * 0.58 + sweep1 * 0.62 + sweep2 * 0.45);

  // 4. 双层高密度金箔细闪（微观闪烁感）
  float g1 = glitterLayer(aspectUv + vec2(0.0, -u_time * 0.03), 18.0, u_time, u_tilt);
  float g2 = glitterLayer(aspectUv + vec2(0.17, -u_time * 0.018), 32.0, u_time * 1.25, u_tilt * 1.3);
  col += mix(u_c2, vec3(1.0, 0.98, 0.88), 0.78) * (g1 * 1.55 + g2 * 1.2);

  // 5. 5 颗流动十字钻闪星芒（肉眼可见的金光闪闪焦点）
  float stars = 0.0;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec2 sc = vec2(
      0.16 + 0.68 * fract(hash21(vec2(fi, 3.1)) + sin(u_time * (0.25 + fi * 0.05) + fi) * 0.12),
      0.18 + 0.96 * fract(hash21(vec2(fi, 7.7)) - u_time * (0.04 + fi * 0.008))
    );
    float tw = pow(0.5 + 0.5 * sin(u_time * (2.2 + fi * 0.65) + fi * 2.1 + u_tilt.x * 0.5), 3.0);
    stars += starFlare(aspectUv, sc, 0.11 + 0.04 * hash21(vec2(fi, 1.9)), tw);
  }
  col += vec3(1.0, 0.97, 0.84) * stars * 0.95;

  // 高动态柔顺映射（保留高光璀璨亮度）
  col = 1.0 - exp(-col * 1.18);
  gl_FragColor = vec4(col, 1.0);
}
`

/** 视网膜级 WebGL「金光闪闪」流金星芒画布（全局时间 + 倾角同步） */
function BokehGlowCanvas({
  palette,
  tiltX = 0,
  tiltY = 0
}: {
  palette: [string, string, string, string]
  tiltX?: number
  tiltY?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const tiltRef = useRef({ x: tiltX, y: tiltY })
  tiltRef.current = { x: tiltX, y: tiltY }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(CARD_W * dpr)
    canvas.height = Math.round(CARD_H * dpr)

    const gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'high-performance' })
    if (!gl) return

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)
      if (!sh) return null
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh)
        return null
      }
      return sh
    }

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) return

    const prog = gl.createProgram()
    if (!prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return

    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const locPos = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(locPos)
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0)

    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uTilt = gl.getUniformLocation(prog, 'u_tilt')
    const c0 = hexToRgb01(palette[0])
    const c1 = hexToRgb01(palette[1])
    const c2 = hexToRgb01(palette[2])
    const c3 = hexToRgb01(palette[3])
    gl.uniform3f(gl.getUniformLocation(prog, 'u_c0'), c0[0], c0[1], c0[2])
    gl.uniform3f(gl.getUniformLocation(prog, 'u_c1'), c1[0], c1[1], c1[2])
    gl.uniform3f(gl.getUniformLocation(prog, 'u_c2'), c2[0], c2[1], c2[2])
    gl.uniform3f(gl.getUniformLocation(prog, 'u_c3'), c3[0], c3[1], c3[2])
    gl.viewport(0, 0, canvas.width, canvas.height)

    let raf = 0
    const render = () => {
      gl.uniform1f(uTime, performance.now() * 0.001)
      gl.uniform2f(uTilt, tiltRef.current.x, tiltRef.current.y)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(raf)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [palette])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="h-full w-full object-cover"
    />
  )
}

/** 经纬线球体矢量底纹 */
function WireframeGlobeSvg() {
  const latitudes = [18, 36, 56, 78, 102, 128, 156, 186, 218, 252, 288]
  const longitudes = [-90, -68, -46, -24, -4, 18, 40, 62, 84, 106, 128]
  return (
    <svg
      viewBox="0 0 280 400"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.24]"
      fill="none"
      aria-hidden="true"
    >
      <g transform="translate(152 214) rotate(-24)">
        <circle cx="0" cy="0" r="188" stroke="#ffffff" strokeWidth="0.65" />
        {latitudes.map((ry, i) => (
          <ellipse
            key={`lat-${i}`}
            cx="0"
            cy={-188 + ry * 1.32}
            rx={Math.sqrt(Math.max(0, 188 * 188 - Math.pow(-188 + ry * 1.32, 2)))}
            ry={14 + (i % 5) * 4}
            stroke="#ffffff"
            strokeWidth="0.55"
          />
        ))}
        {longitudes.map((rx, i) => (
          <ellipse
            key={`lon-${i}`}
            cx="0"
            cy="0"
            rx={Math.max(8, Math.abs(rx) * 1.45)}
            ry="188"
            stroke="#ffffff"
            strokeWidth="0.55"
          />
        ))}
      </g>
    </svg>
  )
}

/** 镭射全息地球印章（36 齿星环 + 经纬地球） */
function HologramSeal({ colors }: { colors: [string, string, string] }) {
  const gradId = useMemo(() => `holo-${colors[0].replace('#', '')}`, [colors])
  const zigPoints = useMemo(() => {
    const pts: string[] = []
    const steps = 36
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const r = i % 2 === 0 ? 28.5 : 22.5
      pts.push(`${(32 + Math.cos(a) * r).toFixed(1)},${(32 + Math.sin(a) * r).toFixed(1)}`)
    }
    return pts.join(' ')
  }, [])
  return (
    <svg viewBox="0 0 64 64" className="h-[52px] w-[52px] shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors[0]} />
          <stop offset="50%" stopColor={colors[1]} />
          <stop offset="100%" stopColor={colors[2]} />
        </linearGradient>
      </defs>
      <circle
        cx="32"
        cy="32"
        r="30.5"
        fill={`url(#${gradId})`}
        fillOpacity="0.22"
        stroke={`url(#${gradId})`}
        strokeWidth="0.9"
      />
      <polygon
        points={zigPoints}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="0.85"
        strokeOpacity="0.85"
      />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="rgba(6,6,8,0.68)"
        stroke={`url(#${gradId})`}
        strokeWidth="0.9"
      />
      <circle cx="32" cy="32" r="14.5" fill="none" stroke="#ffffff" strokeOpacity="0.82" strokeWidth="0.85" />
      <ellipse cx="32" cy="32" rx="7.5" ry="14.5" fill="none" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="0.75" />
      <ellipse cx="32" cy="32" rx="14.5" ry="5.5" fill="none" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="0.75" />
      <line x1="17.5" y1="32" x2="46.5" y2="32" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="0.75" />
      <line x1="32" y1="17.5" x2="32" y2="46.5" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="0.75" />
    </svg>
  )
}

export interface AchievementPassCardProps {
  holderName: string
  storeName: string
  score: number
  /** 测试阶段默认全阶段解锁预览；正式上线设为 false 即按积分自动切换灰卡未解锁态 */
  previewAllUnlocked?: boolean
}

export default function AchievementPassCard({
  holderName,
  storeName,
  score,
  previewAllUnlocked = true
}: AchievementPassCardProps) {
  const [stageIdx, setStageIdx] = useState(() => {
    if (previewAllUnlocked) return 3 // 测试期默认展示「大师」金卡
    let best = 0
    for (let i = 0; i < PASS_STAGES.length; i++) {
      if (score >= PASS_STAGES[i].minScore) best = i
    }
    return best
  })
  const [progress, setProgress] = useState(IDLE_T) // 0（静置右上角圆润微翘）~ 1（水平对折撕开到黄金位置）
  const [cornerHover, setCornerHover] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [activeTilt, setActiveTilt] = useState({ rx: 0, ry: 0, ty: 0 })
  const stageRef = useRef<HTMLDivElement | null>(null)
  const dragStartRef = useRef<{ x: number; y: number; p: number } | null>(null)
  const animRafRef = useRef<number | null>(null)
  const progressRef = useRef(IDLE_T)
  progressRef.current = progress

  // 统一 60fps 物理姿态状态：指针介入平滑跟随，离开时按当前角度对齐相位无缝接续自然浮动
  const hoveringRef = useRef(false)
  const draggingRef = useRef(false)
  draggingRef.current = dragging
  const currentTiltRef = useRef({ rx: 0, ry: 0, ty: 0 })
  const pointerTiltRef = useRef({ rx: 0, ry: 0, ty: 0 })
  const phaseOffsetRef = useRef({ rx: 0, ry: 0, ty: 0 })

  const syncPhaseFromCurrent = () => {
    const sec = performance.now() * 0.001
    const cur = currentTiltRef.current
    const clampUnit = (v: number) => Math.max(-1, Math.min(1, v))
    phaseOffsetRef.current = {
      ry: Math.asin(clampUnit(cur.ry / 14)) - sec * 1.05,
      rx: Math.acos(clampUnit(cur.rx / 6.5)) - sec * 0.78,
      ty: Math.asin(clampUnit(cur.ty / 7)) - sec * 1.15
    }
  }

  useEffect(() => {
    let raf = 0
    let lastTime = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001))
      lastTime = now
      const sec = now * 0.001

      let targetRx = 0
      let targetRy = 0
      let targetTy = 0
      let smoothSpeed = 7.5

      if (draggingRef.current) {
        targetRx = 0
        targetRy = 0
        targetTy = 0
        smoothSpeed = 14
      } else if (hoveringRef.current) {
        targetRx = pointerTiltRef.current.rx
        targetRy = pointerTiltRef.current.ry
        targetTy = pointerTiltRef.current.ty
        smoothSpeed = 12
      } else {
        const ph = phaseOffsetRef.current
        targetRy = Math.sin(sec * 1.05 + ph.ry) * 14
        targetRx = Math.cos(sec * 0.78 + ph.rx) * 6.5
        targetTy = Math.sin(sec * 1.15 + ph.ty) * 7
        smoothSpeed = 6.5
      }

      const alpha = 1 - Math.exp(-dt * smoothSpeed)
      const cur = currentTiltRef.current
      const next = {
        rx: cur.rx + (targetRx - cur.rx) * alpha,
        ry: cur.ry + (targetRy - cur.ry) * alpha,
        ty: cur.ty + (targetTy - cur.ty) * alpha
      }
      currentTiltRef.current = next
      setActiveTilt(next)

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  /** 60fps 平滑物理卷回 / 展开动画（解决不同顶点数 polygon 无法 CSS 补间的问题） */
  function animateProgressTo(target: number, durationMs = 460): void {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current)
      animRafRef.current = null
    }
    const from = progressRef.current
    if (Math.abs(target - from) < 0.002) {
      setProgress(target)
      return
    }
    const startTime = performance.now()
    const step = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / durationMs)
      // 柔和阻尼曲线（easeOutQuart，起势利落、贴合前减速轻柔回卷）
      const eased = 1 - Math.pow(1 - elapsed, 4)
      const val = from + (target - from) * eased
      setProgress(val)
      if (elapsed < 1) {
        animRafRef.current = requestAnimationFrame(step)
      } else {
        animRafRef.current = null
        setProgress(target)
      }
    }
    animRafRef.current = requestAnimationFrame(step)
  }

  useEffect(() => {
    return () => {
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current)
    }
  }, [])

  const stage = PASS_STAGES[stageIdx] ?? PASS_STAGES[0]
  const isUnlocked = previewAllUnlocked || score >= stage.minScore
  const unlockGap = Math.max(0, stage.minScore - score)
  const unlockPct = stage.minScore > 0 ? Math.min(100, Math.round((score / stage.minScore) * 100)) : 100
  const isHalfOpen = isUnlocked && progress >= 0.92
  const p = !isUnlocked ? 0 : !dragging && progress === IDLE_T && cornerHover ? 0.08 : progress

  // 撕开状态下点击卡片以外的任意位置，带真实卷回动作平滑合上
  useEffect(() => {
    if (progress <= IDLE_T + 0.01) return
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const cardEl = stageRef.current
      if (cardEl && e.target instanceof Node && cardEl.contains(e.target)) return
      animateProgressTo(IDLE_T, 480)
    }
    window.addEventListener('pointerdown', handleOutsidePointerDown, true)
    return () => window.removeEventListener('pointerdown', handleOutsidePointerDown, true)
  }, [progress])

  /**
   * 任意角度连续撕纸几何：
   * - p = 0：折线倾角 α = 45°（右上角圆润微翘折角，d ≈ 20px）
   * - p → 1：折线自然旋平到 α = 0°（水平对折到卡片正中 y = 194px，与参考图 2 一致！）
   * - 背面灰胶层是整张带 rounded-[18px] 圆角的完整卡片，经跨折线精确反射后自带 18px 圆润折角，绝不出现尖锐直角！
   */
  const geom = useMemo(() => {
    const easeAngle = Math.pow(Math.max(0, 1 - p * 1.15), 1.35)
    const alphaDeg = 45 * easeAngle
    const rad = (alphaDeg * Math.PI) / 180

    // 单位法向量 n 指向「揭开（右上/上方）」侧：α=45° 时 (0.707, -0.707)，α=0° 时 (0, -1)
    const nx = Math.sin(rad)
    const ny = -Math.cos(rad)

    // 折线过点 P0（从右上角附近推进到 y ≈ 160px，翻折底边刚好停在条形码上方，完整保留底部条形码与编号）
    const distFromCorner = 20 + p * 140
    const p0x = CARD_W - nx * distFromCorner
    const p0y = 0 - ny * distFromCorner
    const c = nx * p0x + ny * p0y

    // 正面黑卡保留区域：nx*x + ny*y <= c（折线左下/下方）
    const frontPts = clipRectHalfPlane(CARD_W, CARD_H, nx, ny, c)
    // 揭开区域（同时也是背面灰胶在未反射坐标系里的裁剪区）：-nx*x - ny*y <= -c（折线右上/上方）
    const revealedPts = clipRectHalfPlane(CARD_W, CARD_H, -nx, -ny, -c)

    // 精确跨折线 2D 镜像矩阵：R(x) = x - 2*(n·x - c)*n
    const a = 1 - 2 * nx * nx
    const b = -2 * nx * ny
    const dMat = 1 - 2 * ny * ny
    const tx = 2 * c * nx
    const ty = 2 * c * ny
    const reflectMatrix = `matrix(${a.toFixed(5)}, ${b.toFixed(5)}, ${b.toFixed(5)}, ${dMat.toFixed(5)}, ${tx.toFixed(2)}, ${ty.toFixed(2)})`

    // 圆柱折痕高光渐变角度（垂直于折线，从折痕向翻折背面扩散）
    const creaseGradAngle = 180 + alphaDeg

    return {
      frontClip: toPolygonCss(frontPts),
      revealedClip: toPolygonCss(revealedPts),
      reflectMatrix,
      alphaDeg,
      p0x,
      p0y,
      creaseGradAngle
    }
  }, [p])

  function beginPeelDrag(e: React.PointerEvent<HTMLElement>): void {
    const el = stageRef.current
    if (!el) return
    e.stopPropagation()
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current)
      animRafRef.current = null
    }
    el.setPointerCapture(e.pointerId)
    setDragging(true)
    dragStartRef.current = { x: e.clientX, y: e.clientY, p: progressRef.current }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>): void {
    // 卡片已处于半撕开态时，按住卡片任意处都可继续拖动/推回；静置态仅右上角专属热区触发
    if (progressRef.current > IDLE_T + 0.02) {
      beginPeelDrag(e)
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>): void {
    const el = stageRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1

    if (!dragging) {
      hoveringRef.current = true
      // 限制最大 3D 倾角（左右 ±16°、上下 ±10°）
      pointerTiltRef.current = {
        rx: Math.max(-10, Math.min(10, -ny * 10)),
        ry: Math.max(-16, Math.min(16, nx * 16)),
        ty: -4
      }
      return
    }

    const start = dragStartRef.current
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    // 严格限制拉伸方向：必须以「向下」为主导（强行纯左右横拉不触发撕开，也不会带偏卡片）
    const diagAssist = dy > 0 ? Math.max(0, Math.min(dy * 0.35, -dx * 0.25)) : 0
    const delta = (dy * 0.9 + diagAssist) / 185
    setProgress(Math.max(IDLE_T, Math.min(MAX_T, start.p + delta)))
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>): void {
    const el = stageRef.current
    if (el?.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId)
    }
    const wasDragging = draggingRef.current
    setDragging(false)
    dragStartRef.current = null
    if (wasDragging) {
      syncPhaseFromCurrent()
      if (progressRef.current > 0.42) {
        animateProgressTo(MAX_T, 340)
      } else {
        animateProgressTo(IDLE_T, 420)
      }
    } else if (e.pointerType !== 'mouse') {
      // 触屏松手后从当前触碰角度直接续接自然转动
      hoveringRef.current = false
      syncPhaseFromCurrent()
    }
  }

  function handlePointerLeave(): void {
    setCornerHover(false)
    if (hoveringRef.current) {
      hoveringRef.current = false
      syncPhaseFromCurrent()
    }
  }

  return (
    <div className="w-full space-y-4 overflow-x-hidden">
      <div
        className="mx-auto flex w-full justify-center overflow-hidden py-6 select-none"
        style={{ perspective: 920 }}
      >
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onTouchStart={(e) => {
            if (progressRef.current > IDLE_T + 0.02) e.stopPropagation()
          }}
          onTouchMove={(e) => {
            if (dragging) e.stopPropagation()
          }}
          onTouchEnd={(e) => {
            if (dragging) e.stopPropagation()
          }}
          style={{
            width: CARD_W,
            height: CARD_H,
            transform: `translate3d(0, ${activeTilt.ty.toFixed(2)}px, 0) rotateX(${activeTilt.rx.toFixed(2)}deg) rotateY(${activeTilt.ry.toFixed(2)}deg)`,
            touchAction: dragging || isHalfOpen ? 'none' : 'pan-y'
          }}
          className={`relative overflow-visible rounded-[18px] drop-shadow-[0_20px_32px_rgba(15,23,42,0.26)] dark:drop-shadow-[0_24px_42px_rgba(0,0,0,0.92)] ${
            dragging ? 'cursor-grabbing' : isHalfOpen ? 'cursor-grab' : 'cursor-default'
          }`}
        >
          {/* 深色主题专属：卡底柔和舞台背光，让纯黑实体卡在深色背景中清晰浮现轮廓 */}
          <div
            aria-hidden="true"
            style={{
              background: isUnlocked
                ? `radial-gradient(ellipse 76% 68% at 50% 48%, ${stage.palette[1]}55 0%, ${stage.accent}24 44%, transparent 76%)`
                : 'radial-gradient(ellipse 76% 68% at 50% 48%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 48%, transparent 76%)'
            }}
            className="pointer-events-none absolute -inset-3 -z-10 hidden rounded-[26px] blur-xl dark:block"
          />

          {/* 右上角独立专属抓取热区（仅已解锁阶段可撕开，未解锁时保持平整无折角） */}
          {isUnlocked ? (
            <div
              data-no-pull-refresh="true"
              onPointerEnter={() => setCornerHover(true)}
              onPointerLeave={() => setCornerHover(false)}
              onPointerDown={beginPeelDrag}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              style={{ touchAction: 'none' }}
              aria-label="下拉撕开成就卡"
              className="absolute -top-2 -right-2 z-40 h-[88px] w-[88px] cursor-grab active:cursor-grabbing"
            />
          ) : null}
          {/* ================= 底层 1：炽焰焦外光幕（仅已解锁阶段渲染流光与背面姓名/NO.1） ================= */}
          {isUnlocked ? (
            <div
              style={{
                clipPath: TICKET_CLIP,
                WebkitClipPath: TICKET_CLIP
              }}
              className="absolute inset-0 overflow-hidden"
            >
              <div
                style={{
                  clipPath: geom.revealedClip,
                  WebkitClipPath: geom.revealedClip
                }}
                className="absolute inset-0 overflow-hidden rounded-[18px]"
              >
                <BokehGlowCanvas palette={stage.palette} tiltX={activeTilt.ry} tiltY={activeTilt.rx} />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/32 via-black/10 to-black/35"
                />
                <div className="pointer-events-none absolute top-3.5 left-1/2 h-3 w-12 -translate-x-1/2 rounded-full bg-[#09090b]" />

                {/* 底层微弱护底字（防止流光暗部吞字，无重黑阴影） */}
                <div
                  style={{
                    opacity: Math.max(0, Math.min(1, (p - 0.38) / 0.35)) * 0.34,
                    transition: dragging ? 'none' : 'opacity 260ms ease'
                  }}
                  className="pointer-events-none absolute inset-x-5 top-12 flex items-end justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[9.5px] font-semibold tracking-[0.2em] text-white/70 uppercase">
                      {stage.label} · {stage.roleTag}
                    </p>
                    <p className="mt-1 truncate text-[23px] font-semibold leading-tight tracking-[0.06em] text-white">
                      {holderName}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-white/80">
                    NO.1
                  </span>
                </div>

                {/* 熔金蚀刻融合层（直接与底层 WebGL 流光 overlay 混合，随光波实时染色） */}
                <div
                  aria-hidden="true"
                  style={{
                    opacity: Math.max(0, Math.min(1, (p - 0.38) / 0.35)),
                    mixBlendMode: 'overlay',
                    transition: dragging ? 'none' : 'opacity 260ms ease'
                  }}
                  className="pointer-events-none absolute inset-x-5 top-12 flex items-end justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[9.5px] font-semibold tracking-[0.2em] text-white/90 uppercase">
                      {stage.label} · {stage.roleTag}
                    </p>
                    <p className="mt-1 truncate text-[23px] font-semibold leading-tight tracking-[0.06em] text-white">
                      {holderName}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/[0.16] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-white ring-1 ring-inset ring-white/35">
                    NO.1
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: geom.p0x - 280,
                    top: geom.p0y - 24,
                    width: 560,
                    height: 24,
                    transformOrigin: '280px 24px',
                    transform: `rotate(${geom.alphaDeg}deg)`,
                    background:
                      'linear-gradient(0deg, rgba(0,0,0,0.52) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0) 100%)'
                  }}
                  className="pointer-events-none"
                />
                {/* 底层流光切边高光环（随撕开区域裁剪） */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[18px] ring-1 ring-inset ring-white/[0.16] dark:ring-white/[0.24]"
                />
              </div>
            </div>
          ) : null}

          {/* ================= 中层：正面实体印刷通行证（已解锁：流光镂空黑卡；未解锁：哑光灰卡 + 未解锁标） ================= */}
          <div
            style={{
              clipPath: TICKET_CLIP,
              WebkitClipPath: TICKET_CLIP
            }}
            className="absolute inset-0 overflow-hidden"
          >
            <div
              style={
                isUnlocked
                  ? {
                      clipPath: geom.frontClip,
                      WebkitClipPath: geom.frontClip
                    }
                  : undefined
              }
              className={`absolute inset-0 overflow-hidden rounded-[18px] ${
                isUnlocked
                  ? 'bg-[#070709]'
                  : 'bg-gradient-to-br from-[#686872] via-[#52525b] to-[#3f3f46] dark:from-[#323238] dark:via-[#26262b] dark:to-[#1d1d21]'
              }`}
            >
              {isUnlocked ? (
                <div className="absolute inset-0 bg-black">
                  <div
                    style={{
                      clipPath: 'inset(0 round 16px)',
                      WebkitClipPath: 'inset(0 round 16px)'
                    }}
                    className="absolute inset-[2px] overflow-hidden rounded-[16px]"
                  >
                    <BokehGlowCanvas palette={stage.palette} tiltX={activeTilt.ry} tiltY={activeTilt.rx} />
                  </div>
                  <div
                    aria-hidden="true"
                    style={{ mixBlendMode: 'multiply' }}
                    className="absolute inset-0 flex items-start justify-center bg-black pt-[74px]"
                  >
                    <span className="text-[82px] font-black leading-none tracking-[-0.06em] text-white lowercase">
                      {stage.code}
                    </span>
                  </div>
                </div>
              ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-start justify-center pt-[74px]"
              >
                <span
                  style={{ WebkitTextStroke: '1.25px rgba(255,255,255,0.28)' }}
                  className="text-[82px] font-black leading-none tracking-[-0.06em] text-transparent lowercase"
                >
                  {stage.code}
                </span>
                {/* 未解锁悬浮锁徽 */}
                <div className="pointer-events-none absolute top-[104px] left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/38 px-3.5 py-1 text-[11px] font-semibold tracking-[0.08em] text-white/95 ring-1 ring-inset ring-white/22 backdrop-blur-md">
                  <svg
                    viewBox="0 0 16 16"
                    width="11"
                    height="11"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3.2" y="7.2" width="9.6" height="6.8" rx="1.8" />
                    <path d="M5.2 7.2V5.1a2.8 2.8 0 0 1 5.6 0v2.1" />
                  </svg>
                  <span>未解锁</span>
                </div>
              </div>
            )}

            <WireframeGlobeSvg />

            {/* 实体印刷层（The Print） */}
            <div
              className={`pointer-events-none relative z-10 flex h-full flex-col justify-between px-5 pt-5 pb-0 text-white ${
                isUnlocked ? '' : 'opacity-72'
              }`}
            >
              <div className="space-y-3">
                <div
                  className={`mx-auto h-3 w-12 rounded-full border ${
                    isUnlocked
                      ? 'border-white/20 bg-[#141418]'
                      : 'border-white/20 bg-black/25'
                  }`}
                />
                <div className="flex items-center justify-between font-mono text-[9.5px] font-semibold tracking-[0.14em] text-white/90 uppercase">
                  <span>AMAN PASS</span>
                  <span>2026</span>
                </div>
              </div>

              <div className="mt-auto">
                <div className="space-y-4 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`truncate text-[19px] font-bold tracking-tight ${
                          isUnlocked ? 'text-white' : 'font-mono tracking-[0.14em] text-white/45'
                        }`}
                      >
                        {isUnlocked ? holderName : '— — —'}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[8.5px] font-bold tracking-[0.08em] ${
                            isUnlocked
                              ? 'bg-white text-[#09090b]'
                              : 'bg-white/20 text-white/90'
                          }`}
                        >
                          {stage.roleTag}
                        </span>
                        <span className="truncate text-[10.5px] text-white/65">{storeName}</span>
                      </div>
                    </div>
                    <HologramSeal
                      colors={isUnlocked ? stage.sealColors : ['#a1a1aa', '#d4d4d8', '#71717a']}
                    />
                  </div>

                  <div className="grid grid-cols-3 border-t border-white/15 pt-2.5 text-[10px]">
                    <div>
                      <span className="block font-mono text-[8px] tracking-[0.12em] text-white/45">
                        TIER
                      </span>
                      <span className="mt-0.5 block font-semibold text-white">{stage.label}</span>
                    </div>
                    <div>
                      <span className="block font-mono text-[8px] tracking-[0.12em] text-white/45">
                        SCORE
                      </span>
                      <span className="mt-0.5 block font-semibold tabular-nums text-white">
                        {score}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block font-mono text-[8px] tracking-[0.12em] text-white/45">
                        TRACK
                      </span>
                      <span className="mt-0.5 block font-semibold text-white">Main</span>
                    </div>
                  </div>
                </div>

                {/* 底部票根区（固定 94px，顶部虚线精确对齐 y=306px 的左右半圆凹槽圆心） */}
                <div className="-mx-5 flex h-[94px] flex-col justify-center border-t border-dashed border-white/22 px-5">
                  <div className={`space-y-2 ${isUnlocked ? '' : 'opacity-60'}`}>
                    <Code39BarcodeSvg value={`AMAN-${stage.serial.replace(/\D/g, '')}`} />
                    <div className="flex items-center justify-between font-mono text-[9px] font-semibold tracking-[0.12em] text-white/80">
                      <span>{isUnlocked ? stage.serial : 'Nº ----'}</span>
                      <span>{isUnlocked ? 'ADMIT ONE' : '未解锁'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 随 3D 摇动 / 倾角实时扫过的镜面反光（自然轻摆时也有柔和光影流转） */}
            <div
              aria-hidden="true"
              style={{
                opacity: Math.min(0.85, (Math.abs(activeTilt.rx) + Math.abs(activeTilt.ry)) / 14),
                background: `radial-gradient(circle 190px at ${50 + activeTilt.ry * 4.2}% ${50 - activeTilt.rx * 4.5}%, rgba(255,255,255,0.22) 0%, rgba(245,230,200,0.08) 38%, transparent 72%)`
              }}
              className="pointer-events-none absolute inset-0 z-20 mix-blend-screen"
            />

            {/* 顶层实体票券轮廓微光（沿圆角 + 左右半圆凹槽精准描边，深色模式下边缘立体清晰） */}
            {isUnlocked ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 hidden dark:block dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.09)_0%,rgba(255,255,255,0.02)_14%,transparent_38%)]"
              />
            ) : null}
            <svg
              aria-hidden="true"
              viewBox={`0 0 ${CARD_W} ${CARD_H}`}
              className={`pointer-events-none absolute inset-0 z-30 h-full w-full ${
                isUnlocked
                  ? 'text-white/[0.16] dark:text-white/[0.28]'
                  : 'text-white/[0.2] dark:text-white/[0.2]'
              }`}
              fill="none"
            >
              <path
                d={TICKET_CLIP_PATH}
                stroke="currentColor"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            </div>
          </div>

          {/* ================= 顶层：真实圆角物理卷起背面哑光灰胶（仅已解锁阶段呈现折角） ================= */}
          {isUnlocked ? (
            <div
              aria-hidden="true"
              style={{
                width: CARD_W,
                height: CARD_H,
                transformOrigin: '0 0',
                transform: geom.reflectMatrix,
                filter: 'drop-shadow(0 12px 20px rgba(0,0,0,0.72))'
              }}
              className="pointer-events-none absolute inset-0 z-30"
            >
              <div
                style={{
                  clipPath: 'inset(0 round 18px)',
                  WebkitClipPath: 'inset(0 round 18px)'
                }}
                className="relative h-full w-full overflow-hidden rounded-[18px]"
              >
                <div
                  style={{
                    clipPath: geom.revealedClip,
                    WebkitClipPath: geom.revealedClip
                  }}
                  className="relative h-full w-full overflow-hidden rounded-[18px] bg-[#4a4d54]"
                >
                  <div
                    style={{
                      background: `linear-gradient(${geom.creaseGradAngle}deg, rgba(255,255,255,0.06) 0%, rgba(28,30,36,0.22) 100%)`
                    }}
                    className="absolute inset-0"
                  />
                  <div className="absolute top-3.5 left-1/2 h-3 w-12 -translate-x-1/2 rounded-full bg-[#09090b] shadow-[inset_0_1px_2px_rgba(255,255,255,0.22)]" />
                  <div className="absolute inset-x-0 top-[74px] flex justify-center">
                    <span className="text-[82px] font-black leading-none tracking-[-0.06em] text-black/11 lowercase">
                      {stage.code}
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: geom.p0x - 280,
                      top: geom.p0y - 72,
                      width: 560,
                      height: 72,
                      transformOrigin: '280px 72px',
                      transform: `rotate(${geom.alphaDeg}deg)`,
                      background:
                        'linear-gradient(0deg, rgba(18,20,24,0.74) 0%, rgba(44,47,54,0.46) 9%, rgba(164,170,182,0.34) 24%, rgba(108,113,124,0.12) 48%, rgba(74,77,84,0) 100%)'
                    }}
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* 未解锁进度条（仅查看高于当前分数的阶段时呈现） */}
      {!isUnlocked ? (
        <div className="mx-auto w-full max-w-[280px] space-y-1.5 px-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--ios-ink-3)]">
              还差 <strong className="font-semibold tabular-nums text-[var(--ios-ink)]">{unlockGap}</strong> 分点亮「{stage.label}」
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-[var(--ios-ink-3)]">
              {score} / {stage.minScore}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ios-surface-2)]">
            <div
              style={{ width: `${Math.max(4, unlockPct)}%` }}
              className="h-full rounded-full bg-[var(--primary,#4f46e5)] transition-all duration-300"
            />
          </div>
        </div>
      ) : null}

      {/* 阶段预览切换 + 复原（统一品牌靛蓝激活态） */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {PASS_STAGES.map((s, idx) => {
          const active = idx === stageIdx
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageIdx(idx)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition active:scale-95 ${
                active
                  ? 'bg-[var(--primary,#4f46e5)] text-white'
                  : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]'
              }`}
            >
              {s.label}
            </button>
          )
        })}
        {isHalfOpen || progress > IDLE_T + 0.01 ? (
          <button
            type="button"
            onClick={() => animateProgressTo(IDLE_T, 480)}
            className="ml-1 rounded-full bg-[var(--ios-surface-2)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--ios-ink-2)] transition active:scale-95"
          >
            复原
          </button>
        ) : null}
      </div>
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { useWorkspaceTheme } from '@/lib/theme'

interface ActiveNavGlowProps {
  /** 每次路由切换时触发一次真实 WebGL SDF 棱镜色散扫光 */
  triggerKey: string
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

// 真实圆角矩形 SDF + RGB 偏移色散 + 柔和有机波动（零依赖，GPU 60-120fps）
const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform vec2 u_res;     // 画布 CSS 像素宽高（含 PAD 外扩）
uniform float u_pad;    // 四周外扩像素
uniform float u_rad;    // 圆角半径
uniform float u_prog;   // 扫光进度 0..1
uniform float u_time;   // 秒
uniform float u_env;    // 整体淡入淡出包络 0..1
uniform float u_dark;   // 1.0 深色 / 0.0 浅色
uniform vec3 u_c1;      // 光束前锋/左段色
uniform vec3 u_c2;      // 光束中段核心色
uniform vec3 u_c3;      // 光束尾迹/右段色

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// 聚焦高斯光斑 + 轻微有机极光扰动
float beamAt(vec2 uv, float cx, float width) {
  float n = noise(vec2(uv.x * 4.2 - u_time * 1.4, uv.y * 2.8 + u_time * 0.9)) - 0.5;
  float dx = (uv.x - cx + n * 0.035) / width;
  return exp(-dx * dx * 2.8);
}

void main() {
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;
  vec2 boxSize = (u_res - vec2(u_pad * 2.0)) * 0.5;
  vec2 p = px - u_res * 0.5;
  float sd = sdRoundBox(p, boxSize, u_rad);
  float d = abs(sd);

  // 光束中心从左圆角外侧扫至右圆角外侧
  float cx = mix(-0.08, 1.08, u_prog);
  float width = 0.22;

  // RGB 三通道微妙水平偏移 → 真实物理棱镜色散
  float bR = beamAt(v_uv, cx + 0.042, width);
  float bG = beamAt(v_uv, cx, width * 0.92);
  float bB = beamAt(v_uv, cx - 0.042, width);

  // 极细锐利亮边 + 克制紧凑的内外微晕
  float coreEdge = exp(-d * 2.4);
  float midHalo = exp(-d * 0.55) * 0.26;
  float outerSoft = exp(-d * 0.26) * 0.10;

  // 内部极淡体积泛光
  float insideMask = smoothstep(1.0, -3.0, sd);
  float innerWash = insideMask * exp(-max(-sd, 0.0) * 0.085) * 0.22;

  // 随进度由当前随机专属三色（u_c1 → u_c2 → u_c3）自然演变
  vec3 tint = mix(u_c1, u_c2, smoothstep(0.08, 0.48, u_prog));
  tint = mix(tint, u_c3, smoothstep(0.55, 0.95, u_prog));

  // 上下边缘微色差：保留原本灵动的白炽棱镜分色折射感
  float topBias = smoothstep(0.0, 1.0, v_uv.y);
  vec3 dispR = mix(u_c1, tint, 0.45);
  vec3 dispG = mix(u_c2, vec3(1.0, 0.90, 0.98), 0.35);
  vec3 dispB = mix(u_c3, u_c2, topBias * 0.55);

  vec3 spectral = dispR * bR + dispG * bG * 0.85 + dispB * bB;
  float smoothPeak = (bR + bG + bB) * 0.38;

  if (u_dark > 0.5) {
    // 深色模式：更亮的白炽高光芯 + 加色极光色散
    float whiteHot = coreEdge * bG * 1.38 + midHalo * bG * 0.42;
    vec3 col = spectral * (coreEdge * 1.15 + midHalo * 1.12 + outerSoft + innerWash * 1.1) + vec3(whiteHot);
    float alpha = clamp((coreEdge * smoothPeak * 1.48 + (midHalo + outerSoft + innerWash) * smoothPeak * 1.15) * u_env, 0.0, 1.0);
    gl_FragColor = vec4(col * u_env, alpha);
  } else {
    // 浅色模式：更清亮的白色高光芯 + 三色柔和边缘渐变
    float lx = clamp((v_uv.x - cx) / 0.30, -1.0, 1.0);
    vec3 gradCol = lx < 0.0
      ? mix(u_c1, u_c2, smoothstep(-1.0, 0.0, lx))
      : mix(u_c2, u_c3, smoothstep(0.0, 1.0, lx));
    float bell = exp(-lx * lx * 2.0);
    vec3 brightCol = mix(gradCol, vec3(1.0), coreEdge * 0.72 * bell);
    float centerWash = insideMask * 0.24 * bell;
    float edgeLine = (coreEdge * 1.85 + midHalo * 0.90 + outerSoft * 0.38) * bell;
    float alpha = clamp((centerWash + edgeLine * 0.95) * u_env, 0.0, 0.96);
    gl_FragColor = vec4(brightCol * alpha, alpha);
  }
}
`

type Vec3 = [number, number, number]

/* 为每个侧栏路由显式绑定独一无二、相邻绝不撞色的三色光谱 */
const NAV_PALETTES: readonly [Vec3, Vec3, Vec3][] = [
  [[1.0, 0.45, 0.12], [1.0, 0.18, 0.42], [0.95, 0.62, 0.10]], // 0 暖橙 → 珊瑚红 → 琥珀金
  [[0.12, 0.56, 1.0], [0.06, 0.78, 0.96], [0.36, 0.38, 1.0]], // 1 钴蓝 → 冰青 → 宝蓝
  [[0.08, 0.78, 0.52], [0.06, 0.68, 0.74], [0.22, 0.86, 0.38]], // 2 翠绿 → 青碧 → 嫩绿
  [[0.62, 0.18, 1.0], [0.88, 0.16, 0.84], [0.42, 0.24, 1.0]], // 3 紫罗兰 → 洋红 → 靛紫
  [[1.0, 0.12, 0.48], [1.0, 0.36, 0.62], [0.84, 0.14, 0.72]], // 4 霓虹玫粉 → 樱粉 → 莓红
  [[0.96, 0.68, 0.08], [1.0, 0.46, 0.12], [0.92, 0.26, 0.34]], // 5 金黄 → 橘橙 → 朱红
  [[0.04, 0.72, 0.88], [0.18, 0.48, 1.0], [0.12, 0.84, 0.68]], // 6 天青 → 电蓝 → 薄荷
  [[0.90, 0.16, 0.28], [1.0, 0.28, 0.52], [0.68, 0.16, 0.92]], // 7 绯红 → 蔷薇 → 紫晶
  [[0.22, 0.82, 0.72], [0.46, 0.44, 1.0], [1.0, 0.36, 0.68]],  // 8 薄荷青 → 薰衣草 → 桃粉
  [[1.0, 0.58, 0.32], [0.96, 0.32, 0.72], [0.24, 0.64, 1.0]]   // 9 杏橙 → 玫紫 → 晴空蓝
]

let lastPaletteIdx = -1

function pickPalette(): [Vec3, Vec3, Vec3] {
  let idx = Math.floor(Math.random() * NAV_PALETTES.length)
  if (idx === lastPaletteIdx && NAV_PALETTES.length > 1) {
    idx = (idx + 1 + Math.floor(Math.random() * (NAV_PALETTES.length - 1))) % NAV_PALETTES.length
  }
  lastPaletteIdx = idx
  return NAV_PALETTES[idx]
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string
): WebGLShader | null {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s)
    return null
  }
  return s
}

export default function ActiveNavGlow({ triggerKey }: ActiveNavGlowProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const theme = useWorkspaceTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return

    const parent = canvas.parentElement
    if (!parent) return

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true
    })
    if (!gl) return

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) return

    const prog = gl.createProgram()
    if (!prog) return
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )

    const aPos = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'u_res')
    const uPad = gl.getUniformLocation(prog, 'u_pad')
    const uRad = gl.getUniformLocation(prog, 'u_rad')
    const uProg = gl.getUniformLocation(prog, 'u_prog')
    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uEnv = gl.getUniformLocation(prog, 'u_env')
    const uDark = gl.getUniformLocation(prog, 'u_dark')
    const uC1 = gl.getUniformLocation(prog, 'u_c1')
    const uC2 = gl.getUniformLocation(prog, 'u_c2')
    const uC3 = gl.getUniformLocation(prog, 'u_c3')

    const PAD = 8
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
    let w = Math.max(24, parent.offsetWidth || 168)
    let h = Math.max(24, parent.offsetHeight || 36)
    let cw = w + PAD * 2
    let ch = h + PAD * 2

    function syncSize() {
      if (!canvas || !parent || !gl) return
      w = Math.max(24, parent.offsetWidth || 168)
      h = Math.max(24, parent.offsetHeight || 36)
      cw = w + PAD * 2
      ch = h + PAD * 2
      canvas.width = Math.round(cw * dpr)
      canvas.height = Math.round(ch * dpr)
      canvas.style.width = `${cw}px`
      canvas.style.height = `${ch}px`
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(prog)
      gl.uniform2f(uRes, cw, ch)
      const rawRad = parseFloat(window.getComputedStyle(parent).borderTopLeftRadius) || 10
      const effectiveRad = Math.min(rawRad, Math.min(w, h) * 0.5)
      gl.uniform1f(uRad, effectiveRad)
    }

    syncSize()
    const [c1, c2, c3] = pickPalette()
    gl.uniform1f(uPad, PAD)
    gl.uniform1f(uDark, theme === 'dark' ? 1.0 : 0.0)
    gl.uniform3f(uC1, c1[0], c1[1], c1[2])
    gl.uniform3f(uC2, c2[0], c2[1], c2[2])
    gl.uniform3f(uC3, c3[0], c3[1], c3[2])

    const ro = new ResizeObserver(() => syncSize())
    ro.observe(parent)

    const DURATION = 1150
    const startTs = performance.now()
    let rafId = 0

    function frame(ts: number) {
      if (!gl) return
      const rawT = Math.min(1, (ts - startTs) / DURATION)
      // 柔和缓入缓出
      const p = -(Math.cos(Math.PI * rawT) - 1) / 2
      const env =
        rawT < 0.14
          ? rawT / 0.14
          : rawT > 0.78
            ? Math.max(0, (1 - rawT) / 0.22)
            : 1

      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uProg, p)
      gl.uniform1f(uTime, (ts - startTs) * 0.001)
      gl.uniform1f(uEnv, env)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      if (rawT < 1) {
        rafId = requestAnimationFrame(frame)
      } else {
        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
    }

    rafId = requestAnimationFrame(frame)
    return () => {
      ro.disconnect()
      if (rafId) cancelAnimationFrame(rafId)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [triggerKey, theme])

  return (
    <canvas
      key={`${triggerKey}-${theme}`}
      ref={canvasRef}
      aria-hidden="true"
      style={{
        mixBlendMode: theme === 'dark' ? 'plus-lighter' : 'normal'
      }}
      className="pointer-events-none absolute -inset-[8px] z-20"
    />
  )
}

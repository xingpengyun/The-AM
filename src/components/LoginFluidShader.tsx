import { useEffect, useRef } from 'react'

/* 极简大尺度平滑液态丝绸光脉（Low-frequency Animated Voronoi Silk）：
   摒弃高频杂乱噪点，仅用 3～4 个超大平滑有机细胞与极轻微扭曲，
   精准呈现参考图中宽阔柔雾深蓝暗谷 + 纤长冰蓝光丝 + 黑色三叉折痕交汇的静谧高级感 */

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG_SRC = `
precision highp float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453123);
}

// 经典平滑 2D 泰森多边形（Voronoi）：返回 (F1 最近距离, F2-F1 到边界的平滑距离)
vec3 voronoi(vec2 x, float t) {
  vec2 n = floor(x);
  vec2 f = fract(x);

  float m1 = 8.0;
  float m2 = 8.0;
  float m3 = 8.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash2(n + g);
      // 缓慢柔和的有机漂移
      o = 0.5 + 0.40 * sin(t + 6.2831 * o);
      vec2 r = g + o - f;
      float d = length(r);

      if (d < m1) {
        m3 = m2;
        m2 = m1;
        m1 = d;
      } else if (d < m2) {
        m3 = m2;
        m2 = d;
      } else if (d < m3) {
        m3 = d;
      }
    }
  }
  return vec3(m1, m2 - m1, m3 - m1);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  // 大尺度低频缩放：整个左半屏仅呈现 3～4 片宽阔丝绸膜
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 1.42;

  float t = u_time * 0.24;

  // 极轻微的单级正弦流动偏移，保留丝绸般平滑大曲率（绝无碎裂大理石纹）
  vec2 warp = vec2(
    sin(p.y * 1.65 + t * 0.85) * 0.16 + sin(p.x * 1.15 - t * 0.55) * 0.09,
    cos(p.x * 1.55 - t * 0.72) * 0.16 + cos(p.y * 1.25 + t * 0.48) * 0.09
  );
  vec2 q = p + warp + vec2(0.4, 0.25);

  vec3 v = voronoi(q, t);
  float f1 = v.x;
  float edge = v.y;       // 距两细胞分界线的距离
  float junction = v.z;   // 距三叉交汇点的距离

  // 宽阔柔和的蓝雾光带 + 锐利纤长的丝绸光脉
  float broadGlow = exp(-edge * 3.4);
  float midSilk = exp(-edge * 7.8);
  float fineLine = exp(-edge * 22.0);

  // 次级更淡的大尺度光脉增加纵深
  vec3 v2 = voronoi(q * 0.78 + vec2(2.3, -1.4), t * 0.72 + 1.9);
  float faintSilk = exp(-v2.y * 6.5) * 0.42;

  // 深邃三叉交汇处的漆黑撕裂暗谷（复刻参考图中心最具辨识度的黑色交汇）
  float blackCore = smoothstep(0.08, 0.44, junction);
  // 细胞内侧的自然压暗凹陷
  float cellShade = 1.0 - smoothstep(0.0, 0.95, f1) * 0.38;

  vec3 deepBg = vec3(0.032, 0.052, 0.082);
  vec3 slateBlue = vec3(0.085, 0.165, 0.265);
  vec3 cerulean = vec3(0.18, 0.44, 0.74);
  vec3 iceRim = vec3(0.56, 0.80, 1.0);

  vec3 col = mix(deepBg, slateBlue, clamp(broadGlow * 0.92 + faintSilk * 0.55, 0.0, 1.0));
  col = mix(col, cerulean, clamp(midSilk * 0.82, 0.0, 1.0));
  col += iceRim * (fineLine * 0.52 + faintSilk * exp(-v2.y * 18.0) * 0.24);
  col *= cellShade;

  // 三叉交汇点核心压暗为深黑
  col *= mix(0.05, 1.0, blackCore);

  // 四周轻柔暗角
  float vig = 1.0 - smoothstep(0.55, 1.38, length((uv - 0.5) * vec2(1.02, 1.08)));
  col *= mix(0.62, 1.0, vig);

  // 轻微抖动防暗部色带
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  col = clamp(col + dither, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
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

export default function LoginFluidShader() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapperRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const wrapper = wrapperRef.current
    if (!canvas || !wrapper) return

    const gl = canvas.getContext('webgl', { antialias: true, alpha: false })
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

    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    )
    const aPos = gl.getAttribLocation(prog, 'a_pos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uRes = gl.getUniformLocation(prog, 'u_res')

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    let width = 1
    let height = 1
    let raf = 0
    const start = performance.now()

    const resize = () => {
      const rect = wrapper.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = Math.max(1, Math.round(rect.width * dpr))
      height = Math.max(1, Math.round(rect.height * dpr))
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }

    resize()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(wrapper)

    const render = (now: number) => {
      const t = reduced ? 2.4 : (now - start) / 1000
      gl.uniform1f(uTime, t)
      gl.uniform2f(uRes, width, height)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (!reduced) {
        raf = requestAnimationFrame(render)
      }
    }
    render(performance.now())

    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer?.disconnect()
      gl.deleteBuffer(buf)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteProgram(prog)
    }
  }, [])

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-y-0 left-0 z-1 hidden overflow-hidden md:block"
      style={{
        width: 'var(--auth-split, 50%)',
        background:
          'radial-gradient(ellipse at 45% 42%, #173452 0%, #0b1624 54%, #080d14 100%)'
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}

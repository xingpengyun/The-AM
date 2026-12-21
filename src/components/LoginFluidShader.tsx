import { useEffect, useRef } from 'react'

/* 电影级深海丝绸光脉 WebGL 着色器：
   采用无网格痕迹的 2D Simplex 噪声 + 6 层 FBM + 多级域扭曲（Domain Warping）
   叠加高阶锐利光丝（Ridged Filaments）与漆黑裂谷，纯自主舒缓流动（无鼠标干扰） */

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

// 标准 2D Simplex Noise：彻底消除普通 Value Noise 的方形网格感
vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// 6 层平滑旋转 FBM
float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 6; i++) {
    sum += amp * snoise(p);
    p = rot * p * 1.92;
    amp *= 0.5;
  }
  return sum;
}

// 纤细光脊：产生柔雾包裹下的锐利丝绸亮脉
float ridge(vec2 p, float powerVal) {
  float n = abs(snoise(p));
  return pow(max(0.0, 1.0 - n), powerVal);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 1.95;

  float t = u_time * 0.11;

  // 三级平滑域扭曲：形成细腻连贯的有机丝绸褶皱
  vec2 q = vec2(
    fbm(p + vec2(t * 0.42, -t * 0.28)),
    fbm(p + vec2(4.2 - t * 0.34, 2.1 + t * 0.38))
  );
  vec2 r = vec2(
    fbm(p + 1.45 * q + vec2(1.7 + t * 0.24, 6.2 - t * 0.19)),
    fbm(p + 1.45 * q + vec2(7.3 - t * 0.21, 1.8 + t * 0.27))
  );

  // 宽阔柔雾云层 + 中频折痕 + 极细高亮丝线
  float cloud = smoothstep(-0.65, 0.75, fbm(p + 1.25 * r));
  float midRidge = ridge(p * 1.05 + 1.15 * r + vec2(t * 0.12, -t * 0.1), 2.8);
  float fineVein = ridge(p * 1.35 + 1.22 * r + vec2(-t * 0.08, t * 0.14), 7.5);
  float fineVein2 = ridge(p * 1.85 - 0.95 * q + vec2(t * 0.1, t * 0.07), 9.0);

  // 漆黑 Y 形/有机暗谷裂隙（还原参考图最吸睛的深黑撕裂立体感）
  float riftField = abs(snoise(p * 0.92 + 1.05 * q + vec2(0.0, t * 0.09)));
  float darkRift = smoothstep(0.015, 0.18, riftField);

  // 精确对齐参考图配色：深海哑光蓝灰 → 雾感钢蓝 → 发光蔚蓝 → 冰青亮丝
  vec3 abyss = vec3(0.035, 0.055, 0.086);
  vec3 slateBlue = vec3(0.095, 0.185, 0.295);
  vec3 cerulean = vec3(0.17, 0.41, 0.69);
  vec3 iceSilk = vec3(0.56, 0.80, 1.0);

  vec3 col = mix(abyss, slateBlue, cloud * 0.85);
  col = mix(col, cerulean, clamp(midRidge * 0.78, 0.0, 1.0));
  col += iceSilk * (fineVein * 0.58 + fineVein2 * 0.28);

  // 裂隙边缘微微泛亮、裂隙核心压到纯黑
  float riftRim = exp(-riftField * 18.0) * (1.0 - darkRift * 0.2);
  col += vec3(0.22, 0.56, 0.92) * riftRim * 0.35;
  col *= mix(0.06, 1.0, darkRift);

  // 四周轻柔暗角，保持静谧高级感
  float vig = 1.0 - smoothstep(0.58, 1.42, length((uv - 0.5) * vec2(1.02, 1.08)));
  col *= mix(0.62, 1.0, vig);

  // 极轻微胶片噪点防止暗部色带（banding）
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

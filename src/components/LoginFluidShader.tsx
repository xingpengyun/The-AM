import { useEffect, useRef } from 'react'

/* 深海液态丝绸光纹 WebGL 着色器（Interactive Blue Caustics / Ridged FBM Fluid）：
   通过多层 Domain Warping + Ridged Noise 渲染深邃暗谷与发光蓝色丝绸脊线，
   鼠标移动/悬停时实时产生流体引力涟漪互动 */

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
uniform vec2 u_mouse;
uniform float u_hover;

// 轻量 2D 平滑值噪声
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// 4 层分形布朗运动（FBM）
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

// 折痕光脊（Ridged Noise）：产生参考图中锐利折叠的蓝色丝绸亮脉与深黑峡谷
float ridged(vec2 p) {
  float n = fbm(p) * 2.0 - 1.0;
  float r = 1.0 - abs(n);
  return r * r;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.4;

  // 鼠标引力与涟漪互动
  vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0) * 2.4;
  vec2 md = p - m;
  float dist = length(md);
  float pull = exp(-dist * 1.45) * u_hover;
  float ripple = sin(dist * 7.0 - u_time * 3.2) * exp(-dist * 2.0) * 0.09 * u_hover;
  p -= md * pull * 0.32;
  p += normalize(md + 0.0001) * ripple;

  float t = u_time * 0.14;

  // 两级域扭曲（Domain Warping），让光脉像液态丝绸一样缓缓流动
  vec2 q = vec2(
    fbm(p + vec2(t * 0.65, -t * 0.4)),
    fbm(p + vec2(5.2 - t * 0.45, 1.3 + t * 0.55))
  );
  vec2 r = vec2(
    fbm(p + 1.85 * q + vec2(1.7 + t * 0.35, 9.2 - t * 0.3)),
    fbm(p + 1.85 * q + vec2(8.3 - t * 0.3, 2.8 + t * 0.4))
  );

  // 主脊线与次脊线叠加，塑造丰富的折痕暗谷与亮蓝色光带
  float c1 = ridged(p + 1.35 * r + vec2(0.0, t * 0.25));
  float c2 = ridged(p * 1.45 - 1.15 * q + vec2(t * 0.2, -t * 0.15));
  float valley = smoothstep(0.08, 0.72, fbm(p + 1.6 * q));

  float ridgeSharp = pow(c1, 2.6) * 0.95 + pow(c2, 3.4) * 0.55;
  float silk = smoothstep(0.18, 0.92, c1) * 0.55 + valley * 0.28;

  // 深邃黑蓝 → 宝石蓝 → 冰青高光
  vec3 deepBg = vec3(0.015, 0.032, 0.068);
  vec3 midBlue = vec3(0.065, 0.245, 0.495);
  vec3 glowBlue = vec3(0.26, 0.62, 0.96);
  vec3 specIce = vec3(0.68, 0.87, 1.0);

  vec3 col = mix(deepBg, midBlue, clamp(silk, 0.0, 1.0));
  col = mix(col, glowBlue, clamp(ridgeSharp * 0.85, 0.0, 1.0));
  col += specIce * pow(clamp(c1 * c2, 0.0, 1.0), 4.0) * (0.35 + pull * 0.45);

  // 压暗最深折痕中心（模拟参考图中的漆黑缝隙立体感）
  float creaseDark = smoothstep(0.04, 0.38, length(q - 0.5) * 2.1);
  col *= mix(0.12, 1.0, creaseDark);

  // 鼠标周围柔和泛起一层微亮电光蓝晕
  col += vec3(0.12, 0.38, 0.72) * pull * 0.28;

  // 四周轻微暗角收敛，保持高端克制
  float vig = 1.0 - smoothstep(0.55, 1.38, length((uv - 0.5) * vec2(1.05, 1.15)));
  col *= mix(0.58, 1.0, vig);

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
    const uMouse = gl.getUniformLocation(prog, 'u_mouse')
    const uHover = gl.getUniformLocation(prog, 'u_hover')

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    let mx = 0.5
    let my = 0.5
    let tx = 0.5
    let ty = 0.5
    let hover = 0
    let targetHover = 0
    let width = 1
    let height = 1
    let raf = 0
    const start = performance.now()

    const resize = () => {
      const rect = wrapper.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      width = Math.max(1, Math.round(rect.width * dpr))
      height = Math.max(1, Math.round(rect.height * dpr))
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }

    const onMove = (e: PointerEvent) => {
      const rect = wrapper.getBoundingClientRect()
      tx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)))
      ty = Math.max(0, Math.min(1, 1.0 - (e.clientY - rect.top) / Math.max(1, rect.height)))
      targetHover = 1
    }
    const onLeave = () => {
      targetHover = 0
    }

    resize()
    wrapper.addEventListener('pointermove', onMove)
    wrapper.addEventListener('pointerleave', onLeave)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(wrapper)

    const render = (now: number) => {
      const t = reduced ? 1.5 : (now - start) / 1000
      mx += (tx - mx) * 0.08
      my += (ty - my) * 0.08
      hover += (targetHover - hover) * 0.06

      gl.uniform1f(uTime, t)
      gl.uniform2f(uRes, width, height)
      gl.uniform2f(uMouse, mx, my)
      gl.uniform1f(uHover, hover)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (!reduced) {
        raf = requestAnimationFrame(render)
      }
    }
    render(performance.now())

    return () => {
      if (raf) cancelAnimationFrame(raf)
      wrapper.removeEventListener('pointermove', onMove)
      wrapper.removeEventListener('pointerleave', onLeave)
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
      className="fixed inset-y-0 left-0 z-1 hidden overflow-hidden md:block"
      style={{
        width: 'var(--auth-split, 50%)',
        background:
          'radial-gradient(ellipse at 38% 36%, #143b69 0%, #09182b 52%, #050a14 100%)'
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { NeuroNoise } from '@paper-design/shaders-react'

/* 官方 Paper Shaders（@paper-design/shaders-react）NeuroNoise 着色器：
   与 PaceUI Register 11 同源，呈现丝绸般流动的深海蓝色神经网络光脉与深黑交汇裂隙 */
export default function LoginFluidShader() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [mountKey, setMountKey] = useState(0)

  /* 若标签页之前因 WebGL 上下文耗尽/休眠导致画布丢失，在恢复或切回可见时自动重建 */
  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    const onContextLost = (e: Event) => {
      e.preventDefault()
    }
    const onContextRestored = () => {
      setMountKey((k) => k + 1)
    }

    el.addEventListener('webglcontextlost', onContextLost, true)
    el.addEventListener('webglcontextrestored', onContextRestored, true)

    return () => {
      el.removeEventListener('webglcontextlost', onContextLost, true)
      el.removeEventListener('webglcontextrestored', onContextRestored, true)
    }
  }, [])

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-y-0 left-0 z-1 hidden overflow-hidden md:block"
      style={{
        width: 'var(--auth-split, 50%)',
        backgroundColor: '#050b14',
        backgroundImage: [
          'radial-gradient(62% 54% at 28% 36%, rgba(42, 110, 196, 0.34) 0%, rgba(16, 44, 88, 0.16) 48%, transparent 78%)',
          'radial-gradient(48% 44% at 72% 68%, rgba(86, 168, 255, 0.22) 0%, rgba(20, 52, 102, 0.12) 52%, transparent 80%)',
          'radial-gradient(40% 36% at 54% 18%, rgba(216, 236, 255, 0.10) 0%, transparent 70%)'
        ].join(', ')
      }}
    >
      <NeuroNoise
        key={mountKey}
        className="block h-full w-full"
        style={{ width: '100%', height: '100%' }}
        colorFront="#d8ecff"
        colorMid="#2a6ec4"
        colorBack="#050b14"
        brightness={0.06}
        contrast={0.32}
        speed={0.62}
        scale={1.0}
      />
    </div>
  )
}

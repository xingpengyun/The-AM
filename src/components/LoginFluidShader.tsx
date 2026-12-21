import { NeuroNoise } from '@paper-design/shaders-react'

/* 官方 Paper Shaders（@paper-design/shaders-react）NeuroNoise 着色器：
   与 PaceUI Register 11 同源，呈现丝绸般流动的深海蓝色神经网络光脉与深黑交汇裂隙 */
export default function LoginFluidShader() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-y-0 left-0 z-1 hidden overflow-hidden md:block"
      style={{
        width: 'var(--auth-split, 50%)',
        background: '#050b14'
      }}
    >
      <NeuroNoise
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

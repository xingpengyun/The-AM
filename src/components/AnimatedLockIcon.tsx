import { motion } from 'motion/react'

interface AnimatedLockIconProps {
  locked: boolean
  size?: number
}

const SHACKLE_SPRING = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 20,
  mass: 0.55
}

export default function AnimatedLockIcon({ locked, size = 11 }: AnimatedLockIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="overflow-visible"
    >
      {/* 锁梁：未锁时抬起倾斜打开，锁上时「啪」一声弹入锁孔 */}
      <motion.path
        d="M5 7V5a3 3 0 0 1 6 0v2"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        initial={false}
        animate={locked ? { y: 0, rotate: 0 } : { y: -2.4, rotate: -16 }}
        transition={SHACKLE_SPRING}
        style={{ transformOrigin: '11px 7px' }}
      />
      {/* 锁身 */}
      <rect
        x="3"
        y="7"
        width="10"
        height="7"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
        fill={locked ? 'currentColor' : 'none'}
        fillOpacity={locked ? 0.16 : 0}
      />
      {/* 锁孔圆点 */}
      <circle cx="8" cy="10.5" r="0.95" fill="currentColor" />
    </svg>
  )
}

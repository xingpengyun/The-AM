interface ProgressRingProps {
  value: number
  size?: number
  strokeWidth?: number
  trackColor?: string
  progressColor?: string
  labelClassName?: string
  showLabel?: boolean
}

/**
 * 极简 SVG 环形进度条（复刻现代 Task Management / E-Wallet App 核心视觉锚点）
 */
export default function ProgressRing({
  value,
  size = 64,
  strokeWidth = 6,
  trackColor = 'rgba(255,255,255,0.22)',
  progressColor = '#FFFFFF',
  labelClassName = 'text-[14px] font-bold text-white',
  showLabel = true
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={progressColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      {showLabel ? (
        <span className={`absolute tabular-nums ${labelClassName}`}>{clamped}%</span>
      ) : null}
    </div>
  )
}

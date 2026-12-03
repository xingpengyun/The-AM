import { motion } from 'motion/react'

export interface BouncyBookmarkButtonProps {
  pinned: boolean
  label?: string
  onToggle: () => void
}

/**
 * 书签标注按钮（含 Q 弹弹簧动效）：
 * 选中呈蓝色实心书签并触发弹性缩放回弹，未选中为空心描边。
 */
export default function BouncyBookmarkButton({
  pinned,
  label,
  onToggle
}: BouncyBookmarkButtonProps) {
  return (
    <motion.button
      type="button"
      aria-pressed={pinned}
      aria-label={label ?? (pinned ? '取消门店标注置顶' : '标注门店为提前置顶')}
      title={pinned ? '已标注提前置顶（点击取消）' : '点击标注门店提前置顶'}
      onClick={onToggle}
      whileHover={{
        scale: 1.2,
        y: -1.5,
        transition: { type: 'spring', stiffness: 520, damping: 14, mass: 0.65 }
      }}
      whileTap={{
        scaleX: 0.82,
        scaleY: 1.18,
        transition: { type: 'spring', stiffness: 720, damping: 16 }
      }}
      className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--min-blue)] ${
        pinned
          ? 'text-[var(--min-blue)] hover:bg-[var(--min-blue-soft)]'
          : 'text-[var(--min-ink-3)] hover:bg-[var(--min-pod-soft)] hover:text-[var(--min-blue)]'
      }`}
    >
      <motion.svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        animate={
          pinned
            ? { scale: [1, 1.32, 0.88, 1.1, 1], y: [0, -2.5, 1, 0] }
            : { scale: [1, 0.86, 1.06, 1], y: 0 }
        }
        transition={{ duration: 0.42, ease: [0.34, 1.56, 0.64, 1] }}
      >
        <path
          d="M5.5 4.2C5.5 2.71 6.71 1.5 8.2 1.5H15.8C17.29 1.5 18.5 2.71 18.5 4.2V20.55C18.5 21.48 17.43 22.01 16.69 21.44L12 17.85L7.31 21.44C6.57 22.01 5.5 21.48 5.5 20.55V4.2Z"
          fill={pinned ? 'currentColor' : 'transparent'}
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      </motion.svg>
    </motion.button>
  )
}

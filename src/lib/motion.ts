export const MOTION_EASE = [0.2, 0.8, 0.2, 1] as const

/* 缓入缓出 + 跟随缓冲：分段胶囊与滑动指示器（利落收束、无橡皮回弹） */
export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7
}

/* 按压与轻量物理回弹：卡片补位、徽章、轻触发器 */
export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 580,
  damping: 34,
  mass: 0.65
}

/* 舞台聚焦：弹窗 / 下拉弹层 / Toast 快出慢停（200ms） */
export const SPRING_PANEL = {
  duration: 0.2,
  ease: MOTION_EASE
}

/* 路由页面切换：轻量顺滑浮现（180ms，不拖沓） */
export const PAGE_TRANSITION = {
  duration: 0.18,
  ease: MOTION_EASE
}

export const PAGE_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 }
} as const

export const BACKDROP_TRANSITION = {
  duration: 0.16,
  ease: 'easeOut' as const
}

export const BACKDROP_VARIANTS = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 }
} as const

export const MODAL_VARIANTS = {
  initial: { opacity: 0, scale: 0.97, y: 6 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.98, y: 4 }
} as const

/* 错落入场（Overlapping Action）：卡片组轻快浮现与退场补位 */
export const CARD_ITEM_VARIANTS = {
  initial: { opacity: 0, y: 6, scale: 0.97 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, scale: 0.94, transition: { duration: 0.14, ease: MOTION_EASE } }
} as const

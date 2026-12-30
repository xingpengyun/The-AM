export const MOTION_EASE = [0.2, 0.8, 0.2, 1] as const

/* ================= 迪士尼物理弹簧引擎（全站复用，受 MotionConfig reducedMotion="user" 管控） ================= */

/* 干脆回弹：按钮点击、开关、Tab 切换（微弱过冲手感） */
export const springSnappy = {
  type: 'spring' as const,
  stiffness: 450,
  damping: 28,
  mass: 0.7
} as const

/* 真实弹性：弹性角标、气泡、选中滑块（活泼但不夸张） */
export const springBouncy = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 20,
  mass: 0.8
} as const

/* 顺滑有分量：弹窗、抽屉、面板展开（支持随时打断折返） */
export const springSmooth = {
  type: 'spring' as const,
  stiffness: 280,
  damping: 28,
  mass: 0.95
} as const

/* 跟随与重叠动作：容器展开时子元素延迟 0.03s 顺势跟进（上限 6 项防止拖沓） */
export const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.03,
      delayChildren: 0.02
    }
  }
} as const

export const staggerItem = {
  hidden: { opacity: 0, y: 8 },
  visible: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      ...springSmooth,
      delay: Math.min(index, 6) * 0.03
    }
  })
} as const

/* ================= 兼容已有引用别名 ================= */

/* 缓入缓出 + 跟随缓冲：分段胶囊与滑动指示器 */
export const SPRING_PILL = springSnappy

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

/* 路由页面切换：超利落 GPU 合成层浮现（150ms，零拖沓） */
export const PAGE_TRANSITION = {
  duration: 0.15,
  ease: [0.22, 1, 0.36, 1] as const
}

export const PAGE_TRANSITION_VARIANTS = {
  initial: { opacity: 0, y: 4 },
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

/* 阶段三：统一卡片网格交错入场规范（<=8 张递增延迟 35ms，超出封顶避免尾部等待） */
export const CARD_EASE = [0.22, 1, 0.36, 1] as const

export const CARD_LAYOUT_TRANSITION = {
  duration: 0.24,
  ease: CARD_EASE
} as const

export const cardGridVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02
    }
  }
} as const

export const cardItemVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.28,
      ease: CARD_EASE,
      delay: Math.min(index, 8) * 0.035
    }
  })
} as const

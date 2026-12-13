export const MOTION_EASE = [0.2, 0.8, 0.2, 1] as const

export const SPRING_PILL = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7
}

export const SPRING_PANEL = {
  duration: 0.2,
  ease: MOTION_EASE
}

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

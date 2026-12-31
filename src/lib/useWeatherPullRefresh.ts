import { useEffect, useRef, useState, type RefObject } from 'react'
import type { WeatherPullState } from '@/components/WeatherPullRefreshHeader'

export interface UseWeatherPullRefreshOptions {
  /** 绑定手势监听的容器；不传时监听 document 滚动（用于全局移动端外壳） */
  containerRef?: RefObject<HTMLElement | null>
  /** 是否启用（默认 true） */
  enabled?: boolean
  /** 触发刷新的下拉阈值（默认 64px） */
  threshold?: number
  /** 启动下拉前的防误触死区距离（默认 36px，超过该垂直位移才真正开始下拉） */
  activationDistance?: number
  /** 下拉阻尼系数（默认 0.45） */
  damping?: number
  /** 真正刷新回调（可返回 Promise） */
  onRefresh?: () => Promise<unknown> | void
}

export interface UseWeatherPullRefreshResult {
  pullY: number
  pullState: WeatherPullState
  dragging: boolean
}

/**
 * 跨端可靠的下拉刷新手势 Hook：
 * - 真机触控 / Chrome DevTools 手机模拟：使用原生 touchmove({ passive: false }) + preventDefault()，彻底避免被浏览器 pointercancel 抢断
 * - PC 预览框鼠标拖拽：使用 mousedown / window mousemove / mouseup，丝滑拖拽体验
 */
export function useWeatherPullRefresh({
  containerRef,
  enabled = true,
  threshold = 72,
  activationDistance = 14,
  damping = 0.45,
  onRefresh
}: UseWeatherPullRefreshOptions = {}): UseWeatherPullRefreshResult {
  const [pullY, setPullY] = useState(0)
  const [pullState, setPullState] = useState<WeatherPullState>('idle')
  const [dragging, setDragging] = useState(false)

  const stateRef = useRef<WeatherPullState>('idle')
  stateRef.current = pullState
  const pullYRef = useRef(0)
  pullYRef.current = pullY
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh
  const vibratedRef = useRef(false)

  useEffect(() => {
    if (!enabled) return

    const target: EventTarget = containerRef?.current ?? window

    let startY: number | null = null
    let startX: number | null = null
    let activeMode: 'touch' | 'mouse' | null = null
    let gestureLock: 'pending' | 'pull' | 'rejected' = 'pending'

    const getScrollTop = (): number => {
      if (containerRef?.current) {
        return containerRef.current.scrollTop
      }
      return Math.max(window.scrollY, document.documentElement.scrollTop, document.body.scrollTop)
    }

    const isBlockedTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof Element)) return false
      if (el.closest('[data-no-pull-refresh="true"]')) return true
      if (el.closest('[role="dialog"], [aria-modal="true"], [data-global-lightbox="true"]')) return true
      if (el.closest('input, textarea, select, [contenteditable="true"]')) return true
      return false
    }

    const startGesture = (clientX: number, clientY: number, mode: 'touch' | 'mouse', el: EventTarget | null) => {
      if (stateRef.current === 'refreshing' || stateRef.current === 'done') return
      if (isBlockedTarget(el)) return
      if (getScrollTop() > 2) return
      startX = clientX
      startY = clientY
      activeMode = mode
      gestureLock = 'pending'
    }

    const moveGesture = (clientX: number, clientY: number, ev?: Event) => {
      if (startY === null || startX === null || gestureLock === 'rejected') return
      const dy = clientY - startY
      const dx = Math.abs(clientX - startX)

      if (gestureLock === 'pending') {
        if (getScrollTop() > 2 || dy < -8 || (dx > 12 && dy < dx * 1.5)) {
          gestureLock = 'rejected'
          return
        }
        if (dy < activationDistance) {
          return
        }
        if (dy < dx * 1.5) {
          gestureLock = 'rejected'
          return
        }
        gestureLock = 'pull'
      }

      if (dy <= activationDistance) {
        if (pullYRef.current > 0) {
          pullYRef.current = 0
          setPullY(0)
          setPullState('idle')
          setDragging(false)
        }
        return
      }

      if (ev && ev.cancelable) {
        ev.preventDefault()
      }

      const delta = Math.max(0, dy - activationDistance)
      const maxPull = 128
      const resistance = Math.max(110, 160 * (0.45 / Math.max(0.15, damping)))
      const nextPull = Math.round(maxPull * (1 - Math.exp(-delta / resistance)))
      pullYRef.current = nextPull
      setDragging(true)
      setPullY(nextPull)
      const reachedReady = nextPull >= threshold
      if (reachedReady && !vibratedRef.current) {
        vibratedRef.current = true
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(10)
          } catch {
            /* ignore unsupported */
          }
        }
      } else if (!reachedReady && vibratedRef.current) {
        vibratedRef.current = false
      }
      setPullState(reachedReady ? 'ready' : 'pulling')
    }

    const endGesture = () => {
      if (startY === null) return
      startY = null
      startX = null
      activeMode = null
      gestureLock = 'pending'
      vibratedRef.current = false
      setDragging(false)

      if (pullYRef.current >= threshold) {
        setPullState('refreshing')
        setPullY(threshold)
        pullYRef.current = threshold

        const task = Promise.resolve()
          .then(() => onRefreshRef.current?.())
          .catch(() => undefined)
        const minSpin = new Promise<void>((resolve) => window.setTimeout(resolve, 860))

        void Promise.all([task, minSpin]).then(() => {
          setPullState('done')
          window.setTimeout(() => {
            pullYRef.current = 0
            setPullY(0)
            setPullState('idle')
          }, 460)
        })
      } else {
        pullYRef.current = 0
        setPullY(0)
        setPullState('idle')
      }
    }

    const onTouchStart = (e: Event) => {
      const te = e as TouchEvent
      if (te.touches.length !== 1) return
      startGesture(te.touches[0].clientX, te.touches[0].clientY, 'touch', te.target)
    }

    const onTouchMove = (e: Event) => {
      if (activeMode !== 'touch') return
      const te = e as TouchEvent
      if (te.touches.length !== 1) return
      moveGesture(te.touches[0].clientX, te.touches[0].clientY, te)
    }

    const onTouchEnd = () => {
      if (activeMode !== 'touch') return
      endGesture()
    }

    const onMouseDown = (e: Event) => {
      const me = e as MouseEvent
      if (me.button !== 0) return
      startGesture(me.clientX, me.clientY, 'mouse', me.target)
    }

    const onMouseMove = (e: Event) => {
      if (activeMode !== 'mouse') return
      const me = e as MouseEvent
      if (me.buttons !== 1) {
        endGesture()
        return
      }
      moveGesture(me.clientX, me.clientY, me)
    }

    const onMouseUp = () => {
      if (activeMode !== 'mouse') return
      endGesture()
    }

    target.addEventListener('touchstart', onTouchStart, { passive: true })
    target.addEventListener('touchmove', onTouchMove, { passive: false })
    target.addEventListener('touchend', onTouchEnd, { passive: true })
    target.addEventListener('touchcancel', onTouchEnd, { passive: true })
    target.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      target.removeEventListener('touchstart', onTouchStart)
      target.removeEventListener('touchmove', onTouchMove)
      target.removeEventListener('touchend', onTouchEnd)
      target.removeEventListener('touchcancel', onTouchEnd)
      target.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [containerRef, enabled, threshold, activationDistance, damping])

  return { pullY, pullState, dragging }
}

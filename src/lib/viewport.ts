import { useEffect, useState } from 'react'

/**
 * 手机端（<= 767px）以及 iPad / 触控平板（<= 1180px 且为粗指针或触控设备）
 * 统一进入移动端壳层，避免 iPad 仍落入桌面端侧栏+顶栏布局。
 */
export function isMobileOrTabletViewport(): boolean {
  if (typeof window === 'undefined') return false
  if (window.matchMedia('(max-width: 767px)').matches) return true
  const isTouch =
    window.matchMedia('(pointer: coarse)').matches ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  return isTouch && window.matchMedia('(max-width: 1180px)').matches
}

export function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(isMobileOrTabletViewport)

  useEffect(() => {
    const mqNarrow = window.matchMedia('(max-width: 767px)')
    const mqTablet = window.matchMedia('(max-width: 1180px)')
    const mqCoarse = window.matchMedia('(pointer: coarse)')
    const onChange = () => setIsMobile(isMobileOrTabletViewport())
    onChange()
    mqNarrow.addEventListener('change', onChange)
    mqTablet.addEventListener('change', onChange)
    mqCoarse.addEventListener('change', onChange)
    return () => {
      mqNarrow.removeEventListener('change', onChange)
      mqTablet.removeEventListener('change', onChange)
      mqCoarse.removeEventListener('change', onChange)
    }
  }, [])

  return isMobile
}

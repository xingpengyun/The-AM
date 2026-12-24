import { useEffect, useState } from 'react'

/**
 * 仅在真实手机 / 平板设备或开发者工具的移动端模拟（粗指针 + 窄屏）下返回 true。
 * 桌面浏览器单纯拖动缩小窗口时仍保持桌面端自适应布局，不切换成移动端壳层。
 */
export function isMobileOrTabletViewport(): boolean {
  if (typeof window === 'undefined') return false
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const isMobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua)
  // iPadOS 13+ 默认桌面 UA 会伪装为 Macintosh，结合多点触控识别
  const isIPadOS =
    typeof navigator !== 'undefined' &&
    /Macintosh/i.test(ua) &&
    navigator.maxTouchPoints > 1
  if (isMobileUA || isIPadOS) return true
  // 兼容 Chrome DevTools 移动端模拟（pointer: coarse 且宽度 <= 1180px）
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    window.matchMedia('(max-width: 1180px)').matches
  )
}

export function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(isMobileOrTabletViewport)

  useEffect(() => {
    const mqTablet = window.matchMedia('(max-width: 1180px)')
    const mqCoarse = window.matchMedia('(pointer: coarse)')
    const onChange = () => setIsMobile(isMobileOrTabletViewport())
    onChange()
    mqTablet.addEventListener('change', onChange)
    mqCoarse.addEventListener('change', onChange)
    return () => {
      mqTablet.removeEventListener('change', onChange)
      mqCoarse.removeEventListener('change', onChange)
    }
  }, [])

  return isMobile
}

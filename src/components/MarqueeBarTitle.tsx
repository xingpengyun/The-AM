import { useEffect, useRef, useState, type CSSProperties } from 'react'

interface MarqueeBarTitleProps {
  text: string
  disabled?: boolean
}

export default function MarqueeBarTitle({ text, disabled = false }: MarqueeBarTitleProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null)
  const textRef = useRef<HTMLSpanElement | null>(null)
  const [overflowPx, setOverflowPx] = useState(0)

  useEffect(() => {
    if (disabled) {
      setOverflowPx(0)
      return
    }
    const container = containerRef.current
    const inner = textRef.current
    if (!container || !inner) return

    const measure = () => {
      const diff = Math.ceil(inner.scrollWidth - container.clientWidth)
      setOverflowPx(diff > 2 ? diff : 0)
    }

    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [text, disabled])

  const shouldScroll = !disabled && overflowPx > 0
  // 根据溢出像素计算恒定阅读速度（约 26px/s），并包含首尾停顿时间
  const durationSec = Math.max(4.5, Math.min(12, 2.8 + overflowPx / 24))

  const style = shouldScroll
    ? ({
        '--pxg-marquee-shift': `-${overflowPx}px`,
        '--pxg-marquee-duration': `${durationSec.toFixed(2)}s`
      } as CSSProperties)
    : undefined

  return (
    <span
      ref={containerRef}
      className={`pxg-bar-title pxg-bar-title-marquee${shouldScroll ? ' is-scrolling' : ''}`}
      style={style}
    >
      <span ref={textRef} className="pxg-bar-title-inner">
        {text}
      </span>
    </span>
  )
}

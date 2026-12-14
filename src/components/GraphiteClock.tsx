import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { SPRING_PANEL } from '@/lib/motion'

const WEEKDAYS_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

/**
 * 石墨方圆双显时钟挂件（参考 Graphite Squircle Clock）：
 * 左上角数字时分 + 琥珀圆点，左下偏心轴指针（荧光绿时针/分针 + 琥珀秒针）与右侧弧形刻度。
 */
export default function GraphiteClock({ size = 44 }: { size?: number }) {
  const [now, setNow] = useState(() => new Date())
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number } | null>(null)
  const triggerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const openPopover = () => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    setPopoverPos({
      left: rect.right + 10,
      top: rect.top + rect.height / 2
    })
  }

  const closePopover = () => setPopoverPos(null)

  const hours = now.getHours()
  const minutes = now.getMinutes()
  const seconds = now.getSeconds()
  const isDay = hours >= 6 && hours < 18

  const palette = isDay
    ? {
        shell:
          'border-slate-300/80 bg-[#f4f6fa] shadow-[0_4px_12px_-4px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]',
        pillBg: 'rgba(15,23,42,0.07)',
        digit: '#1e293b',
        dot: '#ea580c',
        tickMajor: '#16a34a',
        tickMinor: 'rgba(15,23,42,0.2)',
        handBase: '#94a3b8',
        minBase: '#64748b',
        hourTip: '#16a34a',
        minTip: '#22c55e',
        second: '#ea580c',
        capFill: '#e2e8f0',
        capStroke: '#94a3b8'
      }
    : {
        shell:
          'border-white/15 bg-[#1b1d22] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]',
        pillBg: 'rgba(255,255,255,0.08)',
        digit: '#d4d7de',
        dot: '#f59e0b',
        tickMajor: '#84cc16',
        tickMinor: 'rgba(255,255,255,0.22)',
        handBase: '#475569',
        minBase: '#64748b',
        hourTip: '#84cc16',
        minTip: '#a3e635',
        second: '#f59e0b',
        capFill: '#2d3139',
        capStroke: '#475569'
      }

  const hh = String(hours).padStart(2, '0')
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  const dateText = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
  const weekdayText = WEEKDAYS_CN[now.getDay()] ?? ''
  const timeText = `${hh}:${mm}:${ss}`

  const hourAngle = ((hours % 12) + minutes / 60) * 30 - 90
  const minAngle = (minutes + seconds / 60) * 6 - 90
  const secAngle = seconds * 6 - 90

  // 偏心表盘圆心（参考 Graphite 时钟左下偏心布局）
  const cx = 36
  const cy = 62

  const polar = (angleDeg: number, r: number) => {
    const rad = (angleDeg * Math.PI) / 180
    return {
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r
    }
  }

  const hTip = polar(hourAngle, 22)
  const hMid = polar(hourAngle, 12)
  const mTip = polar(minAngle, 35)
  const mMid = polar(minAngle, 21)
  const sTip = polar(secAngle, 40)
  const sTail = polar(secAngle + 180, 9)

  // 右侧弧形刻度（-90° 到 60° 区间）
  const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = []
  for (let i = 0; i <= 25; i++) {
    const deg = -90 + i * 6
    const major = i % 5 === 0
    const p1 = polar(deg, major ? 44 : 47)
    const p2 = polar(deg, 52)
    ticks.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major })
  }

  return (
    <>
      <div
        ref={triggerRef}
        tabIndex={0}
        onMouseEnter={openPopover}
        onMouseLeave={closePopover}
        onFocus={openPopover}
        onBlur={closePopover}
        className={`relative shrink-0 select-none overflow-hidden rounded-[11px] border transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] ${palette.shell}`}
        style={{ width: `${size}px`, height: `${size}px` }}
        aria-label={`当前时间 ${dateText} ${timeText}`}
      >
      <svg viewBox="0 0 100 100" className="block h-full w-full" aria-hidden="true">
        {/* 左上角数字时分胶囊 + 状态点 */}
        <rect x="8" y="9" width="44" height="17" rx="8.5" fill={palette.pillBg} />
        <text
          x="14"
          y="21"
          fill={palette.digit}
          fontSize="10"
          fontWeight="700"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="0.5"
        >
          {hh} {mm}
        </text>
        <circle cx="46" cy="17.5" r="2.2" fill={palette.dot} />

        {/* 右侧弧形刻度 */}
        {ticks.map((t, idx) => (
          <line
            key={idx}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? palette.tickMajor : palette.tickMinor}
            strokeWidth={t.major ? 2.4 : 1.1}
            strokeLinecap="round"
          />
        ))}

        {/* 时针 */}
        <line
          x1={cx}
          y1={cy}
          x2={hTip.x}
          y2={hTip.y}
          stroke={palette.handBase}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1={hMid.x}
          y1={hMid.y}
          x2={hTip.x}
          y2={hTip.y}
          stroke={palette.hourTip}
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* 分针 */}
        <line
          x1={cx}
          y1={cy}
          x2={mTip.x}
          y2={mTip.y}
          stroke={palette.minBase}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <line
          x1={mMid.x}
          y1={mMid.y}
          x2={mTip.x}
          y2={mTip.y}
          stroke={palette.minTip}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* 秒针 */}
        <line
          x1={sTail.x}
          y1={sTail.y}
          x2={sTip.x}
          y2={sTip.y}
          stroke={palette.second}
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* 中心轴帽 */}
        <circle cx={cx} cy={cy} r="4.2" fill={palette.capFill} stroke={palette.capStroke} strokeWidth="1" />
        <circle cx={cx} cy={cy} r="1.7" fill={palette.dot} />
      </svg>
      </div>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {popoverPos ? (
                <div
                  style={{
                    position: 'fixed',
                    left: `${popoverPos.left}px`,
                    top: `${popoverPos.top}px`,
                    transform: 'translateY(-50%)',
                    zIndex: 90,
                    pointerEvents: 'none'
                  }}
                >
                  <motion.div
                    initial={{ opacity: 0, x: -4, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -4, scale: 0.96 }}
                    transition={SPRING_PANEL}
                    role="tooltip"
                    style={{
                      background: 'var(--surface)',
                      color: 'var(--ink-1)',
                      boxShadow: 'var(--elevation-pop)',
                      borderRadius: '12px',
                      padding: '8px 12px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: palette.dot }}
                      />
                      <span className="text-[14px] font-bold leading-none tracking-[0.02em] tabular-nums">
                        {timeText}
                      </span>
                    </div>
                    <div
                      className="mt-1 text-[11px] leading-none tabular-nums"
                      style={{ color: 'var(--ink-3)' }}
                    >
                      {dateText} · {weekdayText}
                    </div>
                  </motion.div>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  )
}

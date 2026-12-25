import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  removeApiTrace,
  toggleApiTrace,
  useApiTraceState,
  type ApiTraceEntry
} from '@/lib/api-trace'
import { SPRING_PANEL } from '@/lib/motion'

function TraceCard({ item }: { item: ApiTraceEntry }) {
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    if (hovered) return
    const ms = item.ok ? 4500 : 7500
    const timer = window.setTimeout(() => {
      removeApiTrace(item.id)
    }, ms)
    return () => window.clearTimeout(timer)
  }, [hovered, item.id, item.ok])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={SPRING_PANEL}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-auto w-[336px] max-w-[calc(100vw-24px)] rounded-[14px] bg-white/82 p-3 ring-1 ring-inset ring-white/75 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)] dark:bg-[#16161a]/84 dark:ring-white/10 dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.72)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
              item.ok
                ? 'bg-emerald-500/14 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                : 'bg-rose-500/14 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
            }`}
          >
            <Ico name={item.ok ? 'check' : 'shield'} size={12} />
          </span>
          <span className="truncate text-[12.5px] font-semibold text-[var(--neutral-12)]">
            {item.ok ? '后端接口已连通' : `接口异常 (${item.status || '网络失败'})`}
          </span>
          <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--neutral-11)]">
            {item.durationMs}ms
          </span>
        </div>
        <button
          type="button"
          aria-label="关闭提示"
          onClick={() => removeApiTrace(item.id)}
          className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-[12px] text-[var(--neutral-11)] transition-colors hover:bg-black/[0.06] hover:text-[var(--neutral-12)] dark:hover:bg-white/[0.1]"
        >
          ×
        </button>
      </div>

      <div className="mt-2 space-y-1 text-[11.5px] leading-snug">
        <div className="flex items-baseline gap-1.5 text-[var(--neutral-12)]">
          <span className="shrink-0 text-[10.5px] font-medium text-[var(--neutral-11)]">来自</span>
          <span className="truncate font-medium">{item.sourceLabel}</span>
        </div>
        <div className="flex items-baseline gap-1.5 text-[var(--neutral-11)]">
          <span className="shrink-0 text-[10.5px] font-medium">去向</span>
          <span className="truncate font-mono text-[11px]">{item.targetLabel}</span>
        </div>
        {item.detail ? (
          <div
            className={`truncate pt-0.5 text-[11px] ${
              item.ok
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {item.detail}
          </div>
        ) : null}
      </div>
    </motion.div>
  )
}

export default function ApiTraceMonitor() {
  const { enabled, entries } = useApiTraceState()

  return (
    <div className="pointer-events-none fixed top-[68px] right-4 z-[95] hidden flex-col items-end gap-2 sm:flex">
      <button
        type="button"
        onClick={toggleApiTrace}
        className="pointer-events-auto inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-white/75 px-3 text-[11px] font-medium text-[var(--neutral-11)] ring-1 ring-inset ring-black/[0.06] backdrop-blur-xl transition-all hover:text-[var(--neutral-12)] active:scale-[0.985] dark:bg-[#16161a]/78 dark:ring-white/10"
      >
        <Ico name="sliders" size={11} />
        <span>{enabled ? '接口追踪：开' : '接口追踪：关'}</span>
      </button>

      <AnimatePresence initial={false}>
        {enabled
          ? entries.map((item) => <TraceCard key={item.id} item={item} />)
          : null}
      </AnimatePresence>
    </div>
  )
}

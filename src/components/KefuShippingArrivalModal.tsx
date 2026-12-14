import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  ALL_SHIPPING_ITEMS,
  SHIPPING_FOOD_ITEMS,
  SHIPPING_OTHER_ITEMS,
  type ShippingMaterialItem
} from '@/data/kefu-shipping'

function formatIso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseIso(val: string): Date | null {
  const m = val.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

function formatDisplayDate(iso: string): string {
  const d = parseIso(iso)
  if (!d) return iso
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function ArrivalDateField({
  item,
  value,
  autoOpen,
  onChange
}: {
  item: ShippingMaterialItem
  value: string
  autoOpen?: boolean
  onChange: (next: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{
    top?: number
    bottom?: number
    left: number
    flipUp: boolean
  } | null>(null)
  const btnRef = useRef<HTMLButtonElement | null>(null)
  const popRef = useRef<HTMLDivElement | null>(null)

  const parsed = useMemo(() => (value ? parseIso(value) : null), [value])
  const [cursor, setCursor] = useState<Date>(() => parsed ?? new Date())

  const syncPosition = useCallback(() => {
    const el = btnRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const popWidth = 252
    const spaceBelow = window.innerHeight - rect.bottom
    const flipUp = spaceBelow < 285 && rect.top > 285
    const clampedLeft = Math.max(12, Math.min(rect.left, window.innerWidth - popWidth - 12))
    setPos(
      flipUp
        ? { bottom: window.innerHeight - rect.top + 6, left: clampedLeft, flipUp: true }
        : { top: rect.bottom + 6, left: clampedLeft, flipUp: false }
    )
  }, [])

  useEffect(() => {
    if (autoOpen) {
      const t = window.setTimeout(() => {
        syncPosition()
        setOpen(true)
      }, 40)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [autoOpen, syncPosition])

  useLayoutEffect(() => {
    if (!open) return
    syncPosition()
  }, [open, syncPosition])

  useEffect(() => {
    if (!open) return
    if (parsed) setCursor(parsed)
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    const onRelayout = () => syncPosition()
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onRelayout)
    window.addEventListener('scroll', onRelayout, true)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onRelayout)
      window.removeEventListener('scroll', onRelayout, true)
    }
  }, [open, parsed, syncPosition])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7

  return (
    <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-2)] px-3 py-2 transition-colors hover:border-[var(--line)]">
      <span className="shrink-0 text-[12.5px] font-semibold text-[var(--ink)]">{item.label}</span>
      <div className="flex min-w-0 items-center gap-1">
        <button
          ref={btnRef}
          type="button"
          onClick={() => {
            if (!open) syncPosition()
            setOpen((v) => !v)
          }}
          className={`inline-flex h-7.5 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] tabular-nums outline-none transition-colors ${
            open
              ? 'border-[var(--primary)] bg-[var(--surface)] text-[var(--ink)]'
              : value
                ? 'border-blue-500/30 bg-blue-500/10 font-medium text-blue-600 dark:text-blue-300'
                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink-3)] hover:border-[var(--primary)]/50 hover:text-[var(--ink)]'
          }`}
        >
          <Ico name="calendar" size={12} className="shrink-0 opacity-75" />
          <span>{value ? formatDisplayDate(value) : '选择到货时间'}</span>
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            title="清除到货时间"
            className="rounded-md px-1.5 py-1 text-[11px] text-[var(--ink-3)] transition-colors hover:bg-[var(--surface)] hover:text-rose-500"
          >
            清除
          </button>
        ) : null}
      </div>

      {createPortal(
        <AnimatePresence>
          {open && pos ? (
            <motion.div
              ref={popRef}
              key={`arrival-cal-${item.key}`}
              initial={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.flipUp ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              style={{
                position: 'fixed',
                top: pos.top,
                bottom: pos.bottom,
                left: pos.left,
                width: 252
              }}
              className="z-[170] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2.5 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_42px_-10px_rgba(0,0,0,0.72)]"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => setCursor(new Date(year, month - 1, 1))}
                  className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                >
                  <Ico name="chevron-left" size={13} />
                </button>
                <span className="text-[12.5px] font-bold text-[var(--ink)]">
                  {year}年{month + 1}月
                </span>
                <button
                  type="button"
                  onClick={() => setCursor(new Date(year, month + 1, 1))}
                  className="grid h-6 w-6 place-items-center rounded-md text-[var(--ink-2)] hover:bg-[var(--paper-2)]"
                >
                  <Ico name="chevron-right" size={13} />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold text-[var(--ink-3)]">
                {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: offset }).map((_, i) => (
                  <span key={`empty-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const d = new Date(year, month, idx + 1)
                  const iso = formatIso(d)
                  const selected = iso === value
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        onChange(iso)
                        setOpen(false)
                      }}
                      className={`grid h-7 place-items-center rounded-lg text-[11.5px] font-medium tabular-nums transition ${
                        selected
                          ? 'bg-[var(--primary)] font-bold text-white'
                          : 'text-[var(--ink)] hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-[var(--line-soft)] pt-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onChange(formatIso(new Date()))
                    setOpen(false)
                  }}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  今天
                </button>
                {value ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('')
                      setOpen(false)
                    }}
                    className="text-[var(--ink-3)] hover:text-rose-500"
                  >
                    清除日期
                  </button>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}

export interface KefuShippingArrivalModalProps {
  open: boolean
  storeName: string
  initialArrivals?: Record<string, string>
  focusItemKey?: string
  onClose: () => void
  onSave: (nextArrivals: Record<string, string>) => void
}

export function KefuShippingArrivalModal({
  open,
  storeName,
  initialArrivals,
  focusItemKey,
  onClose,
  onSave
}: KefuShippingArrivalModalProps) {
  const [draft, setDraft] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setDraft({ ...(initialArrivals ?? {}) })
  }, [open, initialArrivals])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const filledCount = ALL_SHIPPING_ITEMS.filter((item) => Boolean(draft[item.key]?.trim())).length
  const foodFilled = SHIPPING_FOOD_ITEMS.filter((item) => Boolean(draft[item.key]?.trim())).length
  const otherFilled = SHIPPING_OTHER_ITEMS.filter((item) => Boolean(draft[item.key]?.trim())).length

  const updateItem = (key: string, val: string) => {
    setDraft((prev) => {
      const next = { ...prev }
      if (val.trim()) {
        next[key] = val.trim()
      } else {
        delete next[key]
      }
      return next
    })
  }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="kefu-shipping-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          role="dialog"
          aria-modal="true"
          aria-label="物料到货时间编辑"
          onClick={onClose}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[5px]"
        >
          <motion.div
            key="kefu-shipping-card"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_24px_60px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.72)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="truncate text-[14.5px] font-bold text-[var(--ink)]">
                    物料到货时间 · {storeName}
                  </h4>
                  <span className="shrink-0 rounded-full bg-blue-500/12 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-blue-600 dark:text-blue-300">
                    已填 {filledCount}/{ALL_SHIPPING_ITEMS.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-[var(--ink-3)]">
                  填写各物料到货日期后，将自动展示在「食材」与「其他」分支下
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-2 py-1 text-[12px] text-[var(--ink-3)] transition-colors hover:bg-[var(--paper-2)] hover:text-[var(--ink)]"
              >
                关闭
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-4">
              {/* 食材：常温、冻品 */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink)]">
                    <span
                      className="grid h-5 w-5 place-items-center rounded-[4px] text-white"
                      style={{ backgroundColor: '#fb923c' }}
                    >
                      <Ico name="utensils" size={11} />
                    </span>
                    <span>食材</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--ink-3)]">
                    已填 {foodFilled}/{SHIPPING_FOOD_ITEMS.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SHIPPING_FOOD_ITEMS.map((item) => (
                    <ArrivalDateField
                      key={item.key}
                      item={item}
                      value={draft[item.key] ?? ''}
                      autoOpen={focusItemKey === item.key}
                      onChange={(val) => updateItem(item.key, val)}
                    />
                  ))}
                </div>
              </div>

              {/* 其他：云南仓、餐具、软装、工服、监控、灯具、桌椅 */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ink)]">
                    <span
                      className="grid h-5 w-5 place-items-center rounded-[4px] text-white"
                      style={{ backgroundColor: '#94a3b8' }}
                    >
                      <Ico name="box" size={11} />
                    </span>
                    <span>其他</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--ink-3)]">
                    已填 {otherFilled}/{SHIPPING_OTHER_ITEMS.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SHIPPING_OTHER_ITEMS.map((item) => (
                    <ArrivalDateField
                      key={item.key}
                      item={item}
                      value={draft[item.key] ?? ''}
                      autoOpen={focusItemKey === item.key}
                      onChange={(val) => updateItem(item.key, val)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-5 py-3.5">
              {filledCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setDraft({})}
                  className="text-[12px] font-medium text-[var(--ink-3)] transition-colors hover:text-rose-500"
                >
                  清空已填
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8.5 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--paper-2)] px-3.5 text-[12px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--line-soft)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => onSave(draft)}
                  className="inline-flex h-8.5 items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                >
                  保存
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

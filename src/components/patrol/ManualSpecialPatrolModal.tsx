import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { HandoverSelect } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { usePatrolConfig } from '@/data/patrol-config'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { listAccounts } from '@/utils/auth'

export interface ManualSpecialPatrolModalProps {
  open: boolean
  onClose: () => void
  onConfirm: (payload: {
    store: StoreRecord
    issues: string[]
    supervisorName?: string
    supervisorUsername?: string
    note?: string
  }) => void
}

export function ManualSpecialPatrolModal({
  open,
  onClose,
  onConfirm
}: ManualSpecialPatrolModalProps) {
  const allStores = useStoresStore()
  const patrolConfig = usePatrolConfig()

  const operatingStores = useMemo(
    () => allStores.filter((s) => s.status === '营业中'),
    [allStores]
  )

  const supervisorOptions = useMemo(() => {
    const accounts = listAccounts()
    const opts: Array<{ value: string; label: string; username: string }> = [
      { value: '', label: '暂不指定（进入区域运营待排班）', username: '' }
    ]
    const seen = new Set<string>()
    for (const acc of accounts) {
      if (acc.permission === 'disabled' || acc.permission === 'pending') continue
      const isQuyu =
        !acc.departments ||
        acc.departments.includes('quyu') ||
        acc.departments.includes('compliance') ||
        acc.role === 'region_admin'
      if (!isQuyu) continue
      const name = (acc.displayName || acc.username).trim()
      if (!name || seen.has(name)) continue
      seen.add(name)
      opts.push({ value: name, label: name, username: acc.username })
    }
    return opts
  }, [open])

  const quickFocusPresets = useMemo(() => {
    const titles: string[] = []
    const seen = new Set<string>()
    for (const item of patrolConfig.offlineQscItems ?? []) {
      const t = item.title?.trim()
      if (t && !seen.has(t)) {
        seen.add(t)
        titles.push(t)
      }
      if (titles.length >= 12) break
    }
    return titles
  }, [patrolConfig.offlineQscItems])

  const [storeQuery, setStoreQuery] = useState('')
  const [selectedStoreId, setSelectedStoreId] = useState('')
  const [selectedFocusItems, setSelectedFocusItems] = useState<string[]>([])
  const [customIssue, setCustomIssue] = useState('')
  const [supervisorName, setSupervisorName] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!open) return
    setStoreQuery('')
    setSelectedStoreId('')
    setSelectedFocusItems([])
    setCustomIssue('')
    setSupervisorName('')
    setNote('')
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase()
    if (!q) return operatingStores.slice(0, 30)
    return operatingStores
      .filter((s) =>
        [s.name, s.province, s.city, s.regionalManager]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 30)
  }, [operatingStores, storeQuery])

  const selectedStore = useMemo(
    () => operatingStores.find((s) => s.id === selectedStoreId) ?? null,
    [operatingStores, selectedStoreId]
  )

  const togglePreset = (title: string) => {
    setSelectedFocusItems((prev) =>
      prev.includes(title) ? prev.filter((x) => x !== title) : [...prev, title]
    )
  }

  const handleSubmit = () => {
    if (!selectedStore) return
    const extraLines = customIssue
      .split(/[\n；;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const mergedIssues = Array.from(new Set([...selectedFocusItems, ...extraLines]))
    const matchedSup = supervisorOptions.find((o) => o.value === supervisorName)
    onConfirm({
      store: selectedStore,
      issues: mergedIssues.length > 0 ? mergedIssues : ['稽核专项巡检'],
      supervisorName: supervisorName.trim() || undefined,
      supervisorUsername: matchedSup?.username || undefined,
      note: note.trim() || undefined
    })
    onClose()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="manual-special-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[135] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <motion.div
            key="manual-special-panel"
            variants={MODAL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="下发专项巡检任务"
            className="flex max-h-[88vh] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[24px] bg-[var(--neutral-2)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.35)] sm:rounded-[22px]"
          >
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
              <h3 className="text-[15.5px] font-bold text-[var(--ink)]">下发专项巡检</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--neutral-3)] text-[14px] text-[var(--ink-2)] transition hover:text-[var(--ink)] active:scale-95"
              >
                ×
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* 1. 选择营业中门店 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--ink-2)]">选择门店</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                    营业中 {operatingStores.length} 店
                  </span>
                </div>
                <div className="relative">
                  <Ico
                    name="search"
                    size={13}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-3)]"
                  />
                  <input
                    type="search"
                    value={storeQuery}
                    onChange={(e) => setStoreQuery(e.target.value)}
                    placeholder="搜索门店名称、省市或区域经理…"
                    className="h-9 w-full rounded-[11px] bg-[var(--neutral-3)]/80 pr-3 pl-8.5 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                  />
                </div>
                <div className="max-h-[156px] space-y-1 overflow-y-auto rounded-[14px] bg-[var(--neutral-1)] p-1.5">
                  {filteredStores.length === 0 ? (
                    <div className="py-6 text-center text-[12px] text-[var(--ink-3)]">
                      未找到营业中门店
                    </div>
                  ) : (
                    filteredStores.map((st) => {
                      const active = st.id === selectedStoreId
                      const regionText = [st.province, st.city].filter(Boolean).join(' · ')
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSelectedStoreId(st.id)}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-left transition active:scale-[0.99] ${
                            active
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'text-[var(--ink)] hover:bg-[var(--neutral-3)]/70'
                          }`}
                        >
                          <span className="truncate text-[12.5px] font-semibold">{st.name}</span>
                          <span
                            className={`shrink-0 text-[11px] ${
                              active ? 'opacity-85' : 'text-[var(--ink-3)]'
                            }`}
                          >
                            {regionText || st.regionalManager || ''}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>

              {/* 2. 专项检查重点 */}
              <div className="space-y-2">
                <span className="block text-[12px] font-semibold text-[var(--ink-2)]">
                  专项核查事项
                </span>
                {quickFocusPresets.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {quickFocusPresets.map((title) => {
                      const active = selectedFocusItems.includes(title)
                      return (
                        <button
                          key={title}
                          type="button"
                          onClick={() => togglePreset(title)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition active:scale-95 ${
                            active
                              ? 'bg-[var(--primary)]/14 text-[var(--primary)]'
                              : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {title}
                        </button>
                      )
                    })}
                  </div>
                ) : null}
                <input
                  type="text"
                  value={customIssue}
                  onChange={(e) => setCustomIssue(e.target.value)}
                  placeholder="补充专项内容，多项可用分号分隔…"
                  className="h-9 w-full rounded-[11px] bg-[var(--neutral-3)]/80 px-3 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                />
              </div>

              {/* 3. 指派督导（选填） */}
              <div className="space-y-1.5">
                <span className="block text-[12px] font-semibold text-[var(--ink-2)]">
                  指派执行督导（选填）
                </span>
                <HandoverSelect
                  value={supervisorName}
                  onChange={setSupervisorName}
                  options={supervisorOptions.map((o) => ({ value: o.value, label: o.label }))}
                  placeholder="暂不指定（进入区域运营待排班）"
                />
              </div>

              {/* 4. 专项要求说明（选填） */}
              <div className="space-y-1.5">
                <span className="block text-[12px] font-semibold text-[var(--ink-2)]">
                  专项要求（选填）
                </span>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="填写现场重点复核要求或留照说明…"
                  className="w-full resize-none rounded-[11px] bg-[var(--neutral-3)]/80 px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                />
              </div>
            </div>

            <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--line-soft)] px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="h-9 cursor-pointer rounded-xl bg-[var(--neutral-3)] px-4 text-[12.5px] font-semibold text-[var(--ink-2)] transition hover:text-[var(--ink)]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!selectedStore}
                onClick={handleSubmit}
                className="h-9 cursor-pointer rounded-xl bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45"
              >
                确认下发专项
              </button>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

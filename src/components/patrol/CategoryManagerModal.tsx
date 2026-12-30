import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { toast } from '@/lib/toast'

export interface CategoryManagerModalProps {
  open: boolean
  title: string
  emptyText?: string
  addPlaceholder: string
  categories: QscCategoryDef[]
  getItemCount: (cat: QscCategoryDef) => number
  minCount?: number
  onRename: (key: string, nextLabel: string) => void
  onAdd: (label: string) => boolean | void
  onRequestDelete: (cat: QscCategoryDef) => void
  onClose: () => void
}

export function CategoryManagerModal({
  open,
  title,
  emptyText = '暂无分类',
  addPlaceholder,
  categories,
  getItemCount,
  minCount = 0,
  onRename,
  onAdd,
  onRequestDelete,
  onClose
}: CategoryManagerModalProps) {
  const [draftLabels, setDraftLabels] = useState<Record<string, string>>({})
  const [newLabel, setNewLabel] = useState('')

  useEffect(() => {
    if (!open) return
    const next: Record<string, string> = {}
    for (const c of categories) {
      next[c.key] = c.label
    }
    setDraftLabels(next)
    setNewLabel('')
  }, [open, categories])

  const handleConfirmRename = (cat: QscCategoryDef) => {
    const raw = draftLabels[cat.key] ?? cat.label
    const trimmed = raw.trim()
    if (!trimmed) {
      toast('分类名称不能为空', 'warning')
      setDraftLabels((prev) => ({ ...prev, [cat.key]: cat.label }))
      return
    }
    if (trimmed === cat.label.trim()) return
    if (categories.some((c) => c.key !== cat.key && c.label.trim() === trimmed)) {
      toast('已存在同名分类', 'warning')
      return
    }
    onRename(cat.key, trimmed)
    toast(`已更新为「${trimmed}」`, 'success')
  }

  const handleAddClick = () => {
    const trimmed = newLabel.trim()
    if (!trimmed) {
      toast('请输入新名称', 'warning')
      return
    }
    const ok = onAdd(trimmed)
    if (ok !== false) {
      setNewLabel('')
    }
  }

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key={`cat-mgr-${title}`}
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={onClose}
        >
          <motion.div
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            className="w-full max-w-[480px] rounded-[20px] bg-[var(--surface)] p-5 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.28)] dark:bg-[#1A1A1D] dark:shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-bold text-[var(--min-ink)]">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
              >
                ×
              </button>
            </div>

            <div className="max-h-[320px] space-y-2 overflow-y-auto pr-0.5">
              {categories.length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-[var(--min-ink-3)]">
                  {emptyText}
                </p>
              ) : null}
              {categories.map((cat) => {
                const draft = draftLabels[cat.key] ?? cat.label
                const isDirty = draft.trim() !== cat.label.trim()
                const count = getItemCount(cat)
                const deleteDisabled = categories.length <= minCount
                return (
                  <div
                    key={cat.key}
                    className="flex items-center gap-2 rounded-[11px] bg-[var(--neutral-1)] px-2.5 py-2 dark:bg-[#242428]"
                  >
                    <input
                      type="text"
                      value={draft}
                      maxLength={24}
                      aria-label={`名称 ${cat.label}`}
                      onChange={(e) => {
                        const val = e.target.value
                        setDraftLabels((prev) => ({ ...prev, [cat.key]: val }))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleConfirmRename(cat)
                        }
                      }}
                      className="h-8 min-w-0 flex-1 rounded-[8px] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--min-ink)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25 dark:bg-[#1A1A1D]"
                    />
                    <button
                      type="button"
                      disabled={!isDirty}
                      onClick={() => handleConfirmRename(cat)}
                      className={`inline-flex h-8 shrink-0 items-center justify-center rounded-[8px] px-2.5 text-[12px] font-semibold transition active:scale-[0.98] ${
                        isDirty
                          ? 'cursor-pointer bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95'
                          : 'cursor-not-allowed bg-[var(--neutral-3)]/70 text-[var(--min-ink-3)] opacity-60 dark:bg-white/[0.06]'
                      }`}
                    >
                      确认
                    </button>
                    <span className="w-10 shrink-0 text-right text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                      {count} 项
                    </span>
                    <button
                      type="button"
                      disabled={deleteDisabled}
                      onClick={() => {
                        if (deleteDisabled) {
                          toast(`至少保留 ${minCount} 个分类`, 'warning')
                          return
                        }
                        onRequestDelete(cat)
                      }}
                      aria-label={`删除${cat.label}`}
                      className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-[8px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-95 disabled:pointer-events-none disabled:opacity-25"
                    >
                      <Ico name="trash" size={14} />
                    </button>
                  </div>
                )
              })}
            </div>

            <div className="mt-4 flex items-center gap-2 border-t border-[var(--line-soft)] pt-3.5">
              <input
                type="text"
                value={newLabel}
                maxLength={24}
                placeholder={addPlaceholder}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddClick()
                  }
                }}
                className="h-9 min-w-0 flex-1 rounded-[10px] bg-[var(--neutral-1)] px-3 text-[13px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)] focus:ring-2 focus:ring-[var(--primary)]/25 dark:bg-[#242428]"
              />
              <button
                type="button"
                onClick={handleAddClick}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-[10px] bg-[var(--primary)] px-3.5 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
              >
                <Ico name="plus" size={13} />
                <span>添加</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}

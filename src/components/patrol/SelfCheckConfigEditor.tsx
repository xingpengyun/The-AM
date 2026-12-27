import { useState } from 'react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import type { PatrolTemplateItem } from '@/data/patrol-config'
import { toast } from '@/lib/toast'

export interface SelfCheckConfigEditorProps {
  items: PatrolTemplateItem[]
  placeholderText: string
  onChange: (next: PatrolTemplateItem[]) => void
  onCommitSave: () => void
}

function formatScoreChip(v: number): string {
  return v > 0 ? `+${v}` : String(v)
}

function scoreChipClass(v: number): string {
  if (v < 0) return 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
  if (v >= 3) return 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
  if (v >= 2) return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
  if (v > 0) return 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
  return 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] dark:bg-[#242428]'
}

function parseScoreInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/分$/u, '')
  if (!cleaned) return null
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < -100 || num > 100) return null
  return Math.round(num * 10) / 10
}

function isNotApplicableKeyword(raw: string): boolean {
  const s = raw.trim()
  return s === '不适用' || s === '不合适' || s === '不适合' || s.toUpperCase() === 'N/A'
}

export function SelfCheckConfigEditor({
  items,
  placeholderText,
  onChange,
  onCommitSave
}: SelfCheckConfigEditorProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editScoreDraft, setEditScoreDraft] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{ idx: number; item: PatrolTemplateItem } | null>(null)

  /* 底部新增行状态 */
  const [newGroup, setNewGroup] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newRequirePhoto, setNewRequirePhoto] = useState(true)
  const [newPhotoCount, setNewPhotoCount] = useState(1)
  const [newScores, setNewScores] = useState<number[]>([0, -1, -2])
  const [newAllowNA, setNewAllowNA] = useState(true)
  const [newScoreDraft, setNewScoreDraft] = useState('')

  const copyPrevScoresToItem = (idx: number) => {
    if (idx <= 0) return
    const prevItem = items[idx - 1]
    if (!prevItem) return
    updateItem(idx, {
      scoreOptions: prevItem.scoreOptions ? [...prevItem.scoreOptions] : undefined,
      allowNotApplicable: Boolean(prevItem.allowNotApplicable)
    })
    toast(`已套用「${prevItem.group}」的打分设置`, 'success')
  }

  const copyLastScoresToNew = () => {
    const lastItem = items[items.length - 1]
    if (!lastItem) return
    setNewScores(lastItem.scoreOptions ? [...lastItem.scoreOptions] : [])
    setNewAllowNA(Boolean(lastItem.allowNotApplicable))
    toast(`已套用「${lastItem.group}」的打分设置`, 'success')
  }

  const updateItem = (idx: number, patch: Partial<PatrolTemplateItem>) => {
    onChange(items.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const handleMove = (idx: number, delta: -1 | 1) => {
    const target = idx + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(idx, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  const addScoreToItem = (idx: number) => {
    if (isNotApplicableKeyword(editScoreDraft)) {
      updateItem(idx, { allowNotApplicable: true })
      setEditScoreDraft('')
      return
    }
    const val = parseScoreInput(editScoreDraft)
    if (val === null) {
      toast('请输入有效分值（如 -2、0、2）或「不适用」', 'warning')
      return
    }
    const curr = items[idx]?.scoreOptions ?? []
    if (curr.includes(val)) {
      toast('该分值按钮已存在', 'warning')
      return
    }
    updateItem(idx, { scoreOptions: [...curr, val].sort((a, b) => b - a) })
    setEditScoreDraft('')
  }

  const removeScoreFromItem = (idx: number, val: number) => {
    const curr = items[idx]?.scoreOptions ?? []
    updateItem(idx, { scoreOptions: curr.filter((s) => s !== val) })
  }

  const addScoreToNew = () => {
    if (isNotApplicableKeyword(newScoreDraft)) {
      setNewAllowNA(true)
      setNewScoreDraft('')
      return
    }
    const val = parseScoreInput(newScoreDraft)
    if (val === null) {
      toast('请输入有效分值（如 -2、0、2）或「不适用」', 'warning')
      return
    }
    if (newScores.includes(val)) {
      toast('该分值按钮已存在', 'warning')
      return
    }
    setNewScores((prev) => [...prev, val].sort((a, b) => b - a))
    setNewScoreDraft('')
  }

  const handleAdd = () => {
    const group = newGroup.trim()
    const title = newTitle.trim()
    if (!group) {
      toast('请输入检查分组', 'warning')
      return
    }
    if (!title) {
      toast('请输入核查标准内容', 'warning')
      return
    }
    const created: PatrolTemplateItem = {
      id: `self-${Date.now()}`,
      group,
      title,
      requirePhoto: newRequirePhoto,
      photoCount: newRequirePhoto ? newPhotoCount : 1,
      scoreOptions: newScores.length > 0 ? [...newScores] : undefined,
      allowNotApplicable: newAllowNA
    }
    onChange([...items, created])
    setNewTitle('')
  }

  return (
    <div className="space-y-3">
      {/* 表头 */}
      <div className="hidden items-center gap-2 border-b border-[var(--line-soft)] px-1 pb-2 text-[11px] font-semibold text-[var(--min-ink-3)] lg:grid lg:grid-cols-[26px_124px_minmax(0,1fr)_96px_170px_auto]">
        <span>#</span>
        <span>检查分组</span>
        <span>核查标准内容</span>
        <span>拍照要求</span>
        <span>打分按钮</span>
        <span className="w-[152px] text-right">操作</span>
      </div>

      {/* 列表项 */}
      <div className="divide-y divide-[var(--line-soft)]">
        {items.map((item, idx) => {
          const isEditing = editingId === item.id
          const needPhoto = Boolean(item.requirePhoto)
          const count = item.photoCount ?? 1
          const scores = item.scoreOptions ?? []

          if (isEditing) {
            return (
              <div
                key={item.id}
                className="space-y-3 rounded-[14px] bg-[var(--neutral-1)] p-3.5 my-1.5 dark:bg-[#141416]"
              >
                <div className="grid items-center gap-2 sm:grid-cols-[26px_148px_minmax(0,1fr)_auto]">
                  <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={item.group}
                    aria-label="检查分组"
                    onChange={(e) => updateItem(idx, { group: e.target.value })}
                    placeholder="检查分组"
                    className="h-9 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                  />
                  <input
                    type="text"
                    autoFocus
                    value={item.title}
                    aria-label="核查标准内容"
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                    placeholder="核查标准内容"
                    className="h-9 min-w-0 rounded-[9px] border border-[var(--primary)]/60 bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null)
                      setEditScoreDraft('')
                      onCommitSave()
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-[9px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                  >
                    <Ico name="check" size={12} />
                    <span>完成</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pl-0 sm:pl-8">
                  {/* 拍照开关与张数 */}
                  <div className="flex items-center gap-2.5">
                    <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">需拍照</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={needPhoto}
                      onClick={() =>
                        updateItem(idx, {
                          requirePhoto: !needPhoto,
                          photoCount: !needPhoto ? count : item.photoCount
                        })
                      }
                      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        needPhoto ? 'bg-[var(--primary)]' : 'bg-[var(--neutral-5)]'
                      }`}
                    >
                      <span
                        className={`h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                          needPhoto ? 'translate-x-[18px]' : 'translate-x-0'
                        }`}
                      />
                    </button>

                    {needPhoto ? (
                      <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--neutral-7)] bg-[var(--surface)] px-1 py-0.5 dark:bg-[#1f1f23]">
                        <button
                          type="button"
                          onClick={() => updateItem(idx, { photoCount: Math.max(1, count - 1) })}
                          className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
                        >
                          −
                        </button>
                        <span className="min-w-[38px] text-center font-mono text-[12px] font-semibold tabular-nums text-[var(--min-ink)]">
                          {count} 张
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItem(idx, { photoCount: Math.min(9, count + 1) })}
                          className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
                        >
                          +
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* 打分按钮编辑 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">打分按钮</span>
                    {scores.map((s) => (
                      <span
                        key={s}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${scoreChipClass(s)}`}
                      >
                        <span>{formatScoreChip(s)}</span>
                        <button
                          type="button"
                          aria-label={`移除 ${s} 分`}
                          onClick={() => removeScoreFromItem(idx, s)}
                          className="opacity-70 hover:opacity-100"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {item.allowNotApplicable ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
                        <span>不适用</span>
                        <button
                          type="button"
                          aria-label="移除不适用"
                          onClick={() => updateItem(idx, { allowNotApplicable: false })}
                          className="opacity-70 hover:opacity-100"
                        >
                          ×
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updateItem(idx, { allowNotApplicable: true })}
                        className="inline-flex h-6 items-center gap-0.5 rounded-full border border-dashed border-[var(--neutral-7)] px-2 text-[11px] font-semibold text-[var(--min-ink-3)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
                      >
                        + 不适用
                      </button>
                    )}
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editScoreDraft}
                        onChange={(e) => setEditScoreDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addScoreToItem(idx)
                          }
                        }}
                        placeholder="如 -2"
                        className="h-7 w-[64px] rounded-[7px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2 font-mono text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                      />
                      <button
                        type="button"
                        onClick={() => addScoreToItem(idx)}
                        className="inline-flex h-7 items-center gap-0.5 rounded-[7px] bg-[var(--neutral-3)] px-2 text-[11.5px] font-semibold text-[var(--min-ink)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] dark:bg-[#242428]"
                      >
                        <Ico name="plus" size={11} />
                        <span>打分</span>
                      </button>
                      {idx > 0 ? (
                        <button
                          type="button"
                          onClick={() => copyPrevScoresToItem(idx)}
                          className="inline-flex h-7 items-center rounded-[7px] bg-[var(--primary)]/10 px-2.5 text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-[0.98]"
                        >
                          一键套用上一个打分
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            )
          }

          return (
            <div
              key={item.id}
              className="group -mx-2.5 grid items-center gap-2 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-[var(--primary)]/[0.06] lg:grid-cols-[26px_124px_minmax(0,1fr)_96px_170px_auto]"
            >
              <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="truncate text-left text-[12.5px] font-semibold text-[var(--min-ink-2)]">
                {item.group}
              </span>
              <span className="min-w-0 text-left text-[12.5px] text-[var(--min-ink)]">
                {item.title}
              </span>
              <div>
                {needPhoto ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-blue-ink)]">
                    拍照 {count} 张
                  </span>
                ) : (
                  <span className="text-[11.5px] text-[var(--min-ink-3)]">免拍照</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {scores.length > 0 ? (
                  scores.map((s) => (
                    <span
                      key={s}
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${scoreChipClass(s)}`}
                    >
                      {formatScoreChip(s)}
                    </span>
                  ))
                ) : (
                  <span className="text-[11.5px] text-[var(--min-ink-3)]">合格/异常</span>
                )}
                {item.allowNotApplicable ? (
                  <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
                    不适用
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center justify-end gap-0.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id)
                    setEditScoreDraft('')
                  }}
                  className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                >
                  <Ico name="blueprint-pen" size={12} />
                  <span>编辑</span>
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  aria-label="上移"
                  className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                >
                  <Ico name="chevron-down" size={13} className="rotate-180" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  aria-label="下移"
                  className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                >
                  <Ico name="chevron-down" size={13} />
                </button>
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => setPendingDelete({ idx, item })}
                  aria-label="删除"
                  className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                >
                  <Ico name="trash" size={13} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* 底部新增区域 */}
      <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
        <div className="grid items-center gap-2.5 sm:grid-cols-[152px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            placeholder="输入检查分组"
            className="h-9 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleAdd()
              }
            }}
            placeholder={placeholderText}
            className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
          >
            <Ico name="plus" size={13} />
            <span>添加核查项</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {/* 拍照开关与张数 */}
          <div className="flex items-center gap-2.5">
            <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">需拍照</span>
            <button
              type="button"
              role="switch"
              aria-checked={newRequirePhoto}
              onClick={() => setNewRequirePhoto((v) => !v)}
              className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                newRequirePhoto ? 'bg-[var(--primary)]' : 'bg-[var(--neutral-5)]'
              }`}
            >
              <span
                className={`h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  newRequirePhoto ? 'translate-x-[18px]' : 'translate-x-0'
                }`}
              />
            </button>
            {newRequirePhoto ? (
              <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--neutral-7)] bg-[var(--surface)] px-1 py-0.5 dark:bg-[#1f1f23]">
                <button
                  type="button"
                  onClick={() => setNewPhotoCount((c) => Math.max(1, c - 1))}
                  className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
                >
                  −
                </button>
                <span className="min-w-[38px] text-center font-mono text-[12px] font-semibold tabular-nums text-[var(--min-ink)]">
                  {newPhotoCount} 张
                </span>
                <button
                  type="button"
                  onClick={() => setNewPhotoCount((c) => Math.min(9, c + 1))}
                  className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
                >
                  +
                </button>
              </div>
            ) : null}
          </div>

          {/* 打分按钮设置 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">打分按钮</span>
            {newScores.map((s) => (
              <span
                key={s}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${scoreChipClass(s)}`}
              >
                <span>{formatScoreChip(s)}</span>
                <button
                  type="button"
                  aria-label={`移除 ${s} 分`}
                  onClick={() => setNewScores((prev) => prev.filter((x) => x !== s))}
                  className="opacity-70 hover:opacity-100"
                >
                  ×
                </button>
              </span>
            ))}
            {newAllowNA ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
                <span>不适用</span>
                <button
                  type="button"
                  aria-label="移除不适用"
                  onClick={() => setNewAllowNA(false)}
                  className="opacity-70 hover:opacity-100"
                >
                  ×
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setNewAllowNA(true)}
                className="inline-flex h-6 items-center gap-0.5 rounded-full border border-dashed border-[var(--neutral-7)] px-2 text-[11px] font-semibold text-[var(--min-ink-3)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                + 不适用
              </button>
            )}
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                value={newScoreDraft}
                onChange={(e) => setNewScoreDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addScoreToNew()
                  }
                }}
                placeholder="如 -2"
                className="h-7 w-[64px] rounded-[7px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2 font-mono text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
              />
              <button
                type="button"
                onClick={addScoreToNew}
                className="inline-flex h-7 items-center gap-0.5 rounded-[7px] bg-[var(--neutral-3)] px-2 text-[11.5px] font-semibold text-[var(--min-ink)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] dark:bg-[#242428]"
              >
                <Ico name="plus" size={11} />
                <span>打分</span>
              </button>
              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={copyLastScoresToNew}
                  className="inline-flex h-7 items-center rounded-[7px] bg-[var(--primary)]/10 px-2.5 text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-[0.98]"
                >
                  一键套用上一个打分
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title="确认删除该核查项？"
        itemLabel={
          pendingDelete ? `${pendingDelete.item.group} · ${pendingDelete.item.title}` : ''
        }
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          const targetIdx = pendingDelete.idx
          onChange(items.filter((_, i) => i !== targetIdx))
          if (editingId === pendingDelete.item.id) setEditingId(null)
          setPendingDelete(null)
        }}
      />
    </div>
  )
}

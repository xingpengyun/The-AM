import { useState } from 'react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  ItemPhotoScoreControls,
  PhotoRequirementBadge,
  ScoreButtonBadges,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import type { PatrolTemplateItem } from '@/data/patrol-config'
import { toast } from '@/lib/toast'

export interface SelfCheckConfigEditorProps {
  items: PatrolTemplateItem[]
  placeholderText: string
  onChange: (next: PatrolTemplateItem[]) => void
  onCommitSave: () => void
}

export function SelfCheckConfigEditor({
  items,
  placeholderText,
  onChange,
  onCommitSave
}: SelfCheckConfigEditorProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ idx: number; item: PatrolTemplateItem } | null>(null)

  /* 底部新增行状态 */
  const [newGroup, setNewGroup] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newPhotoScore, setNewPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: true,
    photoCount: 1,
    scoreOptions: [1, 0],
    scoreMode: 'pass_fail',
    allowNotApplicable: false
  })

  const copyPrevScoresToItem = (idx: number) => {
    if (idx <= 0) return
    const prevItem = items[idx - 1]
    if (!prevItem) return
    updateItem(idx, {
      scoreOptions: prevItem.scoreOptions ? [...prevItem.scoreOptions] : undefined,
      scoreMode: prevItem.scoreMode,
      allowNotApplicable: Boolean(prevItem.allowNotApplicable)
    })
    toast(`已套用「${prevItem.group}」的打分设置`, 'success')
  }

  const copyLastScoresToNew = () => {
    const lastItem = items[items.length - 1]
    if (!lastItem) return
    setNewPhotoScore((prev) => ({
      ...prev,
      scoreOptions: lastItem.scoreOptions ? [...lastItem.scoreOptions] : undefined,
      scoreMode: lastItem.scoreMode,
      allowNotApplicable: Boolean(lastItem.allowNotApplicable)
    }))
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
      requirePhoto: Boolean(newPhotoScore.requirePhoto),
      photoCount: newPhotoScore.requirePhoto ? (newPhotoScore.photoCount ?? 1) : 1,
      scoreOptions:
        newPhotoScore.scoreOptions && newPhotoScore.scoreOptions.length > 0
          ? [...newPhotoScore.scoreOptions]
          : undefined,
      scoreMode: newPhotoScore.scoreMode,
      allowNotApplicable: Boolean(newPhotoScore.allowNotApplicable)
    }
    onChange([...items, created])
    setNewTitle('')
  }

  return (
    <div className="space-y-2.5">
      {/* 表头 */}
      <div className="hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid lg:grid-cols-[26px_124px_minmax(0,1fr)_92px_168px_156px]">
        <span>#</span>
        <span>检查分组</span>
        <span>核查标准内容</span>
        <span>拍照要求</span>
        <span>打分按钮</span>
        <span className="text-right">操作</span>
      </div>

      {/* 列表项 */}
      <div className="divide-y divide-[var(--line-soft)]">
        {items.map((item, idx) => {
          const isEditing = editingId === item.id
          const needPhoto = Boolean(item.requirePhoto)
          const count = item.photoCount ?? 1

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
                      onCommitSave()
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-[9px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                  >
                    <Ico name="check" size={12} />
                    <span>完成</span>
                  </button>
                </div>

                <div className="pl-0 sm:pl-8">
                  <ItemPhotoScoreControls
                    value={{
                      requirePhoto: item.requirePhoto,
                      photoCount: item.photoCount,
                      scoreOptions: item.scoreOptions,
                      scoreMode: item.scoreMode,
                      allowNotApplicable: item.allowNotApplicable
                    }}
                    onChange={(patch) => updateItem(idx, patch)}
                    onCopyPrevious={idx > 0 ? () => copyPrevScoresToItem(idx) : undefined}
                  />
                </div>
              </div>
            )
          }

          return (
            <div
              key={item.id}
              className="group grid items-center gap-3 rounded-[10px] px-3 py-3 transition-colors hover:bg-[var(--neutral-1)]/75 dark:hover:bg-white/[0.03] lg:grid-cols-[26px_124px_minmax(0,1fr)_92px_168px_156px]"
            >
              <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="truncate text-left text-[12.5px] font-semibold text-[var(--min-ink)]">
                {item.group}
              </span>
              <span className="min-w-0 text-left text-[12.5px] leading-[1.55] text-[var(--min-ink-2)]">
                {item.title}
              </span>
              <div>
                <PhotoRequirementBadge requirePhoto={needPhoto} photoCount={count} />
              </div>
              <ScoreButtonBadges
                scoreOptions={item.scoreOptions}
                scoreMode={item.scoreMode}
                allowNotApplicable={item.allowNotApplicable}
              />
              <div className="flex shrink-0 items-center justify-end gap-0.5 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => setEditingId(item.id)}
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

        <ItemPhotoScoreControls
          value={newPhotoScore}
          onChange={setNewPhotoScore}
          onCopyPrevious={items.length > 0 ? copyLastScoresToNew : undefined}
        />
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

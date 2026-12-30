import { useState } from 'react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  ItemPhotoScoreControls,
  PhotoRequirementBadge,
  RectifyDeadlineBadge,
  ScoreButtonBadges,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import { DIRECT_SUB_CATEGORY, type PatrolTemplateItem } from '@/data/patrol-config'
import { toast } from '@/lib/toast'

export function resolveItemSubCategory(
  item: PatrolTemplateItem,
  subCategories: QscCategoryDef[]
): string {
  if (subCategories.length === 0) return ''
  if (item.subCategory === DIRECT_SUB_CATEGORY) return DIRECT_SUB_CATEGORY
  if (item.subCategory && subCategories.some((c) => c.key === item.subCategory)) {
    return item.subCategory
  }
  for (const cat of subCategories) {
    const prefix = cat.label.trim().slice(0, 2)
    if (prefix.length >= 2 && item.group.includes(prefix)) {
      return cat.key
    }
  }
  return subCategories[0].key
}

export interface SelfCheckConfigEditorProps {
  items: PatrolTemplateItem[]
  placeholderText: string
  /** 当前大类下的全部二级副标题（传入后支持自动归属与编辑时切换所属副标题） */
  subCategories?: QscCategoryDef[]
  /** 若传入具体二级副标题 key，则仅展示该副标题下的检查项且新增时自动归属 */
  activeSubCategory?: string | null
  activeSubCategoryLabel?: string
  /** 是否开启「整改拍照指引」配置（仅企业红线启用） */
  enableRectifyPhotoGuide?: boolean
  /** 仅保留纯对/错判定（门店自检/周清：隐藏分值与整改时效） */
  simplePassFailOnly?: boolean
  /** 允许删除当前分类下的最后一项（例如存在其他一级分类时） */
  allowDeleteLast?: boolean
  onChange: (next: PatrolTemplateItem[]) => void
  onCommitSave: () => void
}

export function SelfCheckConfigEditor({
  items,
  placeholderText,
  subCategories = [],
  activeSubCategory = null,
  activeSubCategoryLabel,
  enableRectifyPhotoGuide = false,
  simplePassFailOnly = false,
  allowDeleteLast = false,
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
    scoreOptions: simplePassFailOnly ? [0, 0] : [1, 0],
    scoreMode: 'pass_fail',
    allowNotApplicable: false,
    ...(simplePassFailOnly ? {} : { rectifyHours: 48 })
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

  const visibleEntries = items
    .map((item, rawIdx) => ({ item, rawIdx }))
    .filter(({ item }) => {
      if (!activeSubCategory) return true
      if (subCategories.length > 0) {
        return resolveItemSubCategory(item, subCategories) === activeSubCategory
      }
      return item.subCategory === activeSubCategory
    })

  const updateItem = (rawIdx: number, patch: Partial<PatrolTemplateItem>) => {
    onChange(items.map((row, i) => (i === rawIdx ? { ...row, ...patch } : row)))
  }

  const handleMove = (rawIdx: number, delta: -1 | 1) => {
    const target = rawIdx + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(rawIdx, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  const handleAdd = () => {
    const group = newGroup.trim() || (activeSubCategoryLabel ?? '')
    const title = newTitle.trim()
    if (!group) {
      toast(simplePassFailOnly ? '请输入检查项' : '请输入检查分组', 'warning')
      return
    }
    if (!title) {
      toast(simplePassFailOnly ? '请输入检查标准/细则' : '请输入核查标准内容', 'warning')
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
          : [0, 0],
      scoreMode: newPhotoScore.scoreMode ?? 'pass_fail',
      allowNotApplicable: Boolean(newPhotoScore.allowNotApplicable),
      ...(simplePassFailOnly ? {} : { rectifyHours: newPhotoScore.rectifyHours ?? 48 }),
      ...(activeSubCategory ? { subCategory: activeSubCategory } : {})
    }
    onChange([...items, created])
    setNewTitle('')
  }

  return (
    <div className="space-y-2.5">
      {/* 表头 */}
      <div
        className={`hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid ${
          simplePassFailOnly
            ? 'lg:grid-cols-[26px_124px_minmax(0,1fr)_86px_140px_148px]'
            : 'lg:grid-cols-[26px_124px_minmax(0,1fr)_86px_156px_78px_148px]'
        }`}
      >
        <span>#</span>
        <span>{simplePassFailOnly ? '检查项' : '检查分组'}</span>
        <span>{simplePassFailOnly ? '检查标准/细则' : '核查标准内容'}</span>
        <span>拍照要求</span>
        <span>判定 / 分值</span>
        {!simplePassFailOnly ? <span>整改时效</span> : null}
        <span className="text-right">操作</span>
      </div>

      {/* 列表项 */}
      <div className="divide-y divide-[var(--line-soft)]">
        {visibleEntries.length === 0 ? (
          <div className="py-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
            暂无检查项，可在下方直接添加
          </div>
        ) : null}
        {visibleEntries.map(({ item, rawIdx }, idx) => {
          const isEditing = editingId === item.id
          const needPhoto = Boolean(item.requirePhoto)
          const count = item.photoCount ?? 1

          if (isEditing) {
            return (
              <div
                key={item.id}
                className="my-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.11),0_2px_8px_-2px_rgba(15,23,42,0.06)] dark:bg-[#1f1f27] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
              >
                <div className="grid items-start gap-2.5 sm:grid-cols-[28px_148px_minmax(0,1fr)_auto]">
                  <span className="mt-1.5 inline-flex h-6 w-7 items-center justify-center rounded-[7px] bg-[var(--primary)]/10 font-mono text-[11px] font-bold tabular-nums text-[var(--primary)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={item.group}
                    aria-label={simplePassFailOnly ? '检查项' : '检查分组'}
                    onChange={(e) => updateItem(rawIdx, { group: e.target.value })}
                    placeholder={simplePassFailOnly ? '检查项' : '检查分组'}
                    className="h-9 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                  />
                  <textarea
                    rows={Math.min(8, Math.max(2, item.title.split('\n').length))}
                    autoFocus
                    value={item.title}
                    aria-label={simplePassFailOnly ? '检查标准/细则' : '核查标准内容'}
                    onChange={(e) => updateItem(rawIdx, { title: e.target.value })}
                    placeholder={simplePassFailOnly ? '检查标准/细则' : '核查标准内容'}
                    className="min-h-[38px] min-w-0 resize-y rounded-[9px] border border-[var(--primary)]/60 bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.55] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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

                <div className="mt-3 space-y-2.5 rounded-[10px] bg-[var(--neutral-1)] px-3.5 py-2.5 sm:ml-[38px] dark:bg-white/[0.04]">
                  <ItemPhotoScoreControls
                    value={{
                      requirePhoto: item.requirePhoto,
                      photoCount: item.photoCount,
                      scoreOptions: item.scoreOptions,
                      scoreMode: item.scoreMode,
                      allowNotApplicable: item.allowNotApplicable,
                      rectifyHours: item.rectifyHours ?? 48
                    }}
                    hideRectifyHours={simplePassFailOnly}
                    onChange={(patch) => updateItem(rawIdx, patch)}
                    onCopyPrevious={rawIdx > 0 ? () => copyPrevScoresToItem(rawIdx) : undefined}
                  />
                  {enableRectifyPhotoGuide ? (
                    <div className="flex flex-col gap-1.5 pt-0.5 sm:flex-row sm:items-center sm:gap-2.5">
                      <span className="shrink-0 text-[12px] font-medium text-[var(--min-ink-2)]">
                        整改拍照指引
                      </span>
                      <input
                        type="text"
                        value={item.rectifyPhotoGuide ?? ''}
                        aria-label="整改拍照指引"
                        onChange={(e) =>
                          updateItem(rawIdx, { rectifyPhotoGuide: e.target.value })
                        }
                        placeholder="输入整改时的拍摄方法，如：拍摄销毁全景照及店长签字确认单"
                        className="h-8 min-w-0 flex-1 rounded-[8px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2.5 text-[12px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            )
          }

          return (
            <div
              key={item.id}
              className={`group grid items-center gap-3 rounded-[10px] px-3 py-3 transition-colors hover:bg-[var(--neutral-1)]/75 dark:hover:bg-white/[0.03] ${
                simplePassFailOnly
                  ? 'lg:grid-cols-[26px_124px_minmax(0,1fr)_86px_140px_148px]'
                  : 'lg:grid-cols-[26px_124px_minmax(0,1fr)_86px_156px_78px_148px]'
              }`}
            >
              <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="truncate text-left text-[12.5px] font-semibold text-[var(--min-ink)]">
                {item.group}
              </span>
              <div className="min-w-0 text-left">
                <p className="whitespace-pre-line text-[12.5px] leading-[1.55] text-[var(--min-ink-2)]">
                  {item.title}
                </p>
                {enableRectifyPhotoGuide && item.rectifyPhotoGuide?.trim() ? (
                  <p className="mt-1 flex items-start gap-1 text-[11.5px] leading-[1.45] text-[var(--primary)]">
                    <Ico name="camera" size={11} className="mt-[3px] shrink-0" />
                    <span>拍照指引：{item.rectifyPhotoGuide.trim()}</span>
                  </p>
                ) : null}
              </div>
              <div>
                <PhotoRequirementBadge requirePhoto={needPhoto} photoCount={count} />
              </div>
              <ScoreButtonBadges
                scoreOptions={item.scoreOptions}
                scoreMode={item.scoreMode}
                allowNotApplicable={item.allowNotApplicable}
              />
              {!simplePassFailOnly ? (
                <div>
                  <RectifyDeadlineBadge hours={item.rectifyHours} />
                </div>
              ) : null}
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
                  disabled={rawIdx === 0}
                  onClick={() => handleMove(rawIdx, -1)}
                  aria-label="上移"
                  className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                >
                  <Ico name="chevron-down" size={13} className="rotate-180" />
                </button>
                <button
                  type="button"
                  disabled={rawIdx === items.length - 1}
                  onClick={() => handleMove(rawIdx, 1)}
                  aria-label="下移"
                  className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                >
                  <Ico name="chevron-down" size={13} />
                </button>
                <button
                  type="button"
                  disabled={!allowDeleteLast && items.length <= 1}
                  onClick={() => setPendingDelete({ idx: rawIdx, item })}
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
        <div className="grid items-start gap-2.5 sm:grid-cols-[152px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            placeholder={simplePassFailOnly ? '输入检查项' : '输入检查分组'}
            className="h-9 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <textarea
            rows={Math.min(6, Math.max(1, newTitle.split('\n').length))}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                handleAdd()
              }
            }}
            placeholder={placeholderText}
            className="min-h-[36px] min-w-0 resize-y rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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
          hideRectifyHours={simplePassFailOnly}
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

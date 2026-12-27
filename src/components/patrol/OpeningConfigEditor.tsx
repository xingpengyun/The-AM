import { useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  ItemPhotoScoreBadges,
  ItemPhotoScoreControls,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import {
  DEFAULT_BASIC_ITEMS,
  DEFAULT_MATERIAL_ITEMS,
  DEFAULT_NOTICE_ITEMS
} from '@/components/OpeningPreForm'
import {
  DEFAULT_DAY2_MGMT_ITEMS,
  DEFAULT_DAY2_OPS_ITEMS,
  DEFAULT_DAY3_MGMT_ITEMS,
  DEFAULT_DAY3_OPS_ITEMS,
  DEFAULT_MGMT_ITEMS,
  DEFAULT_OPS_ITEMS,
  DEFAULT_WRAP_MGMT_ITEMS,
  DEFAULT_WRAP_OPS_ITEMS
} from '@/components/OpeningDayOneForm'
import type {
  OpeningCheckTemplateItem,
  OpeningSectionKey
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

type OpeningStageTab = 'pre' | 'day1' | 'day2' | 'day3' | 'wrap'

interface SectionDef {
  key: OpeningSectionKey
  stage: OpeningStageTab
  label: string
  defaults: OpeningCheckTemplateItem[]
}

const STAGE_TABS: Array<{ key: OpeningStageTab; label: string }> = [
  { key: 'pre', label: '前置' },
  { key: 'day1', label: '下店前' },
  { key: 'day2', label: '开业' },
  { key: 'day3', label: '第二天' },
  { key: 'wrap', label: '离店收尾' }
]

export const OPENING_SECTION_DEFS: SectionDef[] = [
  { key: 'pre_basic', stage: 'pre', label: '01 基础事项确认', defaults: DEFAULT_BASIC_ITEMS },
  { key: 'pre_material', stage: 'pre', label: '02 物料清单确认', defaults: DEFAULT_MATERIAL_ITEMS },
  { key: 'pre_notice', stage: 'pre', label: '03 注意事项确认', defaults: DEFAULT_NOTICE_ITEMS },
  { key: 'day1_ops', stage: 'day1', label: '运营执行项', defaults: DEFAULT_OPS_ITEMS },
  { key: 'day1_mgmt', stage: 'day1', label: '管理核查项', defaults: DEFAULT_MGMT_ITEMS },
  { key: 'day2_ops', stage: 'day2', label: '开业运营项', defaults: DEFAULT_DAY2_OPS_ITEMS },
  { key: 'day2_mgmt', stage: 'day2', label: '开业管理项', defaults: DEFAULT_DAY2_MGMT_ITEMS },
  { key: 'day3_ops', stage: 'day3', label: '第二天运营项', defaults: DEFAULT_DAY3_OPS_ITEMS },
  { key: 'day3_mgmt', stage: 'day3', label: '第二天管理项', defaults: DEFAULT_DAY3_MGMT_ITEMS },
  { key: 'wrap_ops', stage: 'wrap', label: '离店运营收尾', defaults: DEFAULT_WRAP_OPS_ITEMS },
  { key: 'wrap_mgmt', stage: 'wrap', label: '离店管理交接', defaults: DEFAULT_WRAP_MGMT_ITEMS }
]

export function OpeningConfigEditor({
  openingSections,
  onChangeSection,
  onCommitSave
}: {
  openingSections: Partial<Record<OpeningSectionKey, OpeningCheckTemplateItem[]>>
  onChangeSection: (key: OpeningSectionKey, items: OpeningCheckTemplateItem[]) => void
  onCommitSave?: () => void
}) {
  const [stage, setStage] = useState<OpeningStageTab>('pre')
  const stageSections = OPENING_SECTION_DEFS.filter((s) => s.stage === stage)
  const [activeSectionKey, setActiveSectionKey] = useState<OpeningSectionKey>('pre_basic')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [newDefaultText, setNewDefaultText] = useState('')
  const [newPhotoScore, setNewPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: false,
    photoCount: 1,
    scoreOptions: [0, -1, -2],
    allowNotApplicable: true
  })
  const [pendingDelete, setPendingDelete] = useState<{
    idx: number
    item: OpeningCheckTemplateItem
  } | null>(null)

  const effectiveSection =
    stageSections.find((s) => s.key === activeSectionKey) ?? stageSections[0]

  const items =
    openingSections[effectiveSection.key] && openingSections[effectiveSection.key]!.length > 0
      ? openingSections[effectiveSection.key]!
      : effectiveSection.defaults

  const commit = (next: OpeningCheckTemplateItem[]) => {
    onChangeSection(effectiveSection.key, next)
  }

  const handleStageSwitch = (nextStage: OpeningStageTab) => {
    setStage(nextStage)
    setEditingId(null)
    const first = OPENING_SECTION_DEFS.find((s) => s.stage === nextStage)
    if (first) setActiveSectionKey(first.key)
  }

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    commit(next)
  }

  const handleAdd = () => {
    const title = newTitle.trim()
    if (!title) {
      toast('请输入检查项标题', 'warning')
      return
    }
    const nextIdx = items.length + 1
    const formattedTitle = /^\d+\./.test(title) ? title : `${nextIdx}. ${title}`
    commit([
      ...items,
      {
        id: `${effectiveSection.key}-${Date.now()}`,
        title: formattedTitle,
        defaultText: newDefaultText.trim() || formattedTitle,
        requirePhoto: newPhotoScore.requirePhoto,
        photoCount: newPhotoScore.requirePhoto ? (newPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newPhotoScore.scoreOptions && newPhotoScore.scoreOptions.length > 0
            ? [...newPhotoScore.scoreOptions]
            : undefined,
        allowNotApplicable: newPhotoScore.allowNotApplicable
      }
    ])
    setNewTitle('')
    setNewDefaultText('')
  }

  return (
    <div className="space-y-4">
      {/* 阶段页签与当前阶段分组切换：同底面极简文字切换，无灰底槽套娃 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-soft)] pb-3">
        <div className="flex flex-wrap items-center gap-1">
          {STAGE_TABS.map((t) => {
            const active = stage === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => handleStageSwitch(t.key)}
                className={`relative z-10 rounded-[8px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${
                  active
                    ? 'text-[var(--primary)]'
                    : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="opening-stage-tab-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 -z-10 rounded-[8px] bg-[var(--primary)]/10"
                  />
                ) : null}
                {t.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {stageSections.map((sec) => {
            const active = sec.key === effectiveSection.key
            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => {
                  setActiveSectionKey(sec.key)
                  setEditingId(null)
                }}
                className={`inline-flex items-center gap-1.5 text-[12px] font-semibold transition-colors active:scale-[0.985] ${
                  active
                    ? 'text-[var(--min-ink)]'
                    : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                }`}
              >
                <span>{sec.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 检查项列表：同底面极细分割线，点击行或「编辑」按钮直观进入编辑态 */}
      <div className="divide-y divide-[var(--line-soft)]">
        {items.map((item, idx) => {
          const isEditing = editingId === item.id
          return (
            <div
              key={item.id}
              className="group -mx-2.5 rounded-xl px-2.5 py-3 transition-colors hover:bg-[var(--primary)]/[0.06] first:pt-2"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="w-6 shrink-0 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--primary)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={item.title}
                      aria-label="检查项标题"
                      onChange={(e) => {
                        const val = e.target.value
                        commit(items.map((row, i) => (i === idx ? { ...row, title: val } : row)))
                      }}
                      placeholder="检查项标题"
                      className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--primary)]/50 bg-transparent px-3 text-[13px] font-semibold text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        onCommitSave?.()
                      }}
                      className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] bg-[var(--primary)] text-[11.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
                    >
                      <Ico name="check" size={11} />
                      <span>完成</span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label="上移"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                    >
                      <Ico name="chevron-down" size={13} className="rotate-180" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label="下移"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                    >
                      <Ico name="chevron-down" size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => setPendingDelete({ idx, item })}
                      aria-label="删除"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                    >
                      <Ico name="trash" size={13} />
                    </button>
                  </div>
                  <div className="space-y-2.5 pl-8">
                    <textarea
                      rows={Math.min(8, Math.max(2, item.defaultText.split('\n').length))}
                      value={item.defaultText}
                      aria-label="默认核查说明"
                      onChange={(e) => {
                        const val = e.target.value
                        commit(
                          items.map((row, i) => (i === idx ? { ...row, defaultText: val } : row))
                        )
                      }}
                      placeholder="展开后的默认核查说明或标准内容"
                      className="block w-full resize-none rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 py-2 text-[12px] leading-relaxed text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                    />
                    <ItemPhotoScoreControls
                      value={item}
                      onChange={(patch) =>
                        commit(
                          items.map((row, i) => (i === idx ? { ...row, ...patch } : row))
                        )
                      }
                      onCopyPrevious={
                        idx > 0
                          ? () => {
                              const prev = items[idx - 1]
                              if (!prev) return
                              commit(
                                items.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        scoreOptions: prev.scoreOptions
                                          ? [...prev.scoreOptions]
                                          : undefined,
                                        allowNotApplicable: Boolean(prev.allowNotApplicable)
                                      }
                                    : row
                                )
                              )
                              toast('已套用上一项打分设置', 'success')
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 w-6 shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-[var(--min-ink)]">
                        {item.title}
                      </span>
                      <ItemPhotoScoreBadges
                        requirePhoto={item.requirePhoto}
                        photoCount={item.photoCount}
                        scoreOptions={item.scoreOptions}
                        allowNotApplicable={item.allowNotApplicable}
                      />
                    </div>
                    <div className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[var(--min-ink-3)]">
                      {item.defaultText}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(item.id)}
                      className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10 active:scale-[0.97]"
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
              )}
            </div>
          )
        })}
      </div>

      {/* 新增条目：浅灰独立容器 + 拍照与打分配置 */}
      <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={`新增「${effectiveSection.label}」检查项标题`}
            className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
          >
            <Ico name="plus" size={13} />
            <span>添加检查项</span>
          </button>
        </div>
        <input
          type="text"
          value={newDefaultText}
          onChange={(e) => setNewDefaultText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder="可选：填写展开后的默认说明内容"
          className="h-9 w-full rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
        />
        <ItemPhotoScoreControls
          value={newPhotoScore}
          onChange={setNewPhotoScore}
          onCopyPrevious={
            items.length > 0
              ? () => {
                  const last = items[items.length - 1]
                  if (!last) return
                  setNewPhotoScore((prev) => ({
                    ...prev,
                    scoreOptions: last.scoreOptions ? [...last.scoreOptions] : [],
                    allowNotApplicable: Boolean(last.allowNotApplicable)
                  }))
                  toast('已套用上一项打分设置', 'success')
                }
              : undefined
          }
        />
      </div>

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title="确认删除该检查项？"
        itemLabel={pendingDelete?.item.title ?? ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          const targetIdx = pendingDelete.idx
          commit(items.filter((_, i) => i !== targetIdx))
          setPendingDelete(null)
        }}
      />
    </div>
  )
}

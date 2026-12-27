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
  OFFLINE_OPPORTUNITY_GROUPS,
  type OfflineOpportunityDef,
  type OfflineOpportunityGroupKey
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export interface OpportunitiesConfigEditorProps {
  opportunities: OfflineOpportunityDef[]
  onChangeOpportunities: (next: OfflineOpportunityDef[]) => void
  onCommitSave?: () => void
}

export function OpportunitiesConfigEditor({
  opportunities,
  onChangeOpportunities,
  onCommitSave
}: OpportunitiesConfigEditorProps) {
  const [activeOppGroup, setActiveOppGroup] = useState<OfflineOpportunityGroupKey>('cost')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newOppTitle, setNewOppTitle] = useState('')
  const [newOppDesc, setNewOppDesc] = useState('')
  const [newOppPhotoScore, setNewOppPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: false,
    photoCount: 1,
    scoreOptions: [0, -1, -2],
    allowNotApplicable: true
  })
  const [pendingDelete, setPendingDelete] = useState<{
    label: string
    onConfirm: () => void
  } | null>(null)

  const oppGroupMeta =
    OFFLINE_OPPORTUNITY_GROUPS.find((g) => g.key === activeOppGroup) ??
    OFFLINE_OPPORTUNITY_GROUPS[0]
  const visibleOpps = opportunities.filter((item) => item.groupKey === activeOppGroup)

  const handleAddOpp = () => {
    const title = newOppTitle.trim()
    if (!title) {
      toast('请输入机会点名称', 'warning')
      return
    }
    onChangeOpportunities([
      ...opportunities,
      {
        id: `opp-${activeOppGroup}-${Date.now()}`,
        groupKey: activeOppGroup,
        group: oppGroupMeta.title,
        title,
        desc: newOppDesc.trim() || title,
        requirePhoto: newOppPhotoScore.requirePhoto,
        photoCount: newOppPhotoScore.requirePhoto ? (newOppPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newOppPhotoScore.scoreOptions && newOppPhotoScore.scoreOptions.length > 0
            ? [...newOppPhotoScore.scoreOptions]
            : undefined,
        allowNotApplicable: newOppPhotoScore.allowNotApplicable
      }
    ])
    setNewOppTitle('')
    setNewOppDesc('')
  }

  return (
    <div className="space-y-4">
      {/* 机会点 4 大分组切换 */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--line-soft)] pb-3">
        {OFFLINE_OPPORTUNITY_GROUPS.map((grp) => {
          const active = activeOppGroup === grp.key
          return (
            <button
              key={grp.key}
              type="button"
              onClick={() => {
                setActiveOppGroup(grp.key)
                setEditingId(null)
              }}
              className={`relative z-10 rounded-[8px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${
                active
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="special-opp-group-pill"
                  transition={SPRING_PILL}
                  className="absolute inset-0 -z-10 rounded-[8px] bg-[var(--primary)]/10"
                />
              ) : null}
              <span>{grp.title}</span>
            </button>
          )
        })}
      </div>

      {/* 机会点列表 */}
      <div className="space-y-3">
        <div className="divide-y divide-[var(--line-soft)]">
          {visibleOpps.map((item, idx) => {
            const isEditing = editingId === item.id
            return (
              <div
                key={item.id}
                className="group -mx-2.5 rounded-xl px-2.5 py-3 transition-colors hover:bg-[var(--primary)]/[0.06] first:pt-2"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--primary)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        autoFocus
                        value={item.title}
                        aria-label="机会点名称"
                        onChange={(e) => {
                          const val = e.target.value
                          onChangeOpportunities(
                            opportunities.map((row) =>
                              row.id === item.id ? { ...row, title: val } : row
                            )
                          )
                        }}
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
                        disabled={visibleOpps.length <= 1}
                        onClick={() =>
                          setPendingDelete({
                            label: `${item.group} · ${item.title}`,
                            onConfirm: () =>
                              onChangeOpportunities(opportunities.filter((row) => row.id !== item.id))
                          })
                        }
                        aria-label="删除"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                      >
                        <Ico name="trash" size={13} />
                      </button>
                    </div>
                    <div className="space-y-2.5 pl-8">
                      <textarea
                        rows={2}
                        value={item.desc}
                        aria-label="机会点判定说明"
                        onChange={(e) => {
                          const val = e.target.value
                          onChangeOpportunities(
                            opportunities.map((row) =>
                              row.id === item.id ? { ...row, desc: val } : row
                            )
                          )
                        }}
                        className="block w-full resize-none rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 py-2 text-[12px] leading-relaxed text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                      />
                      <ItemPhotoScoreControls
                        value={item}
                        onChange={(patch) =>
                          onChangeOpportunities(
                            opportunities.map((row) =>
                              row.id === item.id ? { ...row, ...patch } : row
                            )
                          )
                        }
                        onCopyPrevious={
                          idx > 0
                            ? () => {
                                const prev = visibleOpps[idx - 1]
                                if (!prev) return
                                onChangeOpportunities(
                                  opportunities.map((row) =>
                                    row.id === item.id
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
                      <div className="mt-1 text-[12px] leading-relaxed text-[var(--min-ink-3)]">
                        {item.desc}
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
                        disabled={visibleOpps.length <= 1}
                        onClick={() =>
                          setPendingDelete({
                            label: `${item.group} · ${item.title}`,
                            onConfirm: () =>
                              onChangeOpportunities(opportunities.filter((row) => row.id !== item.id))
                          })
                        }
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

        {/* 底部新增机会点 */}
        <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newOppTitle}
              onChange={(e) => setNewOppTitle(e.target.value)}
              placeholder={`新增「${oppGroupMeta.title}」机会点名称`}
              className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
            />
            <button
              type="button"
              onClick={handleAddOpp}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
            >
              <Ico name="plus" size={13} />
              <span>添加机会点</span>
            </button>
          </div>
          <input
            type="text"
            value={newOppDesc}
            onChange={(e) => setNewOppDesc(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleAddOpp()
              }
            }}
            placeholder="可选：填写巡店现场判定标准与说明"
            className="h-9 w-full rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <ItemPhotoScoreControls
            value={newOppPhotoScore}
            onChange={setNewOppPhotoScore}
            onCopyPrevious={
              visibleOpps.length > 0
                ? () => {
                    const last = visibleOpps[visibleOpps.length - 1]
                    if (!last) return
                    setNewOppPhotoScore((prev) => ({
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
      </div>

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title="确认删除该检查项？"
        itemLabel={pendingDelete?.label ?? ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          pendingDelete?.onConfirm()
          setPendingDelete(null)
        }}
      />
    </div>
  )
}

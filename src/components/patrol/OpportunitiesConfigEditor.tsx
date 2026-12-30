import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { CategoryManagerModal } from '@/components/patrol/CategoryManagerModal'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  ItemPhotoScoreControls,
  PhotoRequirementBadge,
  RectifyDeadlineBadge,
  ScoreButtonBadges,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  type OfflineOpportunityDef
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export interface OpportunitiesConfigEditorProps {
  opportunities: OfflineOpportunityDef[]
  majorCategories: QscCategoryDef[]
  subCategories: Record<string, QscCategoryDef[]>
  onChangeOpportunities: (next: OfflineOpportunityDef[]) => void
  onChangeMajorCategories: (next: QscCategoryDef[]) => void
  onChangeSubCategories: (major: string, next: QscCategoryDef[]) => void
  onCommitSave?: () => void
}

function resolveOppSub(item: OfflineOpportunityDef, subs: QscCategoryDef[]): string {
  if (subs.length === 0) return ''
  if (item.subCategory === DIRECT_SUB_CATEGORY) return DIRECT_SUB_CATEGORY
  if (item.subCategory && subs.some((c) => c.key === item.subCategory)) {
    return item.subCategory
  }
  return subs[0].key
}

export function OpportunitiesConfigEditor({
  opportunities,
  majorCategories,
  subCategories,
  onChangeOpportunities,
  onChangeMajorCategories,
  onChangeSubCategories,
  onCommitSave
}: OpportunitiesConfigEditorProps) {
  const resolvedMajors = useMemo(
    () =>
      majorCategories.length > 0 ? majorCategories : DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES,
    [majorCategories]
  )

  const [activeOppGroup, setActiveOppGroup] = useState<string>(
    resolvedMajors[0]?.key ?? 'cost'
  )
  const effectiveMajor = resolvedMajors.some((m) => m.key === activeOppGroup)
    ? activeOppGroup
    : (resolvedMajors[0]?.key ?? 'cost')
  const currentSubs = useMemo(
    () => subCategories[effectiveMajor] ?? [],
    [subCategories, effectiveMajor]
  )
  const [activeSub, setActiveSub] = useState<string>('')
  const effectiveSub =
    currentSubs.length === 0
      ? ''
      : activeSub === DIRECT_SUB_CATEGORY || currentSubs.some((c) => c.key === activeSub)
        ? activeSub
        : currentSubs[0].key

  useEffect(() => {
    if (currentSubs.length === 0) {
      if (activeSub !== '') setActiveSub('')
    } else if (
      activeSub !== DIRECT_SUB_CATEGORY &&
      !currentSubs.some((c) => c.key === activeSub)
    ) {
      setActiveSub(currentSubs[0].key)
    }
  }, [currentSubs, activeSub])

  const [majorManagerOpen, setMajorManagerOpen] = useState(false)
  const [subManagerOpen, setSubManagerOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newOppTitle, setNewOppTitle] = useState('')
  const [newOppDesc, setNewOppDesc] = useState('')
  const [newOppPhotoScore, setNewOppPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: false,
    photoCount: 1,
    scoreOptions: [0, 0],
    scoreMode: 'pass_fail',
    allowNotApplicable: false,
    rectifyHours: 48
  })
  const [pendingDelete, setPendingDelete] = useState<{
    title: string
    label: string
    onConfirm: () => void
  } | null>(null)

  const currentMajorMeta =
    resolvedMajors.find((g) => g.key === effectiveMajor) ?? resolvedMajors[0]
  const currentMajorOpps = opportunities.filter((item) => item.groupKey === effectiveMajor)
  const visibleOpps =
    currentSubs.length === 0
      ? currentMajorOpps
      : currentMajorOpps.filter((item) => resolveOppSub(item, currentSubs) === effectiveSub)

  const handleAddOpp = () => {
    const title = newOppTitle.trim()
    if (!title) {
      toast('请输入机会点名称', 'warning')
      return
    }
    onChangeOpportunities([
      ...opportunities,
      {
        id: `opp-${effectiveMajor}-${Date.now()}`,
        groupKey: effectiveMajor,
        group: currentMajorMeta?.label ?? '',
        ...(currentSubs.length > 0 ? { subCategory: effectiveSub } : {}),
        title,
        desc: newOppDesc.trim() || title,
        requirePhoto: newOppPhotoScore.requirePhoto,
        photoCount: newOppPhotoScore.requirePhoto ? (newOppPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newOppPhotoScore.scoreOptions && newOppPhotoScore.scoreOptions.length > 0
            ? [...newOppPhotoScore.scoreOptions]
            : undefined,
        scoreMode: newOppPhotoScore.scoreMode ?? 'pass_fail',
        allowNotApplicable: newOppPhotoScore.allowNotApplicable,
        rectifyHours: newOppPhotoScore.rectifyHours ?? 48
      }
    ])
    setNewOppTitle('')
    setNewOppDesc('')
  }

  const handleAddMajorCategory = (rawLabel: string): boolean => {
    const label = rawLabel.trim()
    if (!label) {
      toast('请输入新分类名称', 'warning')
      return false
    }
    if (resolvedMajors.some((m) => m.label.trim() === label)) {
      toast('已存在同名分类', 'warning')
      return false
    }
    const key = `opp-m-${Date.now().toString(36)}`
    onChangeMajorCategories([...resolvedMajors, { key, label }])
    onChangeSubCategories(key, [])
    setActiveOppGroup(key)
    setActiveSub('')
    setEditingId(null)
    toast(`已添加分类「${label}」`, 'success')
    return true
  }

  const handleAddSubCategory = (rawLabel: string): boolean => {
    const label = rawLabel.trim()
    if (!label) {
      toast('请输入新子分类名称', 'warning')
      return false
    }
    if (currentSubs.some((c) => c.label.trim() === label)) {
      toast('已存在同名子分类', 'warning')
      return false
    }
    const key = `opp-sub-${Date.now().toString(36)}`
    if (currentSubs.length === 0) {
      onChangeOpportunities(
        opportunities.map((item) =>
          item.groupKey === effectiveMajor && !item.subCategory
            ? { ...item, subCategory: DIRECT_SUB_CATEGORY }
            : item
        )
      )
    }
    onChangeSubCategories(effectiveMajor, [...currentSubs, { key, label }])
    setActiveSub(key)
    toast(`已添加子分类「${label}」`, 'success')
    return true
  }

  return (
    <div className="space-y-4">
      {/* 顶栏：左侧可自定义一级分类分段器 + 管理分类，右侧按需可选二级子分类 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#121215]">
            {resolvedMajors.map((grp) => {
              const active = effectiveMajor === grp.key
              return (
                <button
                  key={grp.key}
                  type="button"
                  onClick={() => {
                    setActiveOppGroup(grp.key)
                    setActiveSub('')
                    setEditingId(null)
                  }}
                  className={`relative z-10 cursor-pointer rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--min-ink)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="special-opp-group-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 -z-10 rounded-[8px] bg-[var(--surface)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[#24242a] dark:shadow-none"
                    />
                  ) : null}
                  <span>{grp.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setMajorManagerOpen(true)}
            title="管理分类"
            aria-label="管理分类"
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink)] active:scale-[0.985] dark:hover:bg-white/[0.06]"
          >
            <Ico name="settings" size={12} />
            <span>管理分类</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {currentSubs.length === 0 ? (
            <button
              type="button"
              onClick={() => setSubManagerOpen(true)}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink)] active:scale-[0.985] dark:hover:bg-white/[0.06]"
            >
              <Ico name="plus" size={12} />
              <span>添加子分类</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveSub(DIRECT_SUB_CATEGORY)
                  setEditingId(null)
                }}
                className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                  effectiveSub === DIRECT_SUB_CATEGORY
                    ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                    : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span>通用</span>
              </button>
              {currentSubs.map((cat) => {
                const active = effectiveSub === cat.key
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setActiveSub(cat.key)
                      setEditingId(null)
                    }}
                    className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                      active
                        ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{cat.label}</span>
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => setSubManagerOpen(true)}
                title="管理子分类"
                aria-label="管理子分类"
                className="ml-0.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink)] active:scale-[0.985] dark:hover:bg-white/[0.06]"
              >
                <Ico name="settings" size={12} />
                <span>管理子分类</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 统一表头 + 机会点列表 */}
      <div className="space-y-2.5">
        <div className="hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid lg:grid-cols-[26px_176px_minmax(0,1fr)_86px_156px_78px_92px]">
          <span>#</span>
          <span>机会点名称</span>
          <span>判定说明</span>
          <span>拍照要求</span>
          <span>判定 / 分值</span>
          <span>整改时效</span>
          <span className="text-right">操作</span>
        </div>

        <div className="divide-y divide-[var(--line-soft)]">
          {visibleOpps.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
              暂无机会点，可在下方直接添加
            </div>
          ) : null}
          {visibleOpps.map((item, idx) => {
            const isEditing = editingId === item.id
            if (isEditing) {
              return (
                <div
                  key={item.id}
                  className="my-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.11),0_2px_8px_-2px_rgba(15,23,42,0.06)] dark:bg-[#1f1f27] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  <div className="grid items-start gap-2.5 sm:grid-cols-[28px_176px_minmax(0,1fr)_auto]">
                    <span className="mt-1.5 inline-flex h-6 w-7 items-center justify-center rounded-[7px] bg-[var(--primary)]/10 font-mono text-[11px] font-bold tabular-nums text-[var(--primary)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={item.title}
                      aria-label="机会点名称"
                      placeholder="机会点名称"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeOpportunities(
                          opportunities.map((row) =>
                            row.id === item.id ? { ...row, title: val } : row
                          )
                        )
                      }}
                      className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                    />
                    <textarea
                      rows={Math.min(8, Math.max(2, item.desc.split('\n').length))}
                      value={item.desc}
                      aria-label="判定说明"
                      placeholder="巡店现场判定标准与说明"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeOpportunities(
                          opportunities.map((row) =>
                            row.id === item.id ? { ...row, desc: val } : row
                          )
                        )
                      }}
                      className="min-h-[38px] min-w-0 resize-y rounded-[9px] border border-[var(--primary)]/50 bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.55] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        onCommitSave?.()
                      }}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-[9px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                    >
                      <Ico name="check" size={12} />
                      <span>完成</span>
                    </button>
                  </div>

                  <div className="mt-3 rounded-[10px] bg-[var(--neutral-1)] px-3.5 py-2.5 sm:ml-[38px] dark:bg-white/[0.04]">
                    <ItemPhotoScoreControls
                      value={{
                        ...item,
                        rectifyHours: item.rectifyHours ?? 48
                      }}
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
                                        scoreMode: prev.scoreMode,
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
              )
            }

            return (
              <div
                key={item.id}
                className="group grid items-center gap-3 rounded-[10px] px-3 py-3 transition-colors hover:bg-[var(--neutral-1)]/75 dark:hover:bg-white/[0.03] lg:grid-cols-[26px_176px_minmax(0,1fr)_86px_156px_78px_92px]"
              >
                <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 text-left text-[12.5px] font-semibold text-[var(--min-ink)]">
                  {item.title}
                </span>
                <span className="min-w-0 whitespace-pre-line text-left text-[12.5px] leading-[1.55] text-[var(--min-ink-2)]">
                  {item.desc}
                </span>
                <div>
                  <PhotoRequirementBadge
                    requirePhoto={item.requirePhoto}
                    photoCount={item.photoCount}
                  />
                </div>
                <ScoreButtonBadges
                  scoreOptions={item.scoreOptions}
                  scoreMode={item.scoreMode}
                  allowNotApplicable={item.allowNotApplicable}
                />
                <div>
                  <RectifyDeadlineBadge hours={item.rectifyHours} />
                </div>
                <div className="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditingId(item.id)}
                    className="inline-flex h-7 w-[58px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                  >
                    <Ico name="blueprint-pen" size={11} />
                    <span>编辑</span>
                  </button>
                  <button
                    type="button"
                    disabled={opportunities.length <= 1}
                    onClick={() =>
                      setPendingDelete({
                        title: '确认删除该机会点？',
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
            )
          })}
        </div>
      </div>

      {/* 底部新增机会点 */}
      <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
        <div className="grid items-start gap-2.5 sm:grid-cols-[176px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newOppTitle}
            onChange={(e) => setNewOppTitle(e.target.value)}
            placeholder="输入机会点名称"
            className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <textarea
            rows={Math.min(6, Math.max(1, newOppDesc.split('\n').length))}
            value={newOppDesc}
            onChange={(e) => setNewOppDesc(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                handleAddOpp()
              }
            }}
            placeholder={`输入「${currentMajorMeta?.label ?? ''}」判定标准与说明`}
            className="min-h-[36px] min-w-0 resize-y rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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
                    scoreMode: last.scoreMode,
                    allowNotApplicable: Boolean(last.allowNotApplicable)
                  }))
                  toast('已套用上一项打分设置', 'success')
                }
              : undefined
          }
        />
      </div>

      <CategoryManagerModal
        open={majorManagerOpen}
        title="管理分类"
        addPlaceholder="输入新分类名称"
        categories={resolvedMajors}
        minCount={1}
        getItemCount={(major) => opportunities.filter((o) => o.groupKey === major.key).length}
        onRename={(key, nextLabel) => {
          onChangeMajorCategories(
            resolvedMajors.map((m) => (m.key === key ? { ...m, label: nextLabel } : m))
          )
          onChangeOpportunities(
            opportunities.map((o) => (o.groupKey === key ? { ...o, group: nextLabel } : o))
          )
        }}
        onAdd={handleAddMajorCategory}
        onRequestDelete={(major) => {
          setPendingDelete({
            title: '确认删除该分类？',
            label: major.label,
            onConfirm: () => {
              const nextMajors = resolvedMajors.filter((m) => m.key !== major.key)
              const fallback = nextMajors[0]
              if (!fallback) return
              const fallbackHasSubs = (subCategories[fallback.key]?.length ?? 0) > 0
              onChangeOpportunities(
                opportunities.map((o) => {
                  if (o.groupKey !== major.key) return o
                  const { subCategory: _s, ...rest } = o
                  return {
                    ...rest,
                    groupKey: fallback.key,
                    group: fallback.label,
                    ...(fallbackHasSubs ? { subCategory: DIRECT_SUB_CATEGORY } : {})
                  }
                })
              )
              onChangeMajorCategories(nextMajors)
              if (effectiveMajor === major.key) {
                setActiveOppGroup(fallback.key)
                setActiveSub(fallbackHasSubs ? (subCategories[fallback.key]?.[0]?.key ?? '') : '')
              }
            }
          })
        }}
        onClose={() => setMajorManagerOpen(false)}
      />

      <CategoryManagerModal
        open={subManagerOpen}
        title={`管理子分类 · ${currentMajorMeta?.label ?? ''}`}
        emptyText="暂无子分类"
        addPlaceholder="输入新子分类名称"
        categories={currentSubs}
        minCount={0}
        getItemCount={(cat) =>
          currentMajorOpps.filter((item) => resolveOppSub(item, currentSubs) === cat.key).length
        }
        onRename={(key, nextLabel) =>
          onChangeSubCategories(
            effectiveMajor,
            currentSubs.map((c) => (c.key === key ? { ...c, label: nextLabel } : c))
          )
        }
        onAdd={handleAddSubCategory}
        onRequestDelete={(cat) => {
          const count = currentMajorOpps.filter(
            (item) => resolveOppSub(item, currentSubs) === cat.key
          ).length
          setPendingDelete({
            title: '确认删除该子分类？',
            label: cat.label,
            onConfirm: () => {
              const nextSubs = currentSubs.filter((c) => c.key !== cat.key)
              const hadItems = count > 0
              onChangeOpportunities(
                opportunities.map((item) => {
                  if (item.groupKey !== effectiveMajor) return item
                  if (nextSubs.length === 0) {
                    const { subCategory: _s, ...rest } = item
                    return rest
                  }
                  if (item.subCategory === DIRECT_SUB_CATEGORY) return item
                  if (resolveOppSub(item, currentSubs) === cat.key) {
                    return { ...item, subCategory: DIRECT_SUB_CATEGORY }
                  }
                  return item
                })
              )
              onChangeSubCategories(effectiveMajor, nextSubs)
              if (nextSubs.length === 0) {
                setActiveSub('')
              } else if (effectiveSub === cat.key) {
                setActiveSub(hadItems ? DIRECT_SUB_CATEGORY : nextSubs[0].key)
              }
            }
          })
        }}
        onClose={() => setSubManagerOpen(false)}
      />

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title ?? '确认删除该机会点？'}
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

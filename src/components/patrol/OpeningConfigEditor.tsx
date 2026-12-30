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
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_OPENING_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  type OpeningCheckTemplateItem,
  type OpeningSectionKey
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

interface SectionDef {
  key: OpeningSectionKey
  stage: 'pre' | 'day1' | 'day2' | 'day3' | 'wrap'
  label: string
  defaults: OpeningCheckTemplateItem[]
}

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

const DEFAULT_ITEMS_BY_SECTION: Record<string, OpeningCheckTemplateItem[]> = Object.fromEntries(
  OPENING_SECTION_DEFS.map((d) => [d.key, d.defaults])
)

export function OpeningConfigEditor({
  openingSections,
  majorCategories,
  subCategories,
  onChangeSection,
  onChangeMajorCategories,
  onChangeSubCategories,
  onCommitSave
}: {
  openingSections: Record<string, OpeningCheckTemplateItem[]>
  majorCategories: QscCategoryDef[]
  subCategories: Record<string, QscCategoryDef[]>
  onChangeSection: (key: string, items: OpeningCheckTemplateItem[]) => void
  onChangeMajorCategories: (next: QscCategoryDef[]) => void
  onChangeSubCategories: (major: string, next: QscCategoryDef[]) => void
  onCommitSave?: () => void
}) {
  const resolvedMajors = useMemo(
    () =>
      majorCategories.length > 0 ? majorCategories : DEFAULT_OPENING_MAJOR_CATEGORIES,
    [majorCategories]
  )

  const [stage, setStage] = useState<string>(resolvedMajors[0]?.key ?? 'pre')
  const effectiveMajor = resolvedMajors.some((m) => m.key === stage)
    ? stage
    : (resolvedMajors[0]?.key ?? 'pre')
  const currentSubs = useMemo(
    () => subCategories[effectiveMajor] ?? [],
    [subCategories, effectiveMajor]
  )
  const [activeSubKey, setActiveSubKey] = useState<string>('')
  const effectiveSubKey =
    currentSubs.length === 0
      ? DIRECT_SUB_CATEGORY
      : activeSubKey === DIRECT_SUB_CATEGORY || currentSubs.some((c) => c.key === activeSubKey)
        ? activeSubKey
        : currentSubs[0].key

  useEffect(() => {
    if (currentSubs.length === 0) {
      if (activeSubKey !== '') setActiveSubKey('')
    } else if (
      activeSubKey !== DIRECT_SUB_CATEGORY &&
      !currentSubs.some((c) => c.key === activeSubKey)
    ) {
      setActiveSubKey(currentSubs[0].key)
    }
  }, [currentSubs, activeSubKey])

  const [majorManagerOpen, setMajorManagerOpen] = useState(false)
  const [subManagerOpen, setSubManagerOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [newDefaultText, setNewDefaultText] = useState('')
  const [newPhotoScore, setNewPhotoScore] = useState<PhotoScoreFields>({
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

  const getSectionItems = (storageKey: string): OpeningCheckTemplateItem[] => {
    const saved = openingSections[storageKey]
    if (Array.isArray(saved)) return saved
    return DEFAULT_ITEMS_BY_SECTION[storageKey] ?? []
  }

  const activeStorageKey =
    effectiveSubKey === DIRECT_SUB_CATEGORY ? `${effectiveMajor}__direct` : effectiveSubKey
  const items = getSectionItems(activeStorageKey)

  const currentMajorMeta =
    resolvedMajors.find((m) => m.key === effectiveMajor) ?? resolvedMajors[0]
  const currentScopeLabel =
    effectiveSubKey === DIRECT_SUB_CATEGORY
      ? (currentMajorMeta?.label ?? '')
      : (currentSubs.find((c) => c.key === effectiveSubKey)?.label ?? currentMajorMeta?.label ?? '')

  const countItemsForMajor = (majorKey: string): number => {
    const subs = subCategories[majorKey] ?? []
    let sum = getSectionItems(`${majorKey}__direct`).length
    for (const s of subs) {
      sum += getSectionItems(s.key).length
    }
    return sum
  }

  const commit = (next: OpeningCheckTemplateItem[]) => {
    onChangeSection(activeStorageKey, next)
  }

  const handleStageSwitch = (nextStage: string) => {
    setStage(nextStage)
    setActiveSubKey('')
    setEditingId(null)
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
      toast('请输入检查项名称', 'warning')
      return
    }
    const nextIdx = items.length + 1
    const formattedTitle = /^\d+\./.test(title) ? title : `${nextIdx}. ${title}`
    commit([
      ...items,
      {
        id: `${activeStorageKey}-${Date.now()}`,
        title: formattedTitle,
        defaultText: newDefaultText.trim() || formattedTitle,
        requirePhoto: newPhotoScore.requirePhoto,
        photoCount: newPhotoScore.requirePhoto ? (newPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newPhotoScore.scoreOptions && newPhotoScore.scoreOptions.length > 0
            ? [...newPhotoScore.scoreOptions]
            : undefined,
        scoreMode: newPhotoScore.scoreMode ?? 'pass_fail',
        allowNotApplicable: newPhotoScore.allowNotApplicable,
        rectifyHours: newPhotoScore.rectifyHours ?? 48
      }
    ])
    setNewTitle('')
    setNewDefaultText('')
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
    const key = `op-m-${Date.now().toString(36)}`
    onChangeMajorCategories([...resolvedMajors, { key, label }])
    onChangeSubCategories(key, [])
    setStage(key)
    setActiveSubKey('')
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
    const key = `op-sub-${Date.now().toString(36)}`
    onChangeSubCategories(effectiveMajor, [...currentSubs, { key, label }])
    setActiveSubKey(key)
    toast(`已添加子分类「${label}」`, 'success')
    return true
  }

  const handleDeleteSubCategory = (cat: QscCategoryDef) => {
    setPendingDelete({
      title: '确认删除该子分类？',
      label: cat.label,
      onConfirm: () => {
        const nextSubs = currentSubs.filter((c) => c.key !== cat.key)
        const removedItems = getSectionItems(cat.key)
        const hadItems = removedItems.length > 0
        if (hadItems) {
          const directKey = `${effectiveMajor}__direct`
          onChangeSection(directKey, [...getSectionItems(directKey), ...removedItems])
        }
        onChangeSection(cat.key, [])
        onChangeSubCategories(effectiveMajor, nextSubs)
        if (nextSubs.length === 0) {
          setActiveSubKey('')
        } else if (effectiveSubKey === cat.key) {
          setActiveSubKey(hadItems ? DIRECT_SUB_CATEGORY : nextSubs[0].key)
        }
      }
    })
  }

  return (
    <div className="space-y-4">
      {/* 顶栏：左侧可自定义一级分类分段器 + 管理分类，右侧按需可选二级子分类 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#121215]">
            {resolvedMajors.map((t) => {
              const active = effectiveMajor === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleStageSwitch(t.key)}
                  className={`relative z-10 cursor-pointer rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--min-ink)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="opening-stage-tab-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 -z-10 rounded-[8px] bg-[var(--surface)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[#24242a] dark:shadow-none"
                    />
                  ) : null}
                  <span>{t.label}</span>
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
                  setActiveSubKey(DIRECT_SUB_CATEGORY)
                  setEditingId(null)
                }}
                className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                  effectiveSubKey === DIRECT_SUB_CATEGORY
                    ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                    : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span>通用</span>
              </button>
              {currentSubs.map((sec) => {
                const active = sec.key === effectiveSubKey
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => {
                      setActiveSubKey(sec.key)
                      setEditingId(null)
                    }}
                    className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                      active
                        ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{sec.label}</span>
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

      {/* 统一表头 + 列表 */}
      <div className="space-y-2.5">
        <div className="hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid lg:grid-cols-[26px_176px_minmax(0,1fr)_86px_156px_78px_148px]">
          <span>#</span>
          <span>检查项</span>
          <span>检查标准/细则</span>
          <span>拍照要求</span>
          <span>判定 / 分值</span>
          <span>整改时效</span>
          <span className="text-right">操作</span>
        </div>

        <div className="divide-y divide-[var(--line-soft)]">
          {items.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
              暂无检查项，可在下方直接添加
            </div>
          ) : null}
          {items.map((item, idx) => {
            const isEditing = editingId === item.id
            if (isEditing) {
              return (
                <div
                  key={item.id}
                  className="my-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.11),0_2px_8px_-2px_rgba(15,23,42,0.06)] dark:bg-[#1f1f27] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  <div className="grid items-center gap-2.5 sm:grid-cols-[28px_minmax(0,1fr)_auto]">
                    <span className="inline-flex h-6 w-7 items-center justify-center rounded-[7px] bg-[var(--primary)]/10 font-mono text-[11px] font-bold tabular-nums text-[var(--primary)]">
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
                      className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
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

                  <div className="mt-2.5 sm:ml-[38px]">
                    <textarea
                      rows={Math.min(8, Math.max(2, item.defaultText.split('\n').length))}
                      value={item.defaultText}
                      aria-label="检查标准/细则"
                      onChange={(e) => {
                        const val = e.target.value
                        commit(
                          items.map((row, i) => (i === idx ? { ...row, defaultText: val } : row))
                        )
                      }}
                      placeholder="展开后的默认核查说明或标准内容"
                      className="block w-full resize-none rounded-[9px] border border-[var(--primary)]/50 bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
                    />
                  </div>

                  <div className="mt-3 rounded-[10px] bg-[var(--neutral-1)] px-3.5 py-2.5 sm:ml-[38px] dark:bg-white/[0.04]">
                    <ItemPhotoScoreControls
                      value={{
                        ...item,
                        rectifyHours: item.rectifyHours ?? 48
                      }}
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
                className="group grid items-center gap-3 rounded-[10px] px-3 py-3 transition-colors hover:bg-[var(--neutral-1)]/75 dark:hover:bg-white/[0.03] lg:grid-cols-[26px_176px_minmax(0,1fr)_86px_156px_78px_148px]"
              >
                <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 text-left text-[12.5px] font-semibold text-[var(--min-ink)]">
                  {item.title}
                </span>
                <span className="min-w-0 whitespace-pre-line text-left text-[12.5px] leading-[1.55] text-[var(--min-ink-2)]">
                  {item.defaultText}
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
                    onClick={() =>
                      setPendingDelete({
                        title: '确认删除该检查项？',
                        label: item.title,
                        onConfirm: () => commit(items.filter((_, i) => i !== idx))
                      })
                    }
                    aria-label="删除"
                    className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96]"
                  >
                    <Ico name="trash" size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 底部新增区域 */}
      <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
        <div className="grid items-start gap-2.5 sm:grid-cols-[176px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="输入检查项"
            className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
          />
          <textarea
            rows={Math.min(6, Math.max(1, newDefaultText.split('\n').length))}
            value={newDefaultText}
            onChange={(e) => setNewDefaultText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                handleAdd()
              }
            }}
            placeholder={`输入「${currentScopeLabel}」检查标准/细则`}
            className="min-h-[36px] min-w-0 resize-y rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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
        getItemCount={(major) => countItemsForMajor(major.key)}
        onRename={(key, nextLabel) =>
          onChangeMajorCategories(
            resolvedMajors.map((m) => (m.key === key ? { ...m, label: nextLabel } : m))
          )
        }
        onAdd={handleAddMajorCategory}
        onRequestDelete={(major) => {
          setPendingDelete({
            title: '确认删除该分类？',
            label: major.label,
            onConfirm: () => {
              const nextMajors = resolvedMajors.filter((m) => m.key !== major.key)
              onChangeMajorCategories(nextMajors)
              if (effectiveMajor === major.key && nextMajors[0]) {
                setStage(nextMajors[0].key)
                setActiveSubKey('')
                setEditingId(null)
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
        getItemCount={(cat) => getSectionItems(cat.key).length}
        onRename={(key, nextLabel) =>
          onChangeSubCategories(
            effectiveMajor,
            currentSubs.map((c) => (c.key === key ? { ...c, label: nextLabel } : c))
          )
        }
        onAdd={handleAddSubCategory}
        onRequestDelete={handleDeleteSubCategory}
        onClose={() => setSubManagerOpen(false)}
      />

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title ?? '确认删除该检查项？'}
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

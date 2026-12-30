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
  formatRectifyHours,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import {
  SelfCheckConfigEditor,
  resolveItemSubCategory
} from '@/components/patrol/SelfCheckConfigEditor'
import type {
  QscCategoryDef,
  QscCategoryKey,
  QscCheckItemDef
} from '@/data/offline-qsc-items'
import {
  DEFAULT_OFFLINE_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  type PatrolTemplateItem
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export function OfflineConfigEditor({
  majorCategories,
  qscCategories,
  subCategories,
  qscItems,
  foodSafetyItems,
  redlineItems,
  storageItems,
  ledgerItems,
  foodSafetyRiskItems,
  customChecklists,
  onChangeMajorCategories,
  onChangeQscCategories,
  onChangeSubCategories,
  onChangeQsc,
  onChangeFoodSafety,
  onChangeRedline,
  onChangeStorage,
  onChangeLedger,
  onChangeFoodSafetyRisk,
  onChangeCustomChecklist,
  onCommitSave
}: {
  majorCategories: QscCategoryDef[]
  qscCategories: QscCategoryDef[]
  subCategories: Record<string, QscCategoryDef[]>
  qscItems: QscCheckItemDef[]
  foodSafetyItems: PatrolTemplateItem[]
  redlineItems: PatrolTemplateItem[]
  storageItems: PatrolTemplateItem[]
  ledgerItems: PatrolTemplateItem[]
  foodSafetyRiskItems: PatrolTemplateItem[]
  customChecklists: Record<string, PatrolTemplateItem[]>
  onChangeMajorCategories: (next: QscCategoryDef[]) => void
  onChangeQscCategories: (next: QscCategoryDef[]) => void
  onChangeSubCategories: (tab: string, next: QscCategoryDef[]) => void
  onChangeQsc: (next: QscCheckItemDef[]) => void
  onChangeFoodSafety: (next: PatrolTemplateItem[]) => void
  onChangeRedline: (next: PatrolTemplateItem[]) => void
  onChangeStorage: (next: PatrolTemplateItem[]) => void
  onChangeLedger: (next: PatrolTemplateItem[]) => void
  onChangeFoodSafetyRisk: (next: PatrolTemplateItem[]) => void
  onChangeCustomChecklist: (tab: string, next: PatrolTemplateItem[]) => void
  onCommitSave?: () => void
}) {
  const resolvedMajors = useMemo(
    () =>
      majorCategories.length > 0 ? majorCategories : DEFAULT_OFFLINE_MAJOR_CATEGORIES,
    [majorCategories]
  )
  const categories = qscCategories
  const [subTab, setSubTab] = useState<string>(resolvedMajors[0]?.key ?? 'qsc')
  const effectiveMajorTab = resolvedMajors.some((m) => m.key === subTab)
    ? subTab
    : (resolvedMajors[0]?.key ?? 'qsc')
  const [activeCategory, setActiveCategory] = useState<QscCategoryKey>(
    categories[0]?.key ?? ''
  )
  const [activeNonQscSub, setActiveNonQscSub] = useState<string>('')
  const [majorManagerOpen, setMajorManagerOpen] = useState(false)
  const [subManagerOpen, setSubManagerOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newQscTitle, setNewQscTitle] = useState('')
  const [newQscStandard, setNewQscStandard] = useState('')

  const currentMajorMeta =
    resolvedMajors.find((m) => m.key === effectiveMajorTab) ?? resolvedMajors[0]
  const currentNonQscKey: string | null =
    effectiveMajorTab === 'qsc' ? null : effectiveMajorTab
  const currentNonQscCategories: QscCategoryDef[] = useMemo(
    () => (currentNonQscKey ? (subCategories[currentNonQscKey] ?? []) : []),
    [currentNonQscKey, subCategories]
  )

  const getItemsForMajor = (key: string): PatrolTemplateItem[] => {
    if (key === 'storage') return storageItems
    if (key === 'food_safety') return foodSafetyItems
    if (key === 'redline') return redlineItems
    if (key === 'ledger') return ledgerItems
    if (key === 'food_safety_risk') return foodSafetyRiskItems
    return customChecklists[key] ?? []
  }

  const setItemsForMajor = (key: string, next: PatrolTemplateItem[]) => {
    if (key === 'storage') {
      onChangeStorage(next)
    } else if (key === 'food_safety') {
      onChangeFoodSafety(next)
    } else if (key === 'redline') {
      onChangeRedline(next)
    } else if (key === 'ledger') {
      onChangeLedger(next)
    } else if (key === 'food_safety_risk') {
      onChangeFoodSafetyRisk(next)
    } else {
      onChangeCustomChecklist(key, next)
    }
  }

  const currentNonQscItems: PatrolTemplateItem[] =
    effectiveMajorTab === 'qsc' ? [] : getItemsForMajor(effectiveMajorTab)
  const activeTabCategories =
    effectiveMajorTab === 'qsc' ? categories : currentNonQscCategories
  const effectiveNonQscSub =
    currentNonQscCategories.length === 0
      ? ''
      : activeNonQscSub === DIRECT_SUB_CATEGORY ||
          currentNonQscCategories.some((c) => c.key === activeNonQscSub)
        ? activeNonQscSub
        : currentNonQscCategories[0].key

  const totalOfflineItemsCount = useMemo(() => {
    let total = 0
    for (const m of resolvedMajors) {
      total += m.key === 'qsc' ? qscItems.length : getItemsForMajor(m.key).length
    }
    return total
  }, [
    resolvedMajors,
    qscItems,
    storageItems,
    foodSafetyItems,
    redlineItems,
    ledgerItems,
    foodSafetyRiskItems,
    customChecklists
  ])

  useEffect(() => {
    if (categories.length === 0) {
      if (activeCategory !== '') setActiveCategory('')
    } else if (
      activeCategory !== DIRECT_SUB_CATEGORY &&
      !categories.some((c) => c.key === activeCategory)
    ) {
      setActiveCategory(categories[0].key)
    }
  }, [categories, activeCategory])

  useEffect(() => {
    if (currentNonQscCategories.length === 0) {
      if (activeNonQscSub !== '') setActiveNonQscSub('')
    } else if (
      activeNonQscSub !== DIRECT_SUB_CATEGORY &&
      !currentNonQscCategories.some((c) => c.key === activeNonQscSub)
    ) {
      setActiveNonQscSub(currentNonQscCategories[0].key)
    }
  }, [currentNonQscCategories, activeNonQscSub])

  const [newQscPhotoScore, setNewQscPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: true,
    photoCount: 1,
    scoreOptions: [1, 0],
    scoreMode: 'pass_fail',
    allowNotApplicable: false,
    rectifyHours: 48
  })
  const [pendingDelete, setPendingDelete] = useState<{
    title?: string
    label: string
    onConfirm: () => void
  } | null>(null)

  const categoryMeta =
    categories.length === 0 || activeCategory === DIRECT_SUB_CATEGORY
      ? { key: DIRECT_SUB_CATEGORY, label: currentMajorMeta?.label ?? 'QSC管控' }
      : (categories.find((c) => c.key === activeCategory) ?? categories[0])
  const visibleQsc =
    categories.length === 0
      ? qscItems
      : activeCategory === DIRECT_SUB_CATEGORY
        ? qscItems.filter((item) => !item.category || item.category === DIRECT_SUB_CATEGORY)
        : qscItems.filter((item) => item.category === activeCategory)

  const handleRenameCategory = (key: string, nextLabel: string) => {
    const trimmed = nextLabel.trim()
    if (effectiveMajorTab === 'qsc') {
      onChangeQscCategories(
        categories.map((c) => (c.key === key ? { ...c, label: nextLabel } : c))
      )
      if (trimmed) {
        onChangeQsc(
          qscItems.map((item) =>
            item.category === key ? { ...item, categoryLabel: trimmed } : item
          )
        )
      }
      return
    }
    if (currentNonQscKey) {
      onChangeSubCategories(
        currentNonQscKey,
        currentNonQscCategories.map((c) => (c.key === key ? { ...c, label: nextLabel } : c))
      )
    }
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
    const key = `off-m-${Date.now().toString(36)}`
    onChangeMajorCategories([...resolvedMajors, { key, label }])
    onChangeSubCategories(key, [])
    setSubTab(key)
    setActiveNonQscSub('')
    setEditingId(null)
    toast(`已添加分类「${label}」`, 'success')
    return true
  }

  const handleAddCategory = (rawLabel: string): boolean => {
    const label = rawLabel.trim()
    if (!label) {
      toast('请输入子分类名称', 'warning')
      return false
    }
    if (activeTabCategories.some((c) => c.label.trim() === label)) {
      toast('已存在同名子分类', 'warning')
      return false
    }
    const key = `cat-${Date.now().toString(36)}`
    if (effectiveMajorTab === 'qsc') {
      if (categories.length === 0) {
        onChangeQsc(
          qscItems.map((item) =>
            item.category === DIRECT_SUB_CATEGORY
              ? item
              : {
                  ...item,
                  category: DIRECT_SUB_CATEGORY,
                  categoryLabel: currentMajorMeta?.label ?? 'QSC管控'
                }
          )
        )
      }
      onChangeQscCategories([...categories, { key, label }])
      setActiveCategory(key)
    } else if (currentNonQscKey) {
      if (currentNonQscCategories.length === 0) {
        const currentItems = getItemsForMajor(currentNonQscKey)
        setItemsForMajor(
          currentNonQscKey,
          currentItems.map((item) =>
            item.subCategory === DIRECT_SUB_CATEGORY || item.subCategory
              ? item
              : { ...item, subCategory: DIRECT_SUB_CATEGORY }
          )
        )
      }
      onChangeSubCategories(currentNonQscKey, [...currentNonQscCategories, { key, label }])
      setActiveNonQscSub(key)
    }
    toast(`已添加子分类「${label}」`, 'success')
    return true
  }

  const countItemsForCategory = (cat: QscCategoryDef): number => {
    if (effectiveMajorTab === 'qsc') {
      return qscItems.filter((item) => item.category === cat.key).length
    }
    return currentNonQscItems.filter(
      (item) => resolveItemSubCategory(item, currentNonQscCategories) === cat.key
    ).length
  }

  const handleRequestDeleteCategory = (cat: QscCategoryDef) => {
    const doDelete = () => {
      if (effectiveMajorTab === 'qsc') {
        const nextCats = categories.filter((c) => c.key !== cat.key)
        if (nextCats.length === 0) {
          onChangeQsc(
            qscItems.map((item) => ({
              ...item,
              category: '',
              categoryLabel: currentMajorMeta?.label ?? 'QSC管控'
            }))
          )
        } else {
          const hadItems = qscItems.some((item) => item.category === cat.key)
          onChangeQsc(
            qscItems.map((item) =>
              item.category === cat.key
                ? {
                    ...item,
                    category: DIRECT_SUB_CATEGORY,
                    categoryLabel: currentMajorMeta?.label ?? 'QSC管控'
                  }
                : item
            )
          )
          onChangeQscCategories(nextCats)
          if (activeCategory === cat.key) {
            setActiveCategory(hadItems ? DIRECT_SUB_CATEGORY : nextCats[0].key)
          }
          return
        }
        onChangeQscCategories(nextCats)
        if (nextCats.length === 0) {
          setActiveCategory('')
        }
      } else if (currentNonQscKey) {
        const nextCats = currentNonQscCategories.filter((c) => c.key !== cat.key)
        const currentItems = getItemsForMajor(currentNonQscKey)
        const hadItems = currentItems.some(
          (item) =>
            item.subCategory !== DIRECT_SUB_CATEGORY &&
            resolveItemSubCategory(item, currentNonQscCategories) === cat.key
        )
        const updatedItems = currentItems.map((item) => {
          if (nextCats.length === 0) {
            const { subCategory: _s, ...rest } = item
            return rest
          }
          if (item.subCategory === DIRECT_SUB_CATEGORY) return item
          if (resolveItemSubCategory(item, currentNonQscCategories) === cat.key) {
            return { ...item, subCategory: DIRECT_SUB_CATEGORY }
          }
          return item
        })
        setItemsForMajor(currentNonQscKey, updatedItems)
        onChangeSubCategories(currentNonQscKey, nextCats)
        if (nextCats.length === 0) {
          setActiveNonQscSub('')
        } else if (effectiveNonQscSub === cat.key) {
          setActiveNonQscSub(hadItems ? DIRECT_SUB_CATEGORY : nextCats[0].key)
        }
      }
    }
    setPendingDelete({
      title: '确认删除该子分类？',
      label: cat.label,
      onConfirm: doDelete
    })
  }

  const handleAddQsc = () => {
    const title = newQscTitle.trim()
    if (!title) {
      toast('请输入检查项名称', 'warning')
      return
    }
    const reqPhoto = Boolean(newQscPhotoScore.requirePhoto)
    onChangeQsc([
      ...qscItems,
      {
        id: `qsc-${activeCategory || 'flat'}-${Date.now()}`,
        category:
          categories.length === 0 || activeCategory === DIRECT_SUB_CATEGORY
            ? DIRECT_SUB_CATEGORY
            : activeCategory,
        categoryLabel: categoryMeta.label,
        title,
        standard: newQscStandard.trim() || undefined,
        severity: '重要',
        deadline: formatRectifyHours(newQscPhotoScore.rectifyHours ?? 48),
        rectifyHours: newQscPhotoScore.rectifyHours ?? 48,
        needPhoto: reqPhoto,
        requirePhoto: reqPhoto,
        photoCount: reqPhoto ? (newQscPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newQscPhotoScore.scoreOptions && newQscPhotoScore.scoreOptions.length > 0
            ? [...newQscPhotoScore.scoreOptions]
            : undefined,
        scoreMode: newQscPhotoScore.scoreMode,
        allowNotApplicable: newQscPhotoScore.allowNotApplicable
      }
    ])
    setNewQscTitle('')
    setNewQscStandard('')
  }

  return (
    <div className="space-y-4">
      {/* 顶栏：左侧可自定义一级分类分段器 + 管理分类，右侧按需可选二级子分类 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#121215]">
            {resolvedMajors.map((t) => {
              const active = effectiveMajorTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setSubTab(t.key)
                    setActiveNonQscSub('')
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
                      layoutId="offline-sub-tab-pill"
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

        {/* 二级子分类按需可选：0 个时只显示「+ 添加子分类」，>= 1 个时显示筛选胶囊 + 「管理子分类」 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTabCategories.length === 0 ? (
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
                  if (effectiveMajorTab === 'qsc') {
                    setActiveCategory(DIRECT_SUB_CATEGORY)
                  } else {
                    setActiveNonQscSub(DIRECT_SUB_CATEGORY)
                  }
                  setEditingId(null)
                }}
                className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                  (effectiveMajorTab === 'qsc' ? activeCategory : effectiveNonQscSub) ===
                  DIRECT_SUB_CATEGORY
                    ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                    : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span>通用</span>
              </button>
              {activeTabCategories.map((cat) => {
                const active =
                  effectiveMajorTab === 'qsc'
                    ? activeCategory === cat.key
                    : effectiveNonQscSub === cat.key
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      if (effectiveMajorTab === 'qsc') {
                        setActiveCategory(cat.key)
                      } else {
                        setActiveNonQscSub(cat.key)
                      }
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

      {effectiveMajorTab === 'qsc' ? (
        <div className="space-y-2.5">
          <div className="hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid lg:grid-cols-[26px_176px_minmax(0,1fr)_86px_156px_78px_92px]">
            <span>#</span>
            <span>检查项</span>
            <span>检查标准/细则</span>
            <span>拍照要求</span>
            <span>打分按钮</span>
            <span>整改时效</span>
            <span className="text-right">操作</span>
          </div>
          <div className="divide-y divide-[var(--line-soft)]">
            {visibleQsc.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
                暂无检查项，可在下方直接添加
              </div>
            ) : null}
            {visibleQsc.map((item, idx) => {
              const isEditing = editingId === item.id
              const needPhoto = Boolean(item.requirePhoto ?? item.needPhoto)
              const photoCount = item.photoCount ?? 1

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
                        aria-label="检查项名称"
                        placeholder="检查项名称"
                        onChange={(e) => {
                          const val = e.target.value
                          onChangeQsc(
                            qscItems.map((row) =>
                              row.id === item.id ? { ...row, title: val } : row
                            )
                          )
                        }}
                        className="h-9 min-w-0 rounded-[8px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2.5 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
                      />
                      <textarea
                        rows={Math.min(8, Math.max(2, (item.standard ?? '').split('\n').length))}
                        value={item.standard ?? ''}
                        aria-label="检查标准/细则"
                        placeholder="输入检查标准/细则"
                        onChange={(e) => {
                          const val = e.target.value
                          onChangeQsc(
                            qscItems.map((row) =>
                              row.id === item.id ? { ...row, standard: val } : row
                            )
                          )
                        }}
                        className="min-h-[38px] min-w-0 resize-y rounded-[8px] border border-[var(--primary)]/50 bg-[var(--surface)] px-2.5 py-2 text-[12.5px] leading-[1.55] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
                      />
                      <div className="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null)
                            onCommitSave?.()
                          }}
                          className="inline-flex h-7 w-[58px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] bg-[var(--primary)] text-[11px] font-semibold text-[var(--primary-foreground)]"
                        >
                          <Ico name="check" size={11} />
                          <span>完成</span>
                        </button>
                        <button
                          type="button"
                          disabled={visibleQsc.length <= 1}
                          onClick={() =>
                            setPendingDelete({
                              label: `${categoryMeta.label} · ${item.title}`,
                              onConfirm: () =>
                                onChangeQsc(qscItems.filter((row) => row.id !== item.id))
                            })
                          }
                          aria-label="删除"
                          className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 rounded-[10px] bg-[var(--neutral-1)] px-3.5 py-2.5 sm:ml-[38px] dark:bg-white/[0.04]">
                      <ItemPhotoScoreControls
                        value={{
                          requirePhoto: item.requirePhoto ?? item.needPhoto,
                          photoCount: item.photoCount,
                          scoreOptions: item.scoreOptions,
                          scoreMode: item.scoreMode,
                          allowNotApplicable: item.allowNotApplicable,
                          rectifyHours: item.rectifyHours ?? 48
                        }}
                        onChange={(patch) =>
                          onChangeQsc(
                            qscItems.map((row) =>
                              row.id === item.id
                                ? {
                                    ...row,
                                    ...patch,
                                    deadline:
                                      patch.rectifyHours !== undefined
                                        ? formatRectifyHours(patch.rectifyHours)
                                        : row.deadline,
                                    needPhoto:
                                      patch.requirePhoto !== undefined
                                        ? patch.requirePhoto
                                        : row.needPhoto
                                  }
                                : row
                            )
                          )
                        }
                        onCopyPrevious={
                          idx > 0
                            ? () => {
                                const prev = visibleQsc[idx - 1]
                                if (!prev) return
                                onChangeQsc(
                                  qscItems.map((row) =>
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
                    {item.standard || '—'}
                  </span>
                  <div>
                    <PhotoRequirementBadge requirePhoto={needPhoto} photoCount={photoCount} />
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
                      disabled={visibleQsc.length <= 1}
                      onClick={() =>
                        setPendingDelete({
                          label: `${categoryMeta.label} · ${item.title}`,
                          onConfirm: () =>
                            onChangeQsc(qscItems.filter((row) => row.id !== item.id))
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

          <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
            <div className="grid items-start gap-2.5 sm:grid-cols-[176px_minmax(0,1fr)_auto]">
              <input
                type="text"
                value={newQscTitle}
                onChange={(e) => setNewQscTitle(e.target.value)}
                placeholder="输入检查项名称"
                className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
              />
              <textarea
                rows={Math.min(6, Math.max(1, newQscStandard.split('\n').length))}
                value={newQscStandard}
                onChange={(e) => setNewQscStandard(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    handleAddQsc()
                  }
                }}
                placeholder={`输入「${categoryMeta.label}」检查标准/细则`}
                className="min-h-[36px] min-w-0 resize-y rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
              />
              <button
                type="button"
                onClick={handleAddQsc}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
              >
                <Ico name="plus" size={13} />
                <span>添加</span>
              </button>
            </div>
            <ItemPhotoScoreControls
              value={newQscPhotoScore}
              onChange={setNewQscPhotoScore}
              onCopyPrevious={
                visibleQsc.length > 0
                  ? () => {
                      const last = visibleQsc[visibleQsc.length - 1]
                      if (!last) return
                      setNewQscPhotoScore((prev) => ({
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
        </div>
      ) : (
        <SelfCheckConfigEditor
          key={effectiveMajorTab}
          items={currentNonQscItems}
          placeholderText={`输入${currentMajorMeta?.label ?? ''}检查标准/细则`}
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            effectiveNonQscSub === DIRECT_SUB_CATEGORY
              ? undefined
              : currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          enableRectifyPhotoGuide={effectiveMajorTab === 'redline'}
          allowDeleteLast={totalOfflineItemsCount > currentNonQscItems.length}
          onChange={(next) => setItemsForMajor(effectiveMajorTab, next)}
          onCommitSave={() => onCommitSave?.()}
        />
      )}

      <CategoryManagerModal
        open={majorManagerOpen}
        title="管理分类"
        addPlaceholder="输入新分类名称"
        categories={resolvedMajors}
        minCount={1}
        getItemCount={(major) =>
          major.key === 'qsc' ? qscItems.length : getItemsForMajor(major.key).length
        }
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
              if (effectiveMajorTab === major.key && nextMajors[0]) {
                setSubTab(nextMajors[0].key)
                setActiveNonQscSub('')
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
        categories={activeTabCategories}
        minCount={0}
        getItemCount={countItemsForCategory}
        onRename={handleRenameCategory}
        onAdd={handleAddCategory}
        onRequestDelete={handleRequestDeleteCategory}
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

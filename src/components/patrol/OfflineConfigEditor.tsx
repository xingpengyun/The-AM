import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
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
import {
  QSC_CATEGORIES,
  type QscCategoryDef,
  type QscCategoryKey,
  type QscCheckItemDef
} from '@/data/offline-qsc-items'
import type { NonQscOfflineTabKey, PatrolTemplateItem } from '@/data/patrol-config'
import { DEFAULT_OFFLINE_SUB_CATEGORIES } from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

type OfflineSubTab =
  | 'qsc'
  | 'storage'
  | 'food_safety'
  | 'redline'
  | 'ledger'
  | 'food_safety_risk'

export function OfflineConfigEditor({
  qscCategories,
  subCategories,
  qscItems,
  foodSafetyItems,
  redlineItems,
  storageItems,
  ledgerItems,
  foodSafetyRiskItems,
  onChangeQscCategories,
  onChangeSubCategories,
  onChangeQsc,
  onChangeFoodSafety,
  onChangeRedline,
  onChangeStorage,
  onChangeLedger,
  onChangeFoodSafetyRisk,
  onCommitSave
}: {
  qscCategories: QscCategoryDef[]
  subCategories: Record<NonQscOfflineTabKey, QscCategoryDef[]>
  qscItems: QscCheckItemDef[]
  foodSafetyItems: PatrolTemplateItem[]
  redlineItems: PatrolTemplateItem[]
  storageItems: PatrolTemplateItem[]
  ledgerItems: PatrolTemplateItem[]
  foodSafetyRiskItems: PatrolTemplateItem[]
  onChangeQscCategories: (next: QscCategoryDef[]) => void
  onChangeSubCategories: (tab: NonQscOfflineTabKey, next: QscCategoryDef[]) => void
  onChangeQsc: (next: QscCheckItemDef[]) => void
  onChangeFoodSafety: (next: PatrolTemplateItem[]) => void
  onChangeRedline: (next: PatrolTemplateItem[]) => void
  onChangeStorage: (next: PatrolTemplateItem[]) => void
  onChangeLedger: (next: PatrolTemplateItem[]) => void
  onChangeFoodSafetyRisk: (next: PatrolTemplateItem[]) => void
  onCommitSave?: () => void
}) {
  const categories = qscCategories.length > 0 ? qscCategories : QSC_CATEGORIES
  const [subTab, setSubTab] = useState<OfflineSubTab>('qsc')
  const [activeCategory, setActiveCategory] = useState<QscCategoryKey>(
    categories[0]?.key ?? 'brand'
  )
  const [activeNonQscSub, setActiveNonQscSub] = useState<string>('')
  const [catManagerOpen, setCatManagerOpen] = useState(false)
  const [newCatLabel, setNewCatLabel] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newQscTitle, setNewQscTitle] = useState('')
  const [newQscStandard, setNewQscStandard] = useState('')

  const currentNonQscKey: NonQscOfflineTabKey | null = subTab === 'qsc' ? null : subTab
  const currentNonQscCategories: QscCategoryDef[] = currentNonQscKey
    ? subCategories[currentNonQscKey]?.length > 0
      ? subCategories[currentNonQscKey]
      : DEFAULT_OFFLINE_SUB_CATEGORIES[currentNonQscKey]
    : []
  const currentNonQscItems: PatrolTemplateItem[] =
    subTab === 'storage'
      ? storageItems
      : subTab === 'food_safety'
        ? foodSafetyItems
        : subTab === 'redline'
          ? redlineItems
          : subTab === 'ledger'
            ? ledgerItems
            : subTab === 'food_safety_risk'
              ? foodSafetyRiskItems
              : []
  const activeTabCategories = subTab === 'qsc' ? categories : currentNonQscCategories
  const effectiveNonQscSub = currentNonQscCategories.some(
    (c) => c.key === activeNonQscSub
  )
    ? activeNonQscSub
    : (currentNonQscCategories[0]?.key ?? '')

  useEffect(() => {
    if (!categories.some((c) => c.key === activeCategory) && categories[0]) {
      setActiveCategory(categories[0].key)
    }
  }, [categories, activeCategory])

  useEffect(() => {
    if (
      currentNonQscCategories.length > 0 &&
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
    categories.find((c) => c.key === activeCategory) ?? categories[0]
  const visibleQsc = qscItems.filter((item) => item.category === activeCategory)

  const handleRenameCategory = (key: string, nextLabel: string) => {
    const trimmed = nextLabel.trim()
    if (subTab === 'qsc') {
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

  const handleAddCategory = () => {
    const label = newCatLabel.trim()
    if (!label) {
      toast('请输入分类名称', 'warning')
      return
    }
    if (activeTabCategories.some((c) => c.label.trim() === label)) {
      toast('已存在同名分类', 'warning')
      return
    }
    const key = `cat-${Date.now().toString(36)}`
    if (subTab === 'qsc') {
      onChangeQscCategories([...categories, { key, label }])
      setActiveCategory(key)
    } else if (currentNonQscKey) {
      onChangeSubCategories(currentNonQscKey, [...currentNonQscCategories, { key, label }])
      setActiveNonQscSub(key)
    }
    setNewCatLabel('')
    toast(`已添加分类「${label}」`, 'success')
  }

  const countItemsForCategory = (cat: QscCategoryDef): number => {
    if (subTab === 'qsc') {
      return qscItems.filter((item) => item.category === cat.key).length
    }
    return currentNonQscItems.filter(
      (item) => resolveItemSubCategory(item, currentNonQscCategories) === cat.key
    ).length
  }

  const handleRequestDeleteCategory = (cat: QscCategoryDef) => {
    if (activeTabCategories.length <= 1) {
      toast('至少保留一个子分类', 'warning')
      return
    }
    const count = countItemsForCategory(cat)
    const doDelete = () => {
      if (subTab === 'qsc') {
        const nextCats = categories.filter((c) => c.key !== cat.key)
        onChangeQscCategories(nextCats)
        if (count > 0) {
          onChangeQsc(qscItems.filter((item) => item.category !== cat.key))
        }
        if (activeCategory === cat.key && nextCats[0]) {
          setActiveCategory(nextCats[0].key)
        }
      } else if (currentNonQscKey) {
        const nextCats = currentNonQscCategories.filter((c) => c.key !== cat.key)
        onChangeSubCategories(currentNonQscKey, nextCats)
        if (effectiveNonQscSub === cat.key && nextCats[0]) {
          setActiveNonQscSub(nextCats[0].key)
        }
      }
    }
    setPendingDelete({
      title: '确认删除该二级分类？',
      label:
        subTab === 'qsc' && count > 0
          ? `${cat.label}（含 ${count} 条检查项将一并移除）`
          : cat.label,
      onConfirm: doDelete
    })
  }

  const handleAddQsc = () => {
    const title = newQscTitle.trim()
    if (!title) {
      toast('请输入 QSC 检查项名称', 'warning')
      return
    }
    const reqPhoto = Boolean(newQscPhotoScore.requirePhoto)
    onChangeQsc([
      ...qscItems,
      {
        id: `qsc-${activeCategory}-${Date.now()}`,
        category: activeCategory,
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
      {/* 一级大类切换：QSC管控 | 储存规范 | 食安管理 | 企业红线 | 台账 | 食安风险 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#121215]">
          {(
            [
              { key: 'qsc', label: 'QSC管控' },
              { key: 'storage', label: '储存规范' },
              { key: 'food_safety', label: '食安管理' },
              { key: 'redline', label: '企业红线' },
              { key: 'ledger', label: '台账' },
              { key: 'food_safety_risk', label: '食安风险' }
            ] as const
          ).map((t) => {
            const active = subTab === t.key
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

        {/* 全部 6 个一级大类统一支持可编辑二级副标题 + 管理分类弹窗 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activeTabCategories.map((cat) => {
            const active =
              subTab === 'qsc'
                ? activeCategory === cat.key
                : effectiveNonQscSub === cat.key
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  if (subTab === 'qsc') {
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
            onClick={() => setCatManagerOpen(true)}
            title="管理二级分类"
            aria-label="管理二级分类"
            className="ml-0.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink)] active:scale-[0.985] dark:hover:bg-white/[0.06]"
          >
            <Ico name="settings" size={12} />
            <span>管理分类</span>
          </button>
        </div>
      </div>

      {subTab === 'qsc' ? (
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
                    <div className="grid items-center gap-2.5 sm:grid-cols-[28px_176px_minmax(0,1fr)_auto]">
                      <span className="inline-flex h-6 w-7 items-center justify-center rounded-[7px] bg-[var(--primary)]/10 font-mono text-[11px] font-bold tabular-nums text-[var(--primary)]">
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
                      <input
                        type="text"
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
                        className="h-9 min-w-0 rounded-[8px] border border-[var(--primary)]/50 bg-[var(--surface)] px-2.5 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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
                  <span className="min-w-0 text-left text-[12.5px] leading-[1.55] text-[var(--min-ink-2)]">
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
            <div className="grid items-center gap-2.5 sm:grid-cols-[176px_minmax(0,1fr)_auto]">
              <input
                type="text"
                value={newQscTitle}
                onChange={(e) => setNewQscTitle(e.target.value)}
                placeholder="输入检查项名称"
                className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
              />
              <input
                type="text"
                value={newQscStandard}
                onChange={(e) => setNewQscStandard(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddQsc()
                  }
                }}
                placeholder={`输入「${categoryMeta.label}」检查标准/细则`}
                className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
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
      ) : subTab === 'food_safety' ? (
        <SelfCheckConfigEditor
          items={foodSafetyItems}
          placeholderText="输入食安管理检查标准/细则"
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          onChange={onChangeFoodSafety}
          onCommitSave={() => onCommitSave?.()}
        />
      ) : subTab === 'redline' ? (
        <SelfCheckConfigEditor
          items={redlineItems}
          placeholderText="输入企业红线检查标准/细则"
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          enableRectifyPhotoGuide
          onChange={onChangeRedline}
          onCommitSave={() => onCommitSave?.()}
        />
      ) : subTab === 'ledger' ? (
        <SelfCheckConfigEditor
          items={ledgerItems}
          placeholderText="输入台账检查标准/细则"
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          onChange={onChangeLedger}
          onCommitSave={() => onCommitSave?.()}
        />
      ) : subTab === 'food_safety_risk' ? (
        <SelfCheckConfigEditor
          items={foodSafetyRiskItems}
          placeholderText="输入食安风险排查标准/细则"
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          onChange={onChangeFoodSafetyRisk}
          onCommitSave={() => onCommitSave?.()}
        />
      ) : (
        <SelfCheckConfigEditor
          items={storageItems}
          placeholderText="输入储存规范检查标准/细则"
          subCategories={currentNonQscCategories}
          activeSubCategory={effectiveNonQscSub || null}
          activeSubCategoryLabel={
            currentNonQscCategories.find((c) => c.key === effectiveNonQscSub)?.label
          }
          onChange={onChangeStorage}
          onCommitSave={() => onCommitSave?.()}
        />
      )}

      {catManagerOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
              role="dialog"
              aria-modal="true"
              aria-label="管理 QSC 二级分类"
              onClick={() => setCatManagerOpen(false)}
            >
              <div
                className="w-full max-w-[440px] rounded-[20px] bg-[var(--surface)] p-5 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.28)] dark:bg-[#1A1A1D] dark:shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-[15px] font-bold text-[var(--min-ink)]">管理二级分类</h3>
                  <button
                    type="button"
                    onClick={() => setCatManagerOpen(false)}
                    aria-label="关闭"
                    className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
                  >
                    ×
                  </button>
                </div>

                <div className="max-h-[300px] space-y-2 overflow-y-auto pr-0.5">
                  {activeTabCategories.map((cat) => {
                    const count = countItemsForCategory(cat)
                    return (
                      <div
                        key={cat.key}
                        className="flex items-center gap-2 rounded-[11px] bg-[var(--neutral-1)] px-2.5 py-2 dark:bg-[#242428]"
                      >
                        <input
                          type="text"
                          value={cat.label}
                          maxLength={16}
                          aria-label={`分类名称 ${cat.label}`}
                          onChange={(e) => handleRenameCategory(cat.key, e.target.value)}
                          onBlur={() => {
                            if (!cat.label.trim()) {
                              handleRenameCategory(cat.key, '未命名分类')
                            }
                          }}
                          className="h-8 min-w-0 flex-1 rounded-[8px] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--min-ink)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25 dark:bg-[#1A1A1D]"
                        />
                        <span className="w-11 shrink-0 text-right text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                          {count} 项
                        </span>
                        <button
                          type="button"
                          disabled={activeTabCategories.length <= 1}
                          onClick={() => handleRequestDeleteCategory(cat)}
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
                    value={newCatLabel}
                    maxLength={16}
                    placeholder="输入新分类名称"
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCategory()
                      }
                    }}
                    className="h-9 min-w-0 flex-1 rounded-[10px] bg-[var(--neutral-1)] px-3 text-[13px] text-[var(--min-ink)] outline-none placeholder:text-[var(--min-ink-3)] focus:ring-2 focus:ring-[var(--primary)]/25 dark:bg-[#242428]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-[10px] bg-[var(--primary)] px-3.5 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
                  >
                    <Ico name="plus" size={13} />
                    <span>添加</span>
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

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

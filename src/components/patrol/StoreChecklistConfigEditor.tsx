import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { CategoryManagerModal } from '@/components/patrol/CategoryManagerModal'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  SelfCheckConfigEditor,
  resolveItemSubCategory
} from '@/components/patrol/SelfCheckConfigEditor'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_SELF_CHECK_MAJOR_CATEGORIES,
  DIRECT_SUB_CATEGORY,
  type PatrolTemplateItem
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

export interface StoreChecklistConfigEditorProps {
  tabKey: string
  items: PatrolTemplateItem[]
  majorCategories: QscCategoryDef[]
  subCategories: Record<string, QscCategoryDef[]>
  defaultMajorCategories?: QscCategoryDef[]
  simplePassFailOnly?: boolean
  onChangeItems: (next: PatrolTemplateItem[]) => void
  onChangeMajorCategories: (next: QscCategoryDef[]) => void
  onChangeSubCategories: (major: string, next: QscCategoryDef[]) => void
  onCommitSave: () => void
}

export function StoreChecklistConfigEditor({
  tabKey,
  items,
  majorCategories,
  subCategories,
  defaultMajorCategories,
  simplePassFailOnly = true,
  onChangeItems,
  onChangeMajorCategories,
  onChangeSubCategories,
  onCommitSave
}: StoreChecklistConfigEditorProps) {
  const resolvedMajors = useMemo(
    () =>
      majorCategories.length > 0
        ? majorCategories
        : (defaultMajorCategories ??
          DEFAULT_SELF_CHECK_MAJOR_CATEGORIES[
            tabKey === 'self_close' ? 'self_close' : 'self_open'
          ]),
    [majorCategories, defaultMajorCategories, tabKey]
  )

  const [majorTab, setMajorTab] = useState<string>(resolvedMajors[0]?.key ?? '')
  const effectiveMajorTab = resolvedMajors.some((t) => t.key === majorTab)
    ? majorTab
    : (resolvedMajors[0]?.key ?? '')
  const [activeSub, setActiveSub] = useState<string>('')
  const [majorManagerOpen, setMajorManagerOpen] = useState(false)
  const [subManagerOpen, setSubManagerOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{
    title: string
    label: string
    onConfirm: () => void
  } | null>(null)

  const currentCats = useMemo(
    () => subCategories[effectiveMajorTab] ?? [],
    [subCategories, effectiveMajorTab]
  )
  const effectiveSub =
    currentCats.length === 0
      ? ''
      : activeSub === DIRECT_SUB_CATEGORY || currentCats.some((c) => c.key === activeSub)
        ? activeSub
        : currentCats[0].key

  useEffect(() => {
    if (currentCats.length === 0) {
      if (activeSub !== '') setActiveSub('')
    } else if (
      activeSub !== DIRECT_SUB_CATEGORY &&
      !currentCats.some((c) => c.key === activeSub)
    ) {
      setActiveSub(currentCats[0].key)
    }
  }, [currentCats, activeSub])

  /** 判断一条检查项归属哪个一级分类（显式 majorCategory 优先，其次反查 subCategory，否则归首个分类） */
  const resolveItemMajor = (item: PatrolTemplateItem): string => {
    if (item.majorCategory && resolvedMajors.some((m) => m.key === item.majorCategory)) {
      return item.majorCategory
    }
    if (item.subCategory) {
      for (const m of resolvedMajors) {
        if ((subCategories[m.key] ?? []).some((c) => c.key === item.subCategory)) {
          return m.key
        }
      }
    }
    return resolvedMajors[0]?.key ?? ''
  }

  const currentMajorItems = useMemo(
    () => items.filter((item) => resolveItemMajor(item) === effectiveMajorTab),
    [items, effectiveMajorTab, resolvedMajors, subCategories]
  )

  const handleMajorItemsChange = (nextMajorItems: PatrolTemplateItem[]) => {
    const otherMajorItems = items.filter((item) => resolveItemMajor(item) !== effectiveMajorTab)
    const fallbackSub = effectiveSub || currentCats[0]?.key
    const tagged = nextMajorItems.map((item) => {
      if (currentCats.length === 0) {
        const { subCategory: _s, ...rest } = item
        return { ...rest, majorCategory: effectiveMajorTab }
      }
      const nextSub =
        item.subCategory === DIRECT_SUB_CATEGORY
          ? DIRECT_SUB_CATEGORY
          : item.subCategory && currentCats.some((c) => c.key === item.subCategory)
            ? item.subCategory
            : fallbackSub
      return {
        ...item,
        majorCategory: effectiveMajorTab,
        ...(nextSub ? { subCategory: nextSub } : {})
      }
    })
    onChangeItems([...otherMajorItems, ...tagged])
  }

  const handleAddMajorCategory = (rawLabel: string): boolean => {
    const label = rawLabel.trim()
    if (!label) {
      toast('请输入新分类名称', 'warning')
      return false
    }
    if (resolvedMajors.some((m) => m.label === label)) {
      toast('已存在同名分类', 'warning')
      return false
    }
    const key = `sc-${tabKey}-m-${Date.now().toString(36)}`
    onChangeMajorCategories([...resolvedMajors, { key, label }])
    setMajorTab(key)
    setActiveSub('')
    toast(`已添加分类「${label}」`, 'success')
    return true
  }

  const handleAddSubCategory = (rawLabel: string): boolean => {
    const label = rawLabel.trim()
    if (!label) {
      toast('请输入新子分类名称', 'warning')
      return false
    }
    if (currentCats.some((c) => c.label === label)) {
      toast('已存在同名子分类', 'warning')
      return false
    }
    const key = `sc-${tabKey}-${effectiveMajorTab}-${Date.now().toString(36)}`
    if (currentCats.length === 0) {
      const nextItems = items.map((item) => {
        if (resolveItemMajor(item) !== effectiveMajorTab) return item
        if (item.subCategory === DIRECT_SUB_CATEGORY || item.subCategory) {
          return { ...item, majorCategory: effectiveMajorTab }
        }
        return { ...item, majorCategory: effectiveMajorTab, subCategory: DIRECT_SUB_CATEGORY }
      })
      onChangeItems(nextItems)
    }
    onChangeSubCategories(effectiveMajorTab, [...currentCats, { key, label }])
    setActiveSub(key)
    toast(`已添加子分类「${label}」`, 'success')
    return true
  }

  const currentMajorMeta =
    resolvedMajors.find((t) => t.key === effectiveMajorTab) ?? resolvedMajors[0]

  return (
    <div className="space-y-4">
      {/* 顶栏：左侧可自定义一级分类分段器 + 管理分类，右侧按需可选二级子分类 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#141416]">
            {resolvedMajors.map((t) => {
              const active = effectiveMajorTab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setMajorTab(t.key)
                    const nextFirst = subCategories[t.key]?.[0]?.key ?? ''
                    setActiveSub(nextFirst)
                  }}
                  className={`relative z-10 cursor-pointer rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--min-ink)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId={`store-major-tab-pill-${tabKey}`}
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
          {currentCats.length === 0 ? (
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
                onClick={() => setActiveSub(DIRECT_SUB_CATEGORY)}
                className={`inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[12px] font-semibold transition active:scale-[0.985] ${
                  effectiveSub === DIRECT_SUB_CATEGORY
                    ? 'bg-[var(--primary)]/10 text-[var(--primary)]'
                    : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink-2)] dark:hover:bg-white/[0.05]'
                }`}
              >
                <span>通用</span>
              </button>
              {currentCats.map((cat) => {
                const active = effectiveSub === cat.key
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveSub(cat.key)}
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

      <SelfCheckConfigEditor
        items={currentMajorItems}
        placeholderText={`输入${currentMajorMeta?.label ?? ''}检查标准/细则`}
        subCategories={currentCats}
        activeSubCategory={effectiveSub || null}
        activeSubCategoryLabel={
          effectiveSub === DIRECT_SUB_CATEGORY
            ? undefined
            : currentCats.find((c) => c.key === effectiveSub)?.label
        }
        simplePassFailOnly={simplePassFailOnly}
        allowDeleteLast={items.length > currentMajorItems.length}
        onChange={handleMajorItemsChange}
        onCommitSave={onCommitSave}
      />

      <CategoryManagerModal
        open={majorManagerOpen}
        title="管理分类"
        addPlaceholder="输入新分类名称"
        categories={resolvedMajors}
        minCount={1}
        getItemCount={(major) =>
          items.filter((item) => resolveItemMajor(item) === major.key).length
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
              const fallbackMajor = nextMajors[0]
              if (!fallbackMajor) return
              const fallbackHasSubs =
                (subCategories[fallbackMajor.key]?.length ?? 0) > 0
              const reassigned = items.map((item) => {
                if (resolveItemMajor(item) !== major.key) return item
                const { subCategory: _s, ...rest } = item
                return {
                  ...rest,
                  majorCategory: fallbackMajor.key,
                  ...(fallbackHasSubs ? { subCategory: DIRECT_SUB_CATEGORY } : {})
                }
              })
              onChangeItems(reassigned)
              onChangeMajorCategories(nextMajors)
              if (effectiveMajorTab === major.key) {
                setMajorTab(fallbackMajor.key)
                setActiveSub(
                  fallbackHasSubs ? (subCategories[fallbackMajor.key]?.[0]?.key ?? '') : ''
                )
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
        categories={currentCats}
        minCount={0}
        getItemCount={(cat) =>
          currentMajorItems.filter(
            (item) => resolveItemSubCategory(item, currentCats) === cat.key
          ).length
        }
        onRename={(key, nextLabel) =>
          onChangeSubCategories(
            effectiveMajorTab,
            currentCats.map((c) => (c.key === key ? { ...c, label: nextLabel } : c))
          )
        }
        onAdd={handleAddSubCategory}
        onRequestDelete={(cat) => {
          const count = currentMajorItems.filter(
            (item) => resolveItemSubCategory(item, currentCats) === cat.key
          ).length
          setPendingDelete({
            title: '确认删除该子分类？',
            label: cat.label,
            onConfirm: () => {
              const nextCats = currentCats.filter((c) => c.key !== cat.key)
              const hadItems = count > 0
              const updatedItems = items.map((item) => {
                if (resolveItemMajor(item) !== effectiveMajorTab) return item
                if (nextCats.length === 0) {
                  const { subCategory: _s, ...rest } = item
                  return { ...rest, majorCategory: effectiveMajorTab }
                }
                if (item.subCategory === DIRECT_SUB_CATEGORY) return item
                if (resolveItemSubCategory(item, currentCats) === cat.key) {
                  return {
                    ...item,
                    majorCategory: effectiveMajorTab,
                    subCategory: DIRECT_SUB_CATEGORY
                  }
                }
                return item
              })
              onChangeItems(updatedItems)
              onChangeSubCategories(effectiveMajorTab, nextCats)
              if (nextCats.length === 0) {
                setActiveSub('')
              } else if (effectiveSub === cat.key) {
                setActiveSub(hadItems ? DIRECT_SUB_CATEGORY : nextCats[0].key)
              }
            }
          })
        }}
        onClose={() => setSubManagerOpen(false)}
      />

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title={pendingDelete?.title ?? '确认删除？'}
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

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  SelfCheckConfigEditor,
  resolveItemSubCategory
} from '@/components/patrol/SelfCheckConfigEditor'
import type { QscCategoryDef } from '@/data/offline-qsc-items'
import {
  DEFAULT_SELF_CHECK_SUB_CATEGORIES,
  type PatrolTemplateItem,
  type SelfCheckTabKey,
  type StoreMajorTabKey
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

const DAILY_MAJOR_TABS: Array<{ key: StoreMajorTabKey; label: string; placeholder: string }> = [
  { key: 'qsc', label: 'QSC', placeholder: '输入 QSC 核查标准内容' },
  { key: 'food_safety', label: '食安管理', placeholder: '输入食安管理核查标准内容' },
  { key: 'redline', label: '企业红线', placeholder: '输入企业红线核查标准内容' }
]

const WEEKLY_MAJOR_TABS: Array<{ key: StoreMajorTabKey; label: string; placeholder: string }> = [
  { key: 'hygiene', label: '卫生', placeholder: '输入卫生核查标准内容' },
  { key: 'equipment', label: '设备工器具', placeholder: '输入设备工器具核查标准内容' }
]

export interface StoreChecklistConfigEditorProps {
  tabKey: SelfCheckTabKey
  items: PatrolTemplateItem[]
  subCategories: Record<string, QscCategoryDef[]>
  onChangeItems: (next: PatrolTemplateItem[]) => void
  onChangeSubCategories: (major: string, next: QscCategoryDef[]) => void
  onCommitSave: () => void
}

export function StoreChecklistConfigEditor({
  tabKey,
  items,
  subCategories,
  onChangeItems,
  onChangeSubCategories,
  onCommitSave
}: StoreChecklistConfigEditorProps) {
  const majorTabs = tabKey === 'self_close' ? WEEKLY_MAJOR_TABS : DAILY_MAJOR_TABS
  const [majorTab, setMajorTab] = useState<string>(majorTabs[0].key)
  const effectiveMajorTab = majorTabs.some((t) => t.key === majorTab)
    ? majorTab
    : majorTabs[0].key
  const [activeSub, setActiveSub] = useState<string>('')
  const [catManagerOpen, setCatManagerOpen] = useState(false)
  const [newCatLabel, setNewCatLabel] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{
    label: string
    onConfirm: () => void
  } | null>(null)

  const resolvedCatsByMajor = useMemo<Record<string, QscCategoryDef[]>>(() => {
    const map: Record<string, QscCategoryDef[]> = {}
    for (const tab of majorTabs) {
      const saved = subCategories[tab.key]
      map[tab.key] =
        saved && saved.length > 0
          ? saved
          : (DEFAULT_SELF_CHECK_SUB_CATEGORIES[tabKey][tab.key] ?? [
              { key: `sc-${tabKey}-${tab.key}-base`, label: '常规项' }
            ])
    }
    return map
  }, [subCategories, tabKey, majorTabs])

  const currentCats = resolvedCatsByMajor[effectiveMajorTab] ?? []
  const effectiveSub = currentCats.some((c) => c.key === activeSub)
    ? activeSub
    : (currentCats[0]?.key ?? '')

  useEffect(() => {
    if (currentCats.length > 0 && !currentCats.some((c) => c.key === activeSub)) {
      setActiveSub(currentCats[0].key)
    }
  }, [currentCats, activeSub])

  /** 判断一条检查项归属哪个一级大类（未标记 subCategory 的旧条目默认归属首个大类） */
  const resolveItemMajor = (item: PatrolTemplateItem): string => {
    if (item.subCategory) {
      for (const tab of majorTabs) {
        if ((resolvedCatsByMajor[tab.key] ?? []).some((c) => c.key === item.subCategory)) {
          return tab.key
        }
      }
    }
    return majorTabs[0].key
  }

  const currentMajorItems = useMemo(
    () => items.filter((item) => resolveItemMajor(item) === effectiveMajorTab),
    [items, effectiveMajorTab, resolvedCatsByMajor, majorTabs]
  )

  const handleMajorItemsChange = (nextMajorItems: PatrolTemplateItem[]) => {
    const otherMajorItems = items.filter((item) => resolveItemMajor(item) !== effectiveMajorTab)
    const fallbackSub = effectiveSub || currentCats[0]?.key
    const tagged = nextMajorItems.map((item) =>
      item.subCategory && currentCats.some((c) => c.key === item.subCategory)
        ? item
        : { ...item, subCategory: fallbackSub }
    )
    onChangeItems([...otherMajorItems, ...tagged])
  }

  const handleAddCategory = () => {
    const label = newCatLabel.trim()
    if (!label) {
      toast('请输入新分类名称', 'warning')
      return
    }
    if (currentCats.some((c) => c.label === label)) {
      toast('已存在同名分类', 'warning')
      return
    }
    const key = `sc-${tabKey}-${effectiveMajorTab}-${Date.now().toString(36)}`
    onChangeSubCategories(effectiveMajorTab, [...currentCats, { key, label }])
    setActiveSub(key)
    setNewCatLabel('')
    toast(`已添加分类「${label}」`, 'success')
  }

  const currentMajorMeta =
    majorTabs.find((t) => t.key === effectiveMajorTab) ?? majorTabs[0]

  return (
    <div className="space-y-4">
      {/* 与线下巡检一致的二行结构：左侧大类分段器，右侧可编辑二级子分类 + 管理分类 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#141416]">
          {majorTabs.map((t) => {
            const active = effectiveMajorTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setMajorTab(t.key)
                  const nextFirst = resolvedCatsByMajor[t.key][0]?.key ?? ''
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

        <div className="flex flex-wrap items-center gap-1.5">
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

      <SelfCheckConfigEditor
        items={currentMajorItems}
        placeholderText={currentMajorMeta.placeholder}
        subCategories={currentCats}
        activeSubCategory={effectiveSub || null}
        activeSubCategoryLabel={currentCats.find((c) => c.key === effectiveSub)?.label}
        simplePassFailOnly
        onChange={handleMajorItemsChange}
        onCommitSave={onCommitSave}
      />

      {catManagerOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
              onClick={() => setCatManagerOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="管理二级分类"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[440px] rounded-[20px] bg-[var(--surface)] p-5 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)] dark:bg-[#1a1a1f]"
              >
                <div className="flex items-center justify-between gap-2 pb-3">
                  <h3 className="text-[15px] font-bold text-[var(--min-ink)]">
                    管理二级分类 · {currentMajorMeta.label}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCatManagerOpen(false)}
                    aria-label="关闭"
                    className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-1)] hover:text-[var(--min-ink)] dark:hover:bg-white/[0.06]"
                  >
                    ×
                  </button>
                </div>

                <div className="max-h-[320px] space-y-2 overflow-y-auto py-1">
                  {currentCats.map((cat) => {
                    const count = currentMajorItems.filter(
                      (item) => resolveItemSubCategory(item, currentCats) === cat.key
                    ).length
                    return (
                      <div
                        key={cat.key}
                        className="flex items-center gap-2 rounded-[12px] bg-[var(--neutral-1)] px-2.5 py-2 dark:bg-white/[0.04]"
                      >
                        <input
                          type="text"
                          value={cat.label}
                          aria-label="分类名称"
                          onChange={(e) => {
                            const val = e.target.value
                            onChangeSubCategories(
                              effectiveMajorTab,
                              currentCats.map((c) =>
                                c.key === cat.key ? { ...c, label: val } : c
                              )
                            )
                          }}
                          className="h-8 min-w-0 flex-1 rounded-[8px] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--min-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20 dark:bg-[#141418]"
                        />
                        <span className="w-11 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--min-ink-3)]">
                          {count} 项
                        </span>
                        <button
                          type="button"
                          disabled={currentCats.length <= 1}
                          onClick={() => {
                            if (currentCats.length <= 1) {
                              toast('至少保留一个子分类', 'warning')
                              return
                            }
                            setPendingDelete({
                              label: cat.label,
                              onConfirm: () => {
                                const nextCats = currentCats.filter((c) => c.key !== cat.key)
                                onChangeSubCategories(effectiveMajorTab, nextCats)
                                if (effectiveSub === cat.key && nextCats[0]) {
                                  setActiveSub(nextCats[0].key)
                                }
                              }
                            })
                          }}
                          aria-label={`删除 ${cat.label}`}
                          className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-[8px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 disabled:pointer-events-none disabled:opacity-25"
                        >
                          <Ico name="trash" size={14} />
                        </button>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-3 flex items-center gap-2 border-t border-[var(--line-soft)] pt-3">
                  <input
                    type="text"
                    value={newCatLabel}
                    onChange={(e) => setNewCatLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddCategory()
                    }}
                    placeholder="输入新分类名称"
                    className="h-9 min-w-0 flex-1 rounded-[10px] bg-[var(--neutral-1)] px-3 text-[13px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20 dark:bg-white/[0.06]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-[10px] bg-[var(--primary)] px-3.5 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.98]"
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
        title="确认删除该二级分类？"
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

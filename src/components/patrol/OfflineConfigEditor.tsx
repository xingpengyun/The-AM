import { useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { HandoverSelect } from '@/components/HandoverPickers'
import {
  QSC_CATEGORIES,
  type QscCategoryKey,
  type QscCheckItemDef,
  type QscSeverity
} from '@/data/offline-qsc-items'
import {
  OFFLINE_OPPORTUNITY_GROUPS,
  type OfflineOpportunityDef,
  type OfflineOpportunityGroupKey,
  type SpecialFocusDishDef
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

type OfflineSubTab = 'opportunities' | 'qsc' | 'dishes'

const SEVERITY_OPTIONS: Array<{ value: QscSeverity; label: string }> = [
  { value: '紧急', label: '紧急' },
  { value: '重要', label: '重要' },
  { value: '一般', label: '一般' }
]

export function OfflineConfigEditor({
  opportunities,
  qscItems,
  specialDishes,
  onChangeOpportunities,
  onChangeQsc,
  onChangeDishes,
  onCommitSave
}: {
  opportunities: OfflineOpportunityDef[]
  qscItems: QscCheckItemDef[]
  specialDishes: SpecialFocusDishDef[]
  onChangeOpportunities: (next: OfflineOpportunityDef[]) => void
  onChangeQsc: (next: QscCheckItemDef[]) => void
  onChangeDishes: (next: SpecialFocusDishDef[]) => void
  onCommitSave?: () => void
}) {
  const [subTab, setSubTab] = useState<OfflineSubTab>('opportunities')
  const [activeOppGroup, setActiveOppGroup] = useState<OfflineOpportunityGroupKey>('cost')
  const [activeCategory, setActiveCategory] = useState<QscCategoryKey>('redline')
  const [editingId, setEditingId] = useState<string | null>(null)

  const [newOppTitle, setNewOppTitle] = useState('')
  const [newOppDesc, setNewOppDesc] = useState('')
  const [newQscTitle, setNewQscTitle] = useState('')
  const [newQscSeverity, setNewQscSeverity] = useState<QscSeverity>('重要')
  const [newQscDeadline, setNewQscDeadline] = useState('48小时内')
  const [newDishName, setNewDishName] = useState('')

  const oppGroupMeta =
    OFFLINE_OPPORTUNITY_GROUPS.find((g) => g.key === activeOppGroup) ??
    OFFLINE_OPPORTUNITY_GROUPS[0]
  const visibleOpps = opportunities.filter((item) => item.groupKey === activeOppGroup)

  const categoryMeta =
    QSC_CATEGORIES.find((c) => c.key === activeCategory) ?? QSC_CATEGORIES[0]
  const visibleQsc = qscItems.filter((item) => item.category === activeCategory)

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
        desc: newOppDesc.trim() || title
      }
    ])
    setNewOppTitle('')
    setNewOppDesc('')
  }

  const handleAddQsc = () => {
    const title = newQscTitle.trim()
    if (!title) {
      toast('请输入 QSC 检查项名称', 'warning')
      return
    }
    onChangeQsc([
      ...qscItems,
      {
        id: `qsc-${activeCategory}-${Date.now()}`,
        category: activeCategory,
        categoryLabel: categoryMeta.label,
        title,
        severity: newQscSeverity,
        deadline: newQscDeadline.trim() || '48小时内',
        needPhoto: activeCategory === 'redline'
      }
    ])
    setNewQscTitle('')
  }

  const handleAddDish = () => {
    const name = newDishName.trim()
    if (!name) {
      toast('请输入重点专项菜品名称', 'warning')
      return
    }
    onChangeDishes([...specialDishes, { id: `sf-${Date.now()}`, name }])
    setNewDishName('')
  }

  const handleMoveDish = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= specialDishes.length) return
    const next = [...specialDishes]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChangeDishes(next)
  }

  return (
    <div className="space-y-4">
      {/* 二级切换：经营机会点 | QSC 检查项 | 专项重点菜品 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-soft)] pb-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { key: 'opportunities', label: '经营机会点', count: opportunities.length },
              { key: 'qsc', label: 'QSC 检查项', count: qscItems.length },
              { key: 'dishes', label: '专项重点菜品', count: specialDishes.length }
            ] as const
          ).map((t) => {
            const active = subTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setSubTab(t.key)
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
                    layoutId="offline-sub-tab-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 -z-10 rounded-[8px] bg-[var(--primary)]/10"
                  />
                ) : null}
                <span>{t.label}</span>
                <span className="ml-1.5 font-mono text-[11px] tabular-nums opacity-75">
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>

        {subTab === 'opportunities' ? (
          <div className="flex flex-wrap items-center gap-4">
            {OFFLINE_OPPORTUNITY_GROUPS.map((grp) => {
              const active = activeOppGroup === grp.key
              const cnt = opportunities.filter((i) => i.groupKey === grp.key).length
              return (
                <button
                  key={grp.key}
                  type="button"
                  onClick={() => {
                    setActiveOppGroup(grp.key)
                    setEditingId(null)
                  }}
                  className={`inline-flex items-center gap-1.5 text-[12px] font-semibold transition-colors active:scale-[0.985] ${
                    active
                      ? 'text-[var(--min-ink)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                  }`}
                >
                  <span>{grp.title}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[var(--primary)]' : 'text-[var(--min-ink-3)]/70'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              )
            })}
          </div>
        ) : subTab === 'qsc' ? (
          <div className="flex flex-wrap items-center gap-4">
            {QSC_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.key
              const cnt = qscItems.filter((i) => i.category === cat.key).length
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.key)
                    setEditingId(null)
                  }}
                  className={`inline-flex items-center gap-1.5 text-[12px] font-semibold transition-colors active:scale-[0.985] ${
                    active
                      ? 'text-[var(--min-ink)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-[var(--primary)]' : 'text-[var(--min-ink-3)]/70'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      {subTab === 'opportunities' ? (
        <div className="space-y-3">
          <div className="divide-y divide-[var(--line-soft)]">
            {visibleOpps.map((item, idx) => {
              const isEditing = editingId === item.id
              return (
                <div key={item.id} className="group py-3 first:pt-1">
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
                            onChangeOpportunities(opportunities.filter((row) => row.id !== item.id))
                          }
                          aria-label="删除"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      </div>
                      <div className="pl-8">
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
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 w-6 shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1 text-left">
                        <div className="text-[13px] font-semibold text-[var(--min-ink)]">
                          {item.title}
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
                            onChangeOpportunities(opportunities.filter((row) => row.id !== item.id))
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

          <div className="space-y-2 border-t border-[var(--line-soft)] pt-3.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newOppTitle}
                onChange={(e) => setNewOppTitle(e.target.value)}
                placeholder={`新增「${oppGroupMeta.title}」机会点名称`}
                className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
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
              className="h-9 w-full rounded-[9px] border border-[var(--neutral-6)] bg-transparent px-3 text-[12px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
            />
          </div>
        </div>
      ) : subTab === 'qsc' ? (
        <div className="space-y-3">
          <div className="hidden items-center gap-2 border-b border-[var(--line-soft)] px-1 pb-2 text-[11px] font-semibold text-[var(--min-ink-3)] sm:grid sm:grid-cols-[26px_minmax(0,1fr)_96px_118px_auto]">
            <span>#</span>
            <span>检查项名称</span>
            <span>严重程度</span>
            <span>整改期限</span>
            <span className="w-[140px] text-right">操作</span>
          </div>
          <div className="divide-y divide-[var(--line-soft)]">
            {visibleQsc.map((item, idx) => {
              const isEditing = editingId === item.id
              return (
                <div
                  key={item.id}
                  className="group grid items-center gap-2 py-2.5 sm:grid-cols-[26px_minmax(0,1fr)_96px_118px_auto]"
                >
                  <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={item.title}
                      aria-label="检查项名称"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeQsc(
                          qscItems.map((row) =>
                            row.id === item.id ? { ...row, title: val } : row
                          )
                        )
                      }}
                      className="h-8 min-w-0 rounded-[8px] border border-[var(--primary)]/50 bg-transparent px-2.5 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                    />
                  ) : (
                    <span className="min-w-0 truncate text-left text-[12.5px] font-medium text-[var(--min-ink)]">
                      {item.title}
                    </span>
                  )}
                  <HandoverSelect
                    size="sm"
                    ariaLabel="严重程度"
                    value={item.severity}
                    options={SEVERITY_OPTIONS}
                    onChange={(val) =>
                      onChangeQsc(
                        qscItems.map((row) =>
                          row.id === item.id ? { ...row, severity: val as QscSeverity } : row
                        )
                      )
                    }
                  />
                  {isEditing ? (
                    <input
                      type="text"
                      value={item.deadline}
                      aria-label="整改期限"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeQsc(
                          qscItems.map((row) =>
                            row.id === item.id ? { ...row, deadline: val } : row
                          )
                        )
                      }}
                      placeholder="整改期限"
                      className="h-8 rounded-[8px] border border-[var(--neutral-7)] bg-transparent px-2 text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none"
                    />
                  ) : (
                    <span className="truncate text-left text-[12px] text-[var(--min-ink-2)]">
                      {item.deadline}
                    </span>
                  )}
                  <div className="flex shrink-0 items-center justify-end gap-1 whitespace-nowrap">
                    {isEditing ? (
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
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingId(item.id)}
                        className="inline-flex h-7 w-[58px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                      >
                        <Ico name="blueprint-pen" size={11} />
                        <span>编辑</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onChangeQsc(
                          qscItems.map((row) =>
                            row.id === item.id ? { ...row, needPhoto: !row.needPhoto } : row
                          )
                        )
                      }
                      title={item.needPhoto ? '需拍照留证（点击取消）' : '点击设为需拍照留证'}
                      className={`h-7 shrink-0 whitespace-nowrap rounded-[7px] px-1.5 text-[11px] font-semibold transition active:scale-[0.97] ${
                        item.needPhoto
                          ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                          : 'text-[var(--min-ink-3)] hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] dark:hover:bg-[#242428]'
                      }`}
                    >
                      拍照
                    </button>
                    <button
                      type="button"
                      disabled={visibleQsc.length <= 1}
                      onClick={() => onChangeQsc(qscItems.filter((row) => row.id !== item.id))}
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

          <div className="grid items-center gap-2 border-t border-[var(--line-soft)] pt-3.5 sm:grid-cols-[minmax(0,1fr)_96px_118px_auto]">
            <input
              type="text"
              value={newQscTitle}
              onChange={(e) => setNewQscTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddQsc()
                }
              }}
              placeholder={`新增「${categoryMeta.label}」检查项`}
              className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
            />
            <HandoverSelect
              size="sm"
              ariaLabel="新增严重程度"
              value={newQscSeverity}
              options={SEVERITY_OPTIONS}
              onChange={(val) => setNewQscSeverity(val as QscSeverity)}
            />
            <input
              type="text"
              value={newQscDeadline}
              onChange={(e) => setNewQscDeadline(e.target.value)}
              placeholder="整改期限"
              className="h-8.5 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-2.5 text-[12px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
            />
            <button
              type="button"
              onClick={handleAddQsc}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
            >
              <Ico name="plus" size={13} />
              <span>添加</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-[var(--line-soft)]">
            {specialDishes.map((dish, idx) => {
              const isEditing = editingId === dish.id
              return (
                <div key={dish.id} className="group flex items-center gap-2 py-2.5">
                  <span className="w-6 shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={dish.name}
                      aria-label="重点菜品名称"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeDishes(
                          specialDishes.map((row, i) => (i === idx ? { ...row, name: val } : row))
                        )
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setEditingId(null)
                      }}
                      className="h-8 min-w-0 flex-1 rounded-[8px] border border-[var(--primary)]/50 bg-transparent px-2.5 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                    />
                  ) : (
                    <span className="min-w-0 flex-1 text-left text-[13px] font-medium text-[var(--min-ink)]">
                      {dish.name}
                    </span>
                  )}
                  <div className="flex shrink-0 items-center gap-0.5">
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null)
                          onCommitSave?.()
                        }}
                        className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] bg-[var(--primary)] text-[11.5px] font-semibold text-[var(--primary-foreground)]"
                      >
                        <Ico name="check" size={11} />
                        <span>完成</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingId(dish.id)}
                        className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                      >
                        <Ico name="blueprint-pen" size={12} />
                        <span>编辑</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveDish(idx, -1)}
                      aria-label="上移"
                      className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                    >
                      <Ico name="chevron-down" size={13} className="rotate-180" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === specialDishes.length - 1}
                      onClick={() => handleMoveDish(idx, 1)}
                      aria-label="下移"
                      className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                    >
                      <Ico name="chevron-down" size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={specialDishes.length <= 1}
                      onClick={() => onChangeDishes(specialDishes.filter((_, i) => i !== idx))}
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

          <div className="flex items-center gap-2 border-t border-[var(--line-soft)] pt-3.5">
            <input
              type="text"
              value={newDishName}
              onChange={(e) => setNewDishName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddDish()
                }
              }}
              placeholder="新增线下巡检重点专项菜品名称"
              className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
            />
            <button
              type="button"
              onClick={handleAddDish}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
            >
              <Ico name="plus" size={13} />
              <span>添加菜品</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

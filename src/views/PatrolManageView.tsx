import { useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileInspectionPanel from '@/components/MobileInspectionPanel'
import { OfflineConfigEditor } from '@/components/patrol/OfflineConfigEditor'
import {
  OPENING_SECTION_DEFS,
  OpeningConfigEditor
} from '@/components/patrol/OpeningConfigEditor'
import {
  resetPatrolConfig,
  savePatrolConfig,
  usePatrolConfig,
  type OpeningCheckTemplateItem,
  type OpeningSectionKey,
  type PatrolConfigState,
  type PatrolTemplateItem
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { useIsMobileViewport } from '@/lib/viewport'
import { getSession } from '@/utils/auth'

type ConfigSection = 'opening' | 'offline' | 'online' | 'self_rules'

function cloneDraft(cfg: PatrolConfigState): Omit<PatrolConfigState, 'updatedAt'> {
  const openingSections: Partial<Record<OpeningSectionKey, OpeningCheckTemplateItem[]>> = {}
  for (const [k, list] of Object.entries(cfg.openingSections)) {
    if (Array.isArray(list)) {
      openingSections[k as OpeningSectionKey] = list.map((item) => ({ ...item }))
    }
  }
  return {
    openingSections,
    offlineOpportunities: cfg.offlineOpportunities.map((i) => ({ ...i })),
    offlineQscItems: cfg.offlineQscItems.map((i) => ({ ...i })),
    offlineSpecialDishes: cfg.offlineSpecialDishes.map((i) => ({ ...i })),
    offlineChecklist: cfg.offlineChecklist.map((i) => ({ ...i })),
    onlineChecklist: cfg.onlineChecklist.map((i) => ({ ...i })),
    selfCheckChecklist: cfg.selfCheckChecklist.map((i) => ({ ...i })),
    rules: { ...cfg.rules }
  }
}

export default function PatrolManageView() {
  const navigate = useNavigate()
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  const isDark = useWorkspaceTheme() === 'dark'
  const savedConfig = usePatrolConfig()

  const [section, setSection] = useState<ConfigSection>('opening')
  const [draft, setDraft] = useState<Omit<PatrolConfigState, 'updatedAt'>>(() =>
    cloneDraft(savedConfig)
  )
  const [editingSimpleId, setEditingSimpleId] = useState<string | null>(null)
  const [newGroup, setNewGroup] = useState('')
  const [newTitle, setNewTitle] = useState('')

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(cloneDraft(savedConfig)),
    [draft, savedConfig]
  )

  if (isMobileViewport) {
    const mobilePatrolVars = (
      isDark
        ? {
            '--ios-bg': '#09090B',
            '--ios-surface': '#1A1A1D',
            '--ios-surface-2': '#242428',
            '--ios-ink': '#FFFFFF',
            '--ios-ink-2': 'rgba(255, 255, 255, 0.72)',
            '--ios-ink-3': 'rgba(255, 255, 255, 0.46)',
            '--ios-lime': '#637BFF',
            '--ios-lime-ink': '#FFFFFF',
            '--ios-lime-soft': 'rgba(99, 123, 255, 0.18)',
            '--ios-border': 'rgba(255, 255, 255, 0.08)',
            '--ios-orange': '#FB923C',
            '--ios-accent-text': '#A5B4FC'
          }
        : {
            '--ios-bg': '#F4F4F5',
            '--ios-surface': '#FFFFFF',
            '--ios-surface-2': '#EBECEF',
            '--ios-ink': '#18181B',
            '--ios-ink-2': '#52525B',
            '--ios-ink-3': '#71717A',
            '--ios-lime': '#4F46E5',
            '--ios-lime-ink': '#FFFFFF',
            '--ios-lime-soft': 'rgba(79, 70, 229, 0.12)',
            '--ios-border': 'rgba(24, 24, 27, 0.08)',
            '--ios-orange': '#F97316',
            '--ios-accent-text': '#4F46E5'
          }
    ) as CSSProperties

    return (
      <div
        style={mobilePatrolVars}
        className="patrol-mobile-host mx-auto w-full max-w-xl px-4 pb-6 pt-2"
      >
        <style>{`
          .patrol-mobile-host .ios-card {
            background: var(--ios-surface);
            border: 0;
            box-shadow: ${
              isDark
                ? '0 12px 28px -16px rgba(0, 0, 0, 0.72)'
                : '0 6px 20px -10px rgba(24, 24, 27, 0.08)'
            };
          }
        `}</style>
        <MobileInspectionPanel
          accessRole="supervisor"
          inspectorName={session?.displayName ?? '区域督导'}
          mode="responsive"
          onNotice={(msg) => toast(msg, 'success')}
        />
      </div>
    )
  }

  const openingTotalCount = OPENING_SECTION_DEFS.reduce(
    (sum, def) => sum + (draft.openingSections[def.key]?.length ?? def.defaults.length),
    0
  )

  const updateSimpleList = (
    field: 'onlineChecklist' | 'selfCheckChecklist',
    updater: (prev: PatrolTemplateItem[]) => PatrolTemplateItem[]
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: updater(prev[field])
    }))
  }

  const renderSimpleChecklistEditor = (
    field: 'onlineChecklist' | 'selfCheckChecklist',
    defaultGroup: string,
    placeholderText: string
  ) => {
    const list = draft[field]
    const handleAdd = () => {
      const title = newTitle.trim()
      if (!title) {
        toast('请输入核查项内容', 'warning')
        return
      }
      const group = newGroup.trim() || defaultGroup
      updateSimpleList(field, (prev) => [
        ...prev,
        { id: `${field}-${Date.now()}`, group, title }
      ])
      setNewTitle('')
    }

    const handleMove = (index: number, delta: -1 | 1) => {
      updateSimpleList(field, (prev) => {
        const target = index + delta
        if (target < 0 || target >= prev.length) return prev
        const next = [...prev]
        const [item] = next.splice(index, 1)
        next.splice(target, 0, item)
        return next
      })
    }

    return (
      <div className="space-y-3">
        <div className="hidden items-center gap-2 border-b border-[var(--line-soft)] px-1 pb-2 text-[11px] font-semibold text-[var(--min-ink-3)] sm:grid sm:grid-cols-[26px_132px_minmax(0,1fr)_auto]">
          <span>#</span>
          <span>检查分组</span>
          <span>核查标准内容</span>
          <span className="w-[152px] text-right">操作</span>
        </div>
        <div className="divide-y divide-[var(--line-soft)]">
          {list.map((item, idx) => {
            const isEditing = editingSimpleId === item.id
            return (
              <div
                key={item.id}
                className="group grid items-center gap-2 py-2.5 sm:grid-cols-[26px_132px_minmax(0,1fr)_auto]"
              >
                <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                {isEditing ? (
                  <>
                    <input
                      type="text"
                      value={item.group}
                      aria-label="检查分组"
                      onChange={(e) => {
                        const val = e.target.value
                        updateSimpleList(field, (prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, group: val } : row))
                        )
                      }}
                      placeholder="分组名"
                      className="h-8 rounded-[8px] border border-[var(--neutral-7)] bg-transparent px-2 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none"
                    />
                    <input
                      type="text"
                      autoFocus
                      value={item.title}
                      aria-label="核查项内容"
                      onChange={(e) => {
                        const val = e.target.value
                        updateSimpleList(field, (prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, title: val } : row))
                        )
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setEditingSimpleId(null)
                      }}
                      placeholder="输入核查标准内容"
                      className="h-8 min-w-0 rounded-[8px] border border-[var(--primary)]/50 bg-transparent px-2.5 text-[12.5px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
                    />
                  </>
                ) : (
                  <>
                    <span className="truncate text-left text-[12.5px] font-semibold text-[var(--min-ink-2)]">
                      {item.group}
                    </span>
                    <span className="min-w-0 text-left text-[12.5px] text-[var(--min-ink)]">
                      {item.title}
                    </span>
                  </>
                )}
                <div className="flex shrink-0 items-center justify-end gap-0.5 whitespace-nowrap">
                  {isEditing ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSimpleId(null)
                        handleSave()
                      }}
                      className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] bg-[var(--primary)] text-[11.5px] font-semibold text-[var(--primary-foreground)]"
                    >
                      <Ico name="check" size={11} />
                      <span>完成</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingSimpleId(item.id)}
                      className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                    >
                      <Ico name="blueprint-pen" size={12} />
                      <span>编辑</span>
                    </button>
                  )}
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
                    disabled={idx === list.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label="下移"
                    className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                  >
                    <Ico name="chevron-down" size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={list.length <= 1}
                    onClick={() =>
                      updateSimpleList(field, (prev) => prev.filter((_, i) => i !== idx))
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

        <div className="grid items-center gap-2 border-t border-[var(--line-soft)] pt-3.5 sm:grid-cols-[148px_minmax(0,1fr)_auto]">
          <input
            type="text"
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            placeholder={`分组（默认：${defaultGroup}）`}
            className="h-9 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleAdd()
              }
            }}
            placeholder={placeholderText}
            className="h-9 min-w-0 rounded-[9px] border border-[var(--neutral-7)] bg-transparent px-3 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15"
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
      </div>
    )
  }

  const handleSave = () => {
    savePatrolConfig(draft)
    toast('已保存并下发至开店带教与巡店任务', 'success')
  }

  const handleReset = () => {
    const next = resetPatrolConfig()
    setDraft(cloneDraft(next))
    toast('已恢复默认巡店资料配置', 'success')
  }

  return (
    <div className="space-y-5 px-1 pb-8">
      {/* 页头 */}
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            巡店后台
          </h1>
          {dirty ? (
            <span className="rounded-full bg-[var(--min-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-amber-ink)]">
              未保存
            </span>
          ) : (
            <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--min-ink-3)]">
              已同步 · {savedConfig.updatedAt}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--neutral-7)] bg-[var(--surface)] px-3.5 text-[12.5px] font-semibold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.985] dark:bg-[#1a1a1d] dark:hover:bg-[#242428]"
          >
            <Ico name="refresh" size={13} />
            <span>恢复默认</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Ico name="send" size={13} />
            <span>保存并下发</span>
          </button>
        </div>
      </header>

      {/* 主体：左配置区 + 右概览区 */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_310px]">
        <section className="space-y-4 rounded-[22px] bg-[var(--surface)] p-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
          {/* 一级 Tab：纯文字极简下划线导航 */}
          <div className="flex flex-wrap items-center gap-6 border-b border-[var(--line-soft)]">
            {(
              [
                { key: 'opening', label: '开店巡检' },
                { key: 'offline', label: '线下巡检' },
                { key: 'online', label: '线上巡检' },
                { key: 'self_rules', label: '门店自检' }
              ] as const
            ).map((tab) => {
              const active = section === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setSection(tab.key)
                    setNewGroup('')
                    setNewTitle('')
                  }}
                  className={`relative pb-3 pt-0.5 text-[14px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active ? (
                    <motion.span
                      layoutId="patrol-config-section-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[var(--primary)]"
                    />
                  ) : null}
                </button>
              )
            })}
          </div>

          {section === 'opening' ? (
            <OpeningConfigEditor
              openingSections={draft.openingSections}
              onChangeSection={(key, items) =>
                setDraft((prev) => ({
                  ...prev,
                  openingSections: {
                    ...prev.openingSections,
                    [key]: items
                  }
                }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'offline' ? (
            <OfflineConfigEditor
              opportunities={draft.offlineOpportunities}
              qscItems={draft.offlineQscItems}
              specialDishes={draft.offlineSpecialDishes}
              onChangeOpportunities={(next) =>
                setDraft((prev) => ({ ...prev, offlineOpportunities: next }))
              }
              onChangeQsc={(next) =>
                setDraft((prev) => ({ ...prev, offlineQscItems: next }))
              }
              onChangeDishes={(next) =>
                setDraft((prev) => ({ ...prev, offlineSpecialDishes: next }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'online' ? (
            renderSimpleChecklistEditor(
              'onlineChecklist',
              '明厨监控',
              '新增线上巡检核查项内容，按回车或点击添加'
            )
          ) : (
            <div className="space-y-2.5">
              <h3 className="text-[13.5px] font-bold text-[var(--min-ink)]">
                阿蛮学院 · 门店管理层自检清单
              </h3>
              {renderSimpleChecklistEditor(
                'selfCheckChecklist',
                '出品品质',
                '新增门店自检核查项内容，按回车或点击添加'
              )}
            </div>
          )}
        </section>

        {/* 右侧：当前生效模板总览 */}
        <aside className="space-y-4">
          <div className="rounded-[22px] bg-[var(--surface)] p-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
            <h2 className="text-[14px] font-bold text-[var(--min-ink)]">巡检模板总览</h2>
            <div className="mt-2.5 divide-y divide-[var(--line-soft)]">
              {(
                [
                  { key: 'opening', label: '开店巡检（5 阶段）', count: `${openingTotalCount} 项` },
                  {
                    key: 'offline',
                    label: '线下巡检（机会点 + QSC + 专项）',
                    count: `${draft.offlineOpportunities.length + draft.offlineQscItems.length + draft.offlineSpecialDishes.length} 项`
                  },
                  { key: 'online', label: '线上巡检', count: `${draft.onlineChecklist.length} 项` },
                  {
                    key: 'self_rules',
                    label: '门店管理层自检',
                    count: `${draft.selfCheckChecklist.length} 项`
                  }
                ] as const
              ).map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => setSection(row.key)}
                  className={`flex w-full items-center justify-between py-2.5 text-left transition active:scale-[0.99] ${
                    section === row.key
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--min-ink)] hover:text-[var(--primary)]'
                  }`}
                >
                  <span className="text-[12.5px] font-semibold">{row.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                      section === row.key
                        ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                        : 'text-[var(--min-ink-3)]'
                    }`}
                  >
                    {row.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-3 border-t border-[var(--line-soft)] pt-3">
              <button
                type="button"
                onClick={() => navigate('/settings?tab=patrol')}
                className="flex w-full items-center justify-between text-[12px] font-semibold text-[var(--min-ink-2)] transition hover:text-[var(--primary)]"
              >
                <span>巡检周期与规则设置</span>
                <Ico name="chevron-right" size={14} />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileInspectionPanel from '@/components/MobileInspectionPanel'
import { OfflineConfigEditor } from '@/components/patrol/OfflineConfigEditor'
import {
  OPENING_SECTION_DEFS,
  OpeningConfigEditor
} from '@/components/patrol/OpeningConfigEditor'
import { OpportunitiesConfigEditor } from '@/components/patrol/OpportunitiesConfigEditor'
import { SelfCheckConfigEditor } from '@/components/patrol/SelfCheckConfigEditor'
import { SpecialDishDispatchEditor } from '@/components/patrol/SpecialDishDispatchEditor'
import {
  resetPatrolConfig,
  savePatrolConfig,
  usePatrolConfig,
  type OpeningCheckTemplateItem,
  type OpeningSectionKey,
  type PatrolConfigState
} from '@/data/patrol-config'
import { SPRING_PILL } from '@/lib/motion'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { useIsMobileViewport } from '@/lib/viewport'
import { getSession } from '@/utils/auth'

type PatrolPerspective = 'operations' | 'store' | 'special'
type ConfigSection =
  | 'opening'
  | 'offline'
  | 'online'
  | 'self_open'
  | 'self_close'
  | 'special_dishes'
  | 'special_opps'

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
    specialDishDispatch: {
      dispatched: Boolean(cfg.specialDishDispatch?.dispatched),
      targetStoreIds: [...(cfg.specialDishDispatch?.targetStoreIds ?? [])],
      targetStoreNames: [...(cfg.specialDishDispatch?.targetStoreNames ?? [])],
      dispatchedAt: cfg.specialDishDispatch?.dispatchedAt
    },
    offlineFoodSafety: cfg.offlineFoodSafety.map((i) => ({ ...i })),
    offlineRedline: cfg.offlineRedline.map((i) => ({ ...i })),
    offlineStorage: cfg.offlineStorage.map((i) => ({ ...i })),
    offlineChecklist: cfg.offlineChecklist.map((i) => ({ ...i })),
    onlineChecklist: cfg.onlineChecklist.map((i) => ({ ...i })),
    selfCheckChecklist: cfg.selfCheckChecklist.map((i) => ({ ...i })),
    selfCheckOpenChecklist: cfg.selfCheckOpenChecklist.map((i) => ({ ...i })),
    selfCheckCloseChecklist: cfg.selfCheckCloseChecklist.map((i) => ({ ...i })),
    rules: { ...cfg.rules }
  }
}

export default function PatrolManageView() {
  const navigate = useNavigate()
  const session = getSession()
  const isMobileViewport = useIsMobileViewport()
  const isDark = useWorkspaceTheme() === 'dark'
  const savedConfig = usePatrolConfig()

  const [perspective, setPerspective] = useState<PatrolPerspective>('operations')
  const [section, setSection] = useState<ConfigSection>('opening')

  const switchPerspective = (next: PatrolPerspective) => {
    setPerspective(next)
    if (next === 'operations') {
      if (section !== 'opening' && section !== 'offline' && section !== 'online') {
        setSection('opening')
      }
    } else if (next === 'store') {
      if (section !== 'self_open' && section !== 'self_close') {
        setSection('self_open')
      }
    } else {
      if (section !== 'special_dishes' && section !== 'special_opps') {
        setSection('special_dishes')
      }
    }
  }

  const selectSection = (next: ConfigSection) => {
    setPerspective(
      next === 'self_open' || next === 'self_close'
        ? 'store'
        : next === 'special_dishes' || next === 'special_opps'
          ? 'special'
          : 'operations'
    )
    setSection(next)
  }
  const [draft, setDraft] = useState<Omit<PatrolConfigState, 'updatedAt'>>(() =>
    cloneDraft(savedConfig)
  )

  /* 云端水合或跨标签页同步更新时，自动对齐本地草稿 */
  useEffect(() => {
    setDraft(cloneDraft(savedConfig))
  }, [savedConfig])

  /** 更新草稿并立即持久化到本地与云端，避免未点右上角按钮直接刷新导致丢失 */
  const updateDraftAndPersist = (
    updater: (
      prev: Omit<PatrolConfigState, 'updatedAt'>
    ) => Omit<PatrolConfigState, 'updatedAt'>
  ) => {
    setDraft((prev) => {
      const next = updater(prev)
      savePatrolConfig(next)
      return next
    })
  }

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(cloneDraft(savedConfig)),
    [draft, savedConfig]
  )

  /* 线下巡检 4 大板块实时评分体系计算（总分 / 占比 / ≥2分重点项） */
  const offlineScoreSummary = useMemo(() => {
    const maxPosScore = (scores?: number[]): number => {
      if (!scores || scores.length === 0) return 0
      const pos = scores.filter((v) => v > 0)
      return pos.length > 0 ? Math.max(...pos) : 0
    }
    const calcBucket = (
      key: string,
      label: string,
      list: Array<{ scoreOptions?: number[] }>
    ) => {
      let points = 0
      let keyItems = 0
      for (const item of list) {
        const s = maxPosScore(item.scoreOptions)
        points += s
        if (s >= 2) keyItems += 1
      }
      return { key, label, count: list.length, points, keyItems }
    }
    const rows = [
      calcBucket('qsc', 'QSC管控', draft.offlineQscItems),
      calcBucket('storage', '储存规范', draft.offlineStorage),
      calcBucket('food_safety', '食安管理', draft.offlineFoodSafety),
      calcBucket('redline', '企业红线', draft.offlineRedline)
    ]
    const totalPoints = rows.reduce((s, r) => s + r.points, 0)
    const totalKeyItems = rows.reduce((s, r) => s + r.keyItems, 0)
    return {
      rows: rows.map((r) => ({
        ...r,
        pct: totalPoints > 0 ? ((r.points / totalPoints) * 100).toFixed(1) : '0.0'
      })),
      totalPoints,
      totalKeyItems
    }
  }, [
    draft.offlineQscItems,
    draft.offlineStorage,
    draft.offlineFoodSafety,
    draft.offlineRedline
  ])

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
        <section className="space-y-4 rounded-[22px] bg-[var(--surface)] p-6 shadow-[0_12px_32px_-12px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
          {/* 视角切换：营运视角 / 门店视角 / 专项视角 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="巡店配置视角"
              className="inline-flex items-center rounded-full bg-[var(--neutral-3)] p-1 dark:bg-[#242428]"
            >
              {(
                [
                  { key: 'operations', label: '营运视角' },
                  { key: 'store', label: '门店视角' },
                  { key: 'special', label: '专项视角' }
                ] as const
              ).map((item) => {
                const active = perspective === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchPerspective(item.key)}
                    className={`relative rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                      active
                        ? 'text-[var(--primary-foreground)]'
                        : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="patrol-perspective-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-full bg-[var(--primary)]"
                      />
                    ) : null}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 一级 Tab：纯文字极简下划线导航 */}
          <div className="flex flex-wrap items-center gap-6 border-b border-[var(--line-soft)]">
            {(perspective === 'operations'
              ? ([
                  { key: 'opening', label: '开店巡检' },
                  { key: 'offline', label: '线下巡检' },
                  { key: 'online', label: '线上巡检' }
                ] as const)
              : perspective === 'store'
                ? ([
                    { key: 'self_open', label: '开档自检' },
                    { key: 'self_close', label: '收档自检' }
                  ] as const)
                : ([
                    { key: 'special_dishes', label: '专项重点菜品' },
                    { key: 'special_opps', label: '经营机会点' }
                  ] as const)
            ).map((tab) => {
              const active = section === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => selectSection(tab.key)}
                  className={`relative pb-3 pt-0.5 text-[14px] font-semibold transition-colors ${
                    active
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active ? (
                    <motion.span
                      layoutId={`patrol-config-section-pill-${perspective}`}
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
                updateDraftAndPersist((prev) => ({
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
              qscItems={draft.offlineQscItems}
              foodSafetyItems={draft.offlineFoodSafety}
              redlineItems={draft.offlineRedline}
              storageItems={draft.offlineStorage}
              onChangeQsc={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineQscItems: next }))
              }
              onChangeFoodSafety={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineFoodSafety: next }))
              }
              onChangeRedline={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineRedline: next }))
              }
              onChangeStorage={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineStorage: next }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'online' ? (
            <SelfCheckConfigEditor
              items={draft.onlineChecklist}
              placeholderText="输入线上巡检核查标准内容"
              onChange={(next) =>
                updateDraftAndPersist((prev) => ({
                  ...prev,
                  onlineChecklist: next
                }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'self_open' ? (
            <SelfCheckConfigEditor
              items={draft.selfCheckOpenChecklist}
              placeholderText="输入开档自检核查标准内容"
              onChange={(next) =>
                updateDraftAndPersist((prev) => ({
                  ...prev,
                  selfCheckOpenChecklist: next,
                  selfCheckChecklist: next
                }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'self_close' ? (
            <SelfCheckConfigEditor
              items={draft.selfCheckCloseChecklist}
              placeholderText="输入收档自检核查标准内容"
              onChange={(next) =>
                updateDraftAndPersist((prev) => ({
                  ...prev,
                  selfCheckCloseChecklist: next
                }))
              }
              onCommitSave={handleSave}
            />
          ) : section === 'special_dishes' ? (
            <SpecialDishDispatchEditor
              dishes={draft.offlineSpecialDishes}
              dispatch={draft.specialDishDispatch}
              onChangeDishes={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineSpecialDishes: next }))
              }
              onChangeDispatch={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, specialDishDispatch: next }))
              }
              onExecuteDispatch={(nextDispatch) => {
                const nextDraft = { ...draft, specialDishDispatch: nextDispatch }
                setDraft(nextDraft)
                savePatrolConfig(nextDraft)
                toast(`已向 ${nextDispatch.targetStoreIds.length} 家指定门店执行下发`, 'success')
              }}
              onRevokeDispatch={() => {
                const nextDispatch = {
                  ...draft.specialDishDispatch,
                  dispatched: false
                }
                const nextDraft = { ...draft, specialDishDispatch: nextDispatch }
                setDraft(nextDraft)
                savePatrolConfig(nextDraft)
                toast('已撤回专项菜品表下发', 'info')
              }}
              onCommitSave={handleSave}
            />
          ) : (
            <OpportunitiesConfigEditor
              opportunities={draft.offlineOpportunities}
              onChangeOpportunities={(next) =>
                updateDraftAndPersist((prev) => ({ ...prev, offlineOpportunities: next }))
              }
              onCommitSave={handleSave}
            />
          )}
        </section>

        {/* 右侧：当前生效模板总览 */}
        <aside className="space-y-4">
          <div className="rounded-[22px] bg-[var(--surface)] p-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
            <h2 className="text-[14px] font-bold text-[var(--min-ink)]">巡检模板总览</h2>

            <div className="mt-3 space-y-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--min-ink-3)]">营运视角</div>
                <div className="mt-1 divide-y divide-[var(--line-soft)]">
                  {(
                    [
                      { key: 'opening', label: '开店巡检', count: `${openingTotalCount} 项` },
                      {
                        key: 'offline',
                        label: '线下巡检',
                        count: `${draft.offlineQscItems.length + draft.offlineFoodSafety.length + draft.offlineRedline.length + draft.offlineStorage.length} 项`
                      },
                      { key: 'online', label: '线上巡检', count: `${draft.onlineChecklist.length} 项` }
                    ] as const
                  ).map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => selectSection(row.key)}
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
              </div>

              <div className="border-t border-[var(--line-soft)] pt-3">
                <div className="text-[11px] font-semibold text-[var(--min-ink-3)]">门店视角</div>
                <div className="mt-1 divide-y divide-[var(--line-soft)]">
                  {(
                    [
                      {
                        key: 'self_open',
                        label: '开档自检',
                        count: `${draft.selfCheckOpenChecklist.length} 项`
                      },
                      {
                        key: 'self_close',
                        label: '收档自检',
                        count: `${draft.selfCheckCloseChecklist.length} 项`
                      }
                    ] as const
                  ).map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => selectSection(row.key)}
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
              </div>
              <div className="border-t border-[var(--line-soft)] pt-3">
                <div className="text-[11px] font-semibold text-[var(--min-ink-3)]">专项视角</div>
                <div className="mt-1 divide-y divide-[var(--line-soft)]">
                  <button
                    type="button"
                    onClick={() => selectSection('special_dishes')}
                    className={`flex w-full items-center justify-between py-2.5 text-left transition active:scale-[0.99] ${
                      section === 'special_dishes'
                        ? 'text-[var(--primary)]'
                        : 'text-[var(--min-ink)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span className="text-[12.5px] font-semibold">专项重点菜品</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                        section === 'special_dishes'
                          ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                          : 'text-[var(--min-ink-3)]'
                      }`}
                    >
                      {draft.offlineSpecialDishes.length} 项
                      {draft.specialDishDispatch.dispatched
                        ? ` · ${draft.specialDishDispatch.targetStoreIds.length}店`
                        : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => selectSection('special_opps')}
                    className={`flex w-full items-center justify-between py-2.5 text-left transition active:scale-[0.99] ${
                      section === 'special_opps'
                        ? 'text-[var(--primary)]'
                        : 'text-[var(--min-ink)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span className="text-[12.5px] font-semibold">经营机会点</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                        section === 'special_opps'
                          ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                          : 'text-[var(--min-ink-3)]'
                      }`}
                    >
                      {draft.offlineOpportunities.length} 项
                    </span>
                  </button>
                </div>
              </div>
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

          {/* 线下巡检评分体系（仅打开「线下巡检」时展示） */}
          {section === 'offline' ? (
            <div className="rounded-[22px] bg-[var(--surface)] p-5 shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-bold text-[var(--min-ink)]">线下巡检评分体系</h2>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    offlineScoreSummary.totalPoints === 100
                      ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                      : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                  }`}
                >
                  {offlineScoreSummary.totalPoints} 分
                </span>
              </div>

              <div className="mt-3">
                <div className="grid grid-cols-[minmax(0,1fr)_44px_54px_42px] items-center gap-1 border-b border-[var(--line-soft)] pb-2 text-[11px] font-semibold text-[var(--min-ink-3)]">
                  <span>板块</span>
                  <span className="text-right">分值</span>
                  <span className="text-right">占比</span>
                  <span className="text-right">≥2分</span>
                </div>
                <div className="divide-y divide-[var(--line-soft)]">
                  {offlineScoreSummary.rows.map((row) => (
                    <div
                      key={row.key}
                      className="grid grid-cols-[minmax(0,1fr)_44px_54px_42px] items-center gap-1 py-2 text-[12px]"
                    >
                      <span className="truncate font-semibold text-[var(--min-ink)]">
                        {row.label}
                      </span>
                      <span
                        className={`text-right font-mono font-semibold tabular-nums ${
                          row.key === 'redline'
                            ? 'text-[var(--min-coral-ink)]'
                            : 'text-[var(--min-ink-2)]'
                        }`}
                      >
                        {row.key === 'redline' ? '归零' : row.points}
                      </span>
                      <span className="text-right font-mono tabular-nums text-[var(--min-ink-3)]">
                        {row.pct}%
                      </span>
                      <span className="text-right font-mono font-semibold tabular-nums text-[var(--min-amber-ink)]">
                        {row.keyItems}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_44px_54px_42px] items-center gap-1 border-t border-[var(--line-soft)] pt-2.5 text-[12px] font-bold">
                  <span className="text-[var(--min-ink)]">合计</span>
                  <span className="text-right font-mono tabular-nums text-[var(--primary)]">
                    {offlineScoreSummary.totalPoints}
                  </span>
                  <span className="text-right font-mono tabular-nums text-[var(--min-ink)]">
                    {offlineScoreSummary.totalPoints > 0 ? '100.0%' : '0.0%'}
                  </span>
                  <span className="text-right font-mono tabular-nums text-[var(--min-ink)]">
                    {offlineScoreSummary.totalKeyItems}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

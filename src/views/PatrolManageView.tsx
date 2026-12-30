import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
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
import { OverdueAuditPanel } from '@/components/patrol/OverdueAuditPanel'
import { SpecialDishDispatchEditor } from '@/components/patrol/SpecialDishDispatchEditor'
import { StoreChecklistConfigEditor } from '@/components/patrol/StoreChecklistConfigEditor'
import {
  getEffectiveRectifyStatus,
  usePatrolRectifyTasks
} from '@/data/patrol-rectify'
import { recordOperationLog } from '@/data/operation-logs'
import {
  DEFAULT_OFFLINE_MAJOR_CATEGORIES,
  DEFAULT_ONLINE_MAJOR_CATEGORIES,
  DEFAULT_OPENING_MAJOR_CATEGORIES,
  DEFAULT_OPENING_SUB_CATEGORIES,
  DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES,
  DEFAULT_SELF_CHECK_MAJOR_CATEGORIES,
  resetPatrolConfig,
  savePatrolConfig,
  usePatrolConfig,
  type OpeningCheckTemplateItem,
  type PatrolConfigState
} from '@/data/patrol-config'
import { usePatrolAccessScope } from '@/data/patrol-reports'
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
  | 'special_overdue_audit'

function getOfflineItemsForMajor(
  draft: Omit<PatrolConfigState, 'updatedAt'>,
  key: string
): Array<{ scoreOptions?: number[] }> {
  if (key === 'qsc') return draft.offlineQscItems
  if (key === 'storage') return draft.offlineStorage
  if (key === 'food_safety') return draft.offlineFoodSafety
  if (key === 'redline') return draft.offlineRedline
  if (key === 'ledger') return draft.offlineLedger
  if (key === 'food_safety_risk') return draft.offlineFoodSafetyRisk
  return draft.offlineCustomChecklists[key] ?? []
}

function cloneDraft(cfg: PatrolConfigState): Omit<PatrolConfigState, 'updatedAt'> {
  const openingSections: Record<string, OpeningCheckTemplateItem[]> = {}
  for (const [k, list] of Object.entries(cfg.openingSections)) {
    if (Array.isArray(list)) {
      openingSections[k] = list.map((item) => ({ ...item }))
    }
  }
  return {
    openingSections,
    openingMajorCategories: (
      cfg.openingMajorCategories ?? DEFAULT_OPENING_MAJOR_CATEGORIES
    ).map((c) => ({ ...c })),
    openingSubCategories: Object.fromEntries(
      Object.entries(cfg.openingSubCategories ?? DEFAULT_OPENING_SUB_CATEGORIES).map(
        ([k, list]) => [k, Array.isArray(list) ? list.map((c) => ({ ...c })) : []]
      )
    ),
    offlineOpportunities: cfg.offlineOpportunities.map((i) => ({ ...i })),
    opportunityMajorCategories: (
      cfg.opportunityMajorCategories ?? DEFAULT_OPPORTUNITY_MAJOR_CATEGORIES
    ).map((c) => ({ ...c })),
    opportunitySubCategories: Object.fromEntries(
      Object.entries(cfg.opportunitySubCategories ?? {}).map(([k, list]) => [
        k,
        Array.isArray(list) ? list.map((c) => ({ ...c })) : []
      ])
    ),
    offlineMajorCategories: (
      cfg.offlineMajorCategories ?? DEFAULT_OFFLINE_MAJOR_CATEGORIES
    ).map((c) => ({ ...c })),
    offlineQscCategories: cfg.offlineQscCategories.map((c) => ({ ...c })),
    offlineSubCategories: Object.fromEntries(
      Object.entries(cfg.offlineSubCategories ?? {}).map(([k, list]) => [
        k,
        Array.isArray(list) ? list.map((c) => ({ ...c })) : []
      ])
    ),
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
    offlineLedger: cfg.offlineLedger.map((i) => ({ ...i })),
    offlineFoodSafetyRisk: cfg.offlineFoodSafetyRisk.map((i) => ({ ...i })),
    offlineCustomChecklists: Object.fromEntries(
      Object.entries(cfg.offlineCustomChecklists ?? {}).map(([k, list]) => [
        k,
        Array.isArray(list) ? list.map((i) => ({ ...i })) : []
      ])
    ),
    offlineChecklist: cfg.offlineChecklist.map((i) => ({ ...i })),
    onlineChecklist: cfg.onlineChecklist.map((i) => ({ ...i })),
    onlineMajorCategories: (
      cfg.onlineMajorCategories ?? DEFAULT_ONLINE_MAJOR_CATEGORIES
    ).map((c) => ({ ...c })),
    onlineSubCategories: Object.fromEntries(
      Object.entries(cfg.onlineSubCategories ?? {}).map(([k, list]) => [
        k,
        Array.isArray(list) ? list.map((c) => ({ ...c })) : []
      ])
    ),
    selfCheckChecklist: cfg.selfCheckChecklist.map((i) => ({ ...i })),
    selfCheckOpenChecklist: cfg.selfCheckOpenChecklist.map((i) => ({ ...i })),
    selfCheckCloseChecklist: cfg.selfCheckCloseChecklist.map((i) => ({ ...i })),
    selfCheckMajorCategories: {
      self_open: (
        cfg.selfCheckMajorCategories?.self_open ??
        DEFAULT_SELF_CHECK_MAJOR_CATEGORIES.self_open
      ).map((c) => ({ ...c })),
      self_close: (
        cfg.selfCheckMajorCategories?.self_close ??
        DEFAULT_SELF_CHECK_MAJOR_CATEGORIES.self_close
      ).map((c) => ({ ...c }))
    },
    selfCheckSubCategories: {
      self_open: Object.fromEntries(
        Object.entries(cfg.selfCheckSubCategories?.self_open ?? {}).map(([k, list]) => [
          k,
          Array.isArray(list) ? list.map((c) => ({ ...c })) : []
        ])
      ),
      self_close: Object.fromEntries(
        Object.entries(cfg.selfCheckSubCategories?.self_close ?? {}).map(([k, list]) => [
          k,
          Array.isArray(list) ? list.map((c) => ({ ...c })) : []
        ])
      )
    },
    rules: { ...cfg.rules }
  }
}

export default function PatrolManageView() {
  const navigate = useNavigate()
  const session = getSession()
  const patrolScope = usePatrolAccessScope()
  const canEditPatrolConfig =
    patrolScope.canAuditCompliance ||
    (patrolScope.level === 'all' && session?.role !== 'staff')
  const isMobileViewport = useIsMobileViewport()
  const isDark = useWorkspaceTheme() === 'dark'
  const savedConfig = usePatrolConfig()
  const rectifyTasks = usePatrolRectifyTasks()
  const overdueAuditCount = useMemo(
    () =>
      rectifyTasks.filter((t) => {
        if (getEffectiveRectifyStatus(t) !== 'overdue_pending_audit') return false
        if (patrolScope.level === 'all') return true
        return patrolScope.matchesStoreName(
          t.storeName,
          t.inspectorName,
          t.storeId,
          t.region,
          t.inspectorUsername
        )
      }).length,
    [rectifyTasks, patrolScope]
  )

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
      if (
        section !== 'special_dishes' &&
        section !== 'special_opps' &&
        section !== 'special_overdue_audit'
      ) {
        setSection('special_dishes')
      }
    }
  }

  const selectSection = (next: ConfigSection) => {
    setPerspective(
      next === 'self_open' || next === 'self_close'
        ? 'store'
        : next === 'special_dishes' ||
            next === 'special_opps' ||
            next === 'special_overdue_audit'
          ? 'special'
          : 'operations'
    )
    setSection(next)
  }
  const [draft, setDraft] = useState<Omit<PatrolConfigState, 'updatedAt'>>(() =>
    cloneDraft(savedConfig)
  )

  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(cloneDraft(savedConfig)),
    [draft, savedConfig]
  )
  const dirtyRef = useRef(false)
  dirtyRef.current = dirty

  /* 云端水合或跨标签页同步更新时，仅在无未保存草稿时自动对齐，避免冲掉本地编辑 */
  useEffect(() => {
    if (!dirtyRef.current) {
      setDraft(cloneDraft(savedConfig))
    }
  }, [savedConfig])

  /* 有未保存改动时刷新/关闭页面给出提醒，防止误丢草稿 */
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  /** 仅更新本地草稿，不直接写库或下发督导端；统一由右上角「保存并下发」发布 */
  const updateDraft = (
    updater: (
      prev: Omit<PatrolConfigState, 'updatedAt'>
    ) => Omit<PatrolConfigState, 'updatedAt'>
  ) => {
    setDraft((prev) => updater(prev))
  }

  const handleDiscardDraft = () => {
    setDraft(cloneDraft(savedConfig))
    toast('已撤销未保存的修改', 'info')
  }

  const noopCommitSave = () => {}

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
    const majors =
      draft.offlineMajorCategories.length > 0
        ? draft.offlineMajorCategories
        : DEFAULT_OFFLINE_MAJOR_CATEGORIES
    const rows = majors.map((m) =>
      calcBucket(m.key, m.label, getOfflineItemsForMajor(draft, m.key))
    )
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
    draft.offlineMajorCategories,
    draft.offlineQscItems,
    draft.offlineStorage,
    draft.offlineFoodSafety,
    draft.offlineRedline,
    draft.offlineLedger,
    draft.offlineFoodSafetyRisk,
    draft.offlineCustomChecklists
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

  const openingTotalCount = (() => {
    const defaultMap = new Map<string, number>(
      OPENING_SECTION_DEFS.map((d) => [d.key, d.defaults.length])
    )
    const majors =
      draft.openingMajorCategories.length > 0
        ? draft.openingMajorCategories
        : DEFAULT_OPENING_MAJOR_CATEGORIES
    let total = 0
    for (const m of majors) {
      total += draft.openingSections[`${m.key}__direct`]?.length ?? 0
      const subs = draft.openingSubCategories[m.key] ?? []
      for (const s of subs) {
        const saved = draft.openingSections[s.key]
        total += Array.isArray(saved) ? saved.length : (defaultMap.get(s.key) ?? 0)
      }
    }
    return total
  })()

  const handleSave = () => {
    savePatrolConfig(draft)
    recordOperationLog({
      module: 'patrol_config',
      action: '保存并下发巡检配置',
      target: '巡检表单模板',
      detail: `下发时间 ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`,
      level: 'warning'
    })
    toast('已保存并下发至开店带教与巡店任务', 'success')
  }

  const handleReset = () => {
    const next = resetPatrolConfig()
    setDraft(cloneDraft(next))
    recordOperationLog({
      module: 'patrol_config',
      action: '恢复默认巡检配置',
      target: '巡检表单模板',
      level: 'danger'
    })
    toast('已恢复默认巡店资料配置', 'success')
  }

  return (
    <div className="space-y-5 px-1 pb-8">
      {/* 页头 */}
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            巡检设置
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

        {canEditPatrolConfig ? (
          <div className="flex items-center gap-2">
            {dirty ? (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--neutral-3)] px-3.5 text-[12.5px] font-semibold text-[var(--min-ink)] transition hover:opacity-90 active:scale-[0.985] dark:bg-[#242428]"
              >
                <span>撤销改动</span>
              </button>
            ) : null}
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
        ) : null}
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
                    { key: 'self_open', label: '自检表' },
                    { key: 'self_close', label: '周清' }
                  ] as const)
                : ([
                    { key: 'special_dishes', label: '专项重点菜品' },
                    { key: 'special_opps', label: '经营机会点' },
                    { key: 'special_overdue_audit', label: '超期整改稽核' }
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
              majorCategories={draft.openingMajorCategories}
              subCategories={draft.openingSubCategories}
              onChangeSection={(key, items) =>
                updateDraft((prev) => ({
                  ...prev,
                  openingSections: {
                    ...prev.openingSections,
                    [key]: items
                  }
                }))
              }
              onChangeMajorCategories={(next) =>
                updateDraft((prev) => ({ ...prev, openingMajorCategories: next }))
              }
              onChangeSubCategories={(major, next) =>
                updateDraft((prev) => ({
                  ...prev,
                  openingSubCategories: { ...prev.openingSubCategories, [major]: next }
                }))
              }
              onCommitSave={noopCommitSave}
            />
          ) : section === 'offline' ? (
            <OfflineConfigEditor
              majorCategories={draft.offlineMajorCategories}
              qscCategories={draft.offlineQscCategories}
              subCategories={draft.offlineSubCategories}
              qscItems={draft.offlineQscItems}
              foodSafetyItems={draft.offlineFoodSafety}
              redlineItems={draft.offlineRedline}
              storageItems={draft.offlineStorage}
              ledgerItems={draft.offlineLedger}
              foodSafetyRiskItems={draft.offlineFoodSafetyRisk}
              customChecklists={draft.offlineCustomChecklists}
              onChangeMajorCategories={(next) =>
                updateDraft((prev) => ({ ...prev, offlineMajorCategories: next }))
              }
              onChangeQscCategories={(next) =>
                updateDraft((prev) => ({ ...prev, offlineQscCategories: next }))
              }
              onChangeSubCategories={(tab, next) =>
                updateDraft((prev) => ({
                  ...prev,
                  offlineSubCategories: { ...prev.offlineSubCategories, [tab]: next }
                }))
              }
              onChangeQsc={(next) =>
                updateDraft((prev) => ({ ...prev, offlineQscItems: next }))
              }
              onChangeFoodSafety={(next) =>
                updateDraft((prev) => ({ ...prev, offlineFoodSafety: next }))
              }
              onChangeRedline={(next) =>
                updateDraft((prev) => ({ ...prev, offlineRedline: next }))
              }
              onChangeStorage={(next) =>
                updateDraft((prev) => ({ ...prev, offlineStorage: next }))
              }
              onChangeLedger={(next) =>
                updateDraft((prev) => ({ ...prev, offlineLedger: next }))
              }
              onChangeFoodSafetyRisk={(next) =>
                updateDraft((prev) => ({ ...prev, offlineFoodSafetyRisk: next }))
              }
              onChangeCustomChecklist={(tab, next) =>
                updateDraft((prev) => ({
                  ...prev,
                  offlineCustomChecklists: {
                    ...prev.offlineCustomChecklists,
                    [tab]: next
                  }
                }))
              }
              onCommitSave={noopCommitSave}
            />
          ) : section === 'online' ? (
            <StoreChecklistConfigEditor
              key="online"
              tabKey="online"
              simplePassFailOnly={false}
              defaultMajorCategories={DEFAULT_ONLINE_MAJOR_CATEGORIES}
              items={draft.onlineChecklist}
              majorCategories={draft.onlineMajorCategories}
              subCategories={draft.onlineSubCategories}
              onChangeItems={(next) =>
                updateDraft((prev) => ({
                  ...prev,
                  onlineChecklist: next
                }))
              }
              onChangeMajorCategories={(nextMajors) =>
                updateDraft((prev) => ({
                  ...prev,
                  onlineMajorCategories: nextMajors
                }))
              }
              onChangeSubCategories={(major, nextCats) =>
                updateDraft((prev) => ({
                  ...prev,
                  onlineSubCategories: {
                    ...prev.onlineSubCategories,
                    [major]: nextCats
                  }
                }))
              }
              onCommitSave={noopCommitSave}
            />
          ) : section === 'self_open' ? (
            <StoreChecklistConfigEditor
              key="self_open"
              tabKey="self_open"
              items={draft.selfCheckOpenChecklist}
              majorCategories={draft.selfCheckMajorCategories.self_open}
              subCategories={draft.selfCheckSubCategories.self_open}
              onChangeItems={(next) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckOpenChecklist: next,
                  selfCheckChecklist: next
                }))
              }
              onChangeMajorCategories={(nextMajors) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckMajorCategories: {
                    ...prev.selfCheckMajorCategories,
                    self_open: nextMajors
                  }
                }))
              }
              onChangeSubCategories={(major, nextCats) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckSubCategories: {
                    ...prev.selfCheckSubCategories,
                    self_open: {
                      ...prev.selfCheckSubCategories.self_open,
                      [major]: nextCats
                    }
                  }
                }))
              }
              onCommitSave={noopCommitSave}
            />
          ) : section === 'self_close' ? (
            <StoreChecklistConfigEditor
              key="self_close"
              tabKey="self_close"
              items={draft.selfCheckCloseChecklist}
              majorCategories={draft.selfCheckMajorCategories.self_close}
              subCategories={draft.selfCheckSubCategories.self_close}
              onChangeItems={(next) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckCloseChecklist: next
                }))
              }
              onChangeMajorCategories={(nextMajors) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckMajorCategories: {
                    ...prev.selfCheckMajorCategories,
                    self_close: nextMajors
                  }
                }))
              }
              onChangeSubCategories={(major, nextCats) =>
                updateDraft((prev) => ({
                  ...prev,
                  selfCheckSubCategories: {
                    ...prev.selfCheckSubCategories,
                    self_close: {
                      ...prev.selfCheckSubCategories.self_close,
                      [major]: nextCats
                    }
                  }
                }))
              }
              onCommitSave={noopCommitSave}
            />
          ) : section === 'special_dishes' ? (
            <SpecialDishDispatchEditor
              dishes={draft.offlineSpecialDishes}
              dispatch={draft.specialDishDispatch}
              onChangeDishes={(next) =>
                updateDraft((prev) => ({ ...prev, offlineSpecialDishes: next }))
              }
              onChangeDispatch={(next) =>
                updateDraft((prev) => ({ ...prev, specialDishDispatch: next }))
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
              onCommitSave={noopCommitSave}
            />
          ) : section === 'special_overdue_audit' ? (
            <OverdueAuditPanel />
          ) : (
            <OpportunitiesConfigEditor
              opportunities={draft.offlineOpportunities}
              majorCategories={draft.opportunityMajorCategories}
              subCategories={draft.opportunitySubCategories}
              onChangeOpportunities={(next) =>
                updateDraft((prev) => ({ ...prev, offlineOpportunities: next }))
              }
              onChangeMajorCategories={(next) =>
                updateDraft((prev) => ({ ...prev, opportunityMajorCategories: next }))
              }
              onChangeSubCategories={(major, next) =>
                updateDraft((prev) => ({
                  ...prev,
                  opportunitySubCategories: {
                    ...prev.opportunitySubCategories,
                    [major]: next
                  }
                }))
              }
              onCommitSave={noopCommitSave}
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
                        count: `${(draft.offlineMajorCategories.length > 0 ? draft.offlineMajorCategories : DEFAULT_OFFLINE_MAJOR_CATEGORIES).reduce((sum, m) => sum + getOfflineItemsForMajor(draft, m.key).length, 0)} 项`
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
                        label: '自检表（每日）',
                        count: `${draft.selfCheckOpenChecklist.length} 项`
                      },
                      {
                        key: 'self_close',
                        label: '周清（每周日）',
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
                  <button
                    type="button"
                    onClick={() => selectSection('special_overdue_audit')}
                    className={`flex w-full items-center justify-between py-2.5 text-left transition active:scale-[0.99] ${
                      section === 'special_overdue_audit'
                        ? 'text-[var(--primary)]'
                        : 'text-[var(--min-ink)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span className="text-[12.5px] font-semibold">超期整改稽核</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                        overdueAuditCount > 0
                          ? 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                          : section === 'special_overdue_audit'
                            ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                            : 'text-[var(--min-ink-3)]'
                      }`}
                    >
                      {overdueAuditCount > 0 ? `${overdueAuditCount} 待核` : `${rectifyTasks.length} 条`}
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

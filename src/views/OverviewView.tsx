import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  LIFECYCLE_STAGES,
  LifecycleStoreCard,
  type LifecycleStageKey,
  type LifecycleStoreItem,
  type StageState
} from '@/components/overview/LifecycleStoreCard'
import {
  buildSolarLifecycleModel,
  useKefuStoreTasksSnapshot,
  type SolarNodeId
} from '@/components/overview/solar-lifecycle-data'
import { SolarLifecycleTree } from '@/components/overview/SolarLifecycleTree'
import { assigneeOfCase, getCustomerCases } from '@/data/customer-pipeline'
import { useStoreFilings } from '@/data/kefu-filing'
import { useLocationReviews } from '@/data/location-reviews'
import { useOnlinePatrolTasks } from '@/data/online-patrol-tasks'
import { usePatrolRectifyTasks } from '@/data/patrol-rectify'
import { usePatrolReports, usePatrolVisits } from '@/data/patrol-reports'
import { peixunScheduleStore, quyuSupervisorStore } from '@/data/peixun-gantt'
import { useStoresStore } from '@/data/stores'
import { SPRING_PILL } from '@/lib/motion'

export default function OverviewView() {
  const stores = useStoresStore()
  const filings = useStoreFilings()
  const kefuTasksMap = useKefuStoreTasksSnapshot()
  const locationReviews = useLocationReviews()
  const trainingItems = peixunScheduleStore.useItems()
  const supervisorItems = quyuSupervisorStore.useItems()
  const patrolReports = usePatrolReports()
  const patrolVisits = usePatrolVisits()
  const rectifyTasks = usePatrolRectifyTasks()
  const onlineTasks = useOnlinePatrolTasks()

  const [viewMode, setViewMode] = useState<'solar' | 'list'>('solar')
  const [stageFilter, setStageFilter] = useState<LifecycleStageKey | 'all'>('all')
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState<SolarNodeId>('kf-filing')
  const [tracedStoreId, setTracedStoreId] = useState<string | null>(null)
  const searchBoxRef = useRef<HTMLDivElement | null>(null)

  const zhaoshangCases = useMemo(() => getCustomerCases('zhaoshang'), [stores.length])
  const yunnanCases = useMemo(() => getCustomerCases('yunnan-online'), [stores.length])

  const solarModel = useMemo(
    () =>
      buildSolarLifecycleModel({
        stores,
        filings,
        kefuTasksMap,
        locationReviews,
        zhaoshangCases,
        yunnanCases,
        trainingItems,
        supervisorItems,
        patrolReports,
        patrolVisits,
        rectifyTasks,
        onlineTasks
      }),
    [
      stores,
      filings,
      kefuTasksMap,
      locationReviews,
      zhaoshangCases,
      yunnanCases,
      trainingItems,
      supervisorItems,
      patrolReports,
      patrolVisits,
      rectifyTasks,
      onlineTasks
    ]
  )

  useEffect(() => {
    if (!searchFocused) return
    const onDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [searchFocused])

  const solarSearchMatches = useMemo(() => {
    if (viewMode !== 'solar') return []
    const q = query.trim().toLowerCase()
    const pool = solarModel.stores
    if (!q) return pool.slice(0, 6)
    return pool
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q) ||
          s.owner.toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [viewMode, query, solarModel.stores])

  /* 列表视图（完整保留原 6 环节门店卡片流） */
  const lifecycleItems = useMemo<LifecycleStoreItem[]>(() => {
    const list: LifecycleStoreItem[] = []
    const linkedCaseIds = new Set<string>()

    for (const store of stores) {
      if (store.sourceCaseId) linkedCaseIds.add(store.sourceCaseId)
      const filing = filings[store.id]
      const storeTrainings = trainingItems.filter(
        (it) => it.storeId === store.id || it.storeName.trim() === store.name.trim()
      )
      const storeSupervisors = supervisorItems.filter(
        (it) => it.storeId === store.id || it.storeName.trim() === store.name.trim()
      )
      const storeOpeningReports = patrolReports.filter(
        (r) =>
          r.category === 'opening' &&
          (r.storeId === store.id || r.storeName.trim() === store.name.trim())
      )
      const storeRoutineReports = patrolReports.filter(
        (r) =>
          r.category !== 'opening' &&
          (r.storeId === store.id || r.storeName.trim() === store.name.trim())
      )
      const storeVisits = patrolVisits.filter(
        (v) => v.storeId === store.id || v.storeName.trim() === store.name.trim()
      )

      const hasDrawing = Boolean(
        store.drawings &&
          (store.drawings.constructionFile ||
            store.drawings.floorplanFile ||
            store.drawings.renderingFile ||
            store.drawings.renderingLink)
      )
      const trainingRecords = store.trainingRecords ?? []
      const trainingDone =
        trainingRecords.some((r) => r.result === '通过' || r.result === '补考通过') ||
        storeTrainings.some((t) => Boolean(t.completed))
      const trainingActive =
        !trainingDone && (storeTrainings.length > 0 || trainingRecords.length > 0)

      const openingDaysSet = new Set(
        storeOpeningReports.map((r) => r.openingData?.day ?? 'pre')
      )
      const openingDone = store.status === '营业中' || openingDaysSet.size >= 5
      const openingActive =
        !openingDone &&
        (storeSupervisors.length > 0 || storeOpeningReports.length > 0 || storeVisits.length > 0)

      const patrolDone = storeRoutineReports.length > 0
      const patrolActive = !patrolDone && store.status === '营业中'

      const stageStates: Record<LifecycleStageKey, StageState> = {
        handover: 'done',
        filing: filing?.status === 'submitted' || store.status === '营业中' ? 'done' : 'active',
        drawing: hasDrawing || store.status === '营业中' ? 'done' : 'pending',
        training: trainingDone ? 'done' : trainingActive ? 'active' : 'pending',
        opening: openingDone ? 'done' : openingActive ? 'active' : 'pending',
        patrol: patrolDone ? 'done' : patrolActive ? 'active' : 'pending'
      }

      const stageHints: Record<LifecycleStageKey, string> = {
        handover: store.signDate ? `已交接（签约 ${store.signDate}）` : '已完成招商交接',
        filing:
          filing?.status === 'submitted'
            ? '已完成建群与建档资料提交'
            : filing
              ? '建档资料填写中'
              : '已建群入库，待完善建档',
        drawing: hasDrawing ? '营建图纸已推送' : '待营建推送图纸',
        training: trainingDone
          ? '已完成培训考核'
          : trainingActive
            ? `已排期（${storeTrainings[0]?.startDate ?? ''}）`
            : '待培训部接入排期',
        opening: openingDone
          ? `已开业（开店报告 ${openingDaysSet.size}/5）`
          : openingActive
            ? `督导带教中（报告 ${openingDaysSet.size}/5 · 到店 ${storeVisits.length} 次）`
            : '待督导接入开店',
        patrol: patrolDone
          ? `已提交 ${storeRoutineReports.length} 份巡检报告`
          : store.status === '营业中'
            ? '营业中，待常规巡检'
            : '开业后启动常态巡检'
      }

      const currentStage: LifecycleStageKey =
        LIFECYCLE_STAGES.find((s) => stageStates[s.key] === 'active')?.key ??
        LIFECYCLE_STAGES.find((s) => stageStates[s.key] === 'pending')?.key ??
        'patrol'

      const completedCount = LIFECYCLE_STAGES.filter((s) => stageStates[s.key] === 'done').length

      list.push({
        id: `store:${store.id}`,
        kind: 'store',
        name: store.name,
        region: [store.province, store.city].filter(Boolean).join(' · ') || '未填区域',
        statusLabel: store.status,
        franchiseeName: store.franchiseeName,
        ownerName: store.regionalManager || store.bizManager || '',
        dateLabel: store.openedAt || store.signDate || '',
        currentStage,
        stageStates,
        stageHints,
        completedCount,
        store,
        filing,
        trainingSchedules: storeTrainings,
        supervisorSchedules: storeSupervisors,
        openingReports: storeOpeningReports,
        patrolReports: storeRoutineReports,
        visits: storeVisits
      })
    }

    for (const c of zhaoshangCases) {
      if (linkedCaseIds.has(c.id)) continue
      const firstStep = c.steps['zhaoshang:s1:L1']
      const curStep = c.steps[c.currentTaskId]
      const stageStates: Record<LifecycleStageKey, StageState> = {
        handover: 'active',
        filing: 'pending',
        drawing: 'pending',
        training: 'pending',
        opening: 'pending',
        patrol: 'pending'
      }
      list.push({
        id: `lead:${c.id}`,
        kind: 'lead',
        name: c.title,
        region: firstStep?.b || '待确认区域',
        statusLabel:
          c.handoffStatus === 'pending_leader_review'
            ? '交接待审'
            : c.handoffStatus === 'handed_over_kefu'
              ? '待客服建群'
              : '招商跟进',
        franchiseeName: c.title,
        ownerName: assigneeOfCase(c) || c.submittedBy || '招商中心',
        dateLabel: c.updatedAt || c.createdAt || '',
        currentStage: 'handover',
        stageStates,
        stageHints: {
          handover: '招商中心跟进中，待提交交接单',
          filing: '待交接后客服建群建档',
          drawing: '待建档后营建介入',
          training: '待后续安排培训',
          opening: '待后续督导接入开店',
          patrol: '开业后启动常态巡检'
        },
        completedCount: 0,
        trainingSchedules: [],
        supervisorSchedules: [],
        openingReports: [],
        patrolReports: [],
        visits: [],
        leadNote: curStep?.note || firstStep?.note
      })
    }

    return list
  }, [stores, filings, trainingItems, supervisorItems, patrolReports, patrolVisits, zhaoshangCases])

  const stageCounts = useMemo(() => {
    const map: Record<LifecycleStageKey, number> = {
      handover: 0,
      filing: 0,
      drawing: 0,
      training: 0,
      opening: 0,
      patrol: 0
    }
    for (const item of lifecycleItems) {
      map[item.currentStage] += 1
    }
    return map
  }, [lifecycleItems])

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return lifecycleItems.filter((item) => {
      if (stageFilter !== 'all' && item.currentStage !== stageFilter) return false
      if (!q) return true
      return (
        item.name.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.franchiseeName.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q)
      )
    })
  }, [lifecycleItems, stageFilter, query])

  const openedLabel =
    solarModel.openedThisMonthCount > 0
      ? `本月开业 ${solarModel.openedThisMonthCount} 店`
      : `营业中 ${solarModel.operatingCount} 店`

  return (
    <div className="space-y-4 px-1 pb-8">
      {/* 极简单行顶栏：标题 | 视图切换 | 搜索 + 3 枚无圆点状态胶囊 */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-[var(--surface)] px-4 py-3 shadow-[0_10px_30px_-20px_rgba(15,23,42,0.12)] dark:bg-[#14151a] dark:shadow-none">
        <h1 className="shrink-0 text-[20px] font-bold tracking-[-0.025em] text-[var(--min-ink)]">
          全周期总览
        </h1>

        <div className="inline-flex items-center rounded-full bg-[var(--neutral-3)]/80 p-1 dark:bg-white/[0.06]">
          {(
            [
              { key: 'solar', label: '星环节点树' },
              { key: 'list', label: '列表视图' }
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewMode(tab.key)}
                className={`relative whitespace-nowrap rounded-full px-3.5 py-1 text-[12px] font-semibold transition active:scale-[0.98] ${
                  active ? 'text-[var(--min-ink)]' : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="overview-view-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-[var(--surface)] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.14)] dark:bg-white/[0.14] dark:shadow-none"
                  />
                ) : null}
                <span className="relative z-10">{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div ref={searchBoxRef} className="relative w-full sm:w-[216px]">
            <Ico
              name="search"
              size={13}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--min-ink-3)]"
            />
            <input
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value)
                if (viewMode === 'solar' && !e.target.value.trim()) {
                  setTracedStoreId(null)
                }
              }}
              placeholder={viewMode === 'solar' ? '搜索门店高亮星环…' : '按门店、区域、负责人筛选…'}
              className="h-8 w-full rounded-full border-0 bg-[var(--neutral-3)]/75 pr-7 pl-8 text-[12px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:bg-[var(--neutral-3)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]/35 dark:bg-white/[0.06] dark:focus:bg-white/[0.1]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setTracedStoreId(null)
                }}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
              >
                ×
              </button>
            ) : null}

            {viewMode === 'solar' && searchFocused && solarSearchMatches.length > 0 ? (
              <div className="absolute right-0 left-0 top-[calc(100%+6px)] z-30 max-h-[260px] overflow-y-auto rounded-2xl bg-[var(--surface)] p-1.5 shadow-[0_18px_42px_-16px_rgba(15,23,42,0.22)] dark:bg-[#1a1c24] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]">
                {solarSearchMatches.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setTracedStoreId(st.id)
                      setQuery(st.name)
                      setSearchFocused(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] transition hover:bg-[var(--neutral-3)]/70 dark:hover:bg-white/[0.08]"
                  >
                    <span className="truncate font-semibold text-[var(--min-ink)]">{st.name}</span>
                    <span className="shrink-0 text-[11px] text-[var(--min-ink-3)]">{st.region}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <span className="whitespace-nowrap rounded-full bg-[var(--neutral-3)]/75 px-3 py-1 text-[12px] font-semibold tabular-nums text-[var(--min-ink)] dark:bg-white/[0.07]">
            推进中 {solarModel.totalActiveCount} 店
          </span>
          <span className="whitespace-nowrap rounded-full bg-[var(--min-mint-soft)] px-3 py-1 text-[12px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
            {openedLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              setViewMode('solar')
              setTracedStoreId(null)
              setSelectedNodeId(solarModel.topBottleneckNodeId)
            }}
            className="whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-3 py-1 text-[12px] font-semibold tabular-nums text-[var(--min-coral-ink)] transition hover:opacity-85 active:scale-[0.98]"
          >
            阻塞 {solarModel.blockedCount} 店
          </button>
        </div>
      </header>

      {viewMode === 'solar' ? (
        <SolarLifecycleTree
          model={solarModel}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          tracedStoreId={tracedStoreId}
          onTraceStore={setTracedStoreId}
        />
      ) : (
        <>
          {/* 列表视图 6 环节筛选条 */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line-soft)] pb-3">
            <button
              type="button"
              onClick={() => setStageFilter('all')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition active:scale-[0.985] ${
                stageFilter === 'all'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)] dark:bg-[#1a1a1d]'
              }`}
            >
              <span>全部</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                {lifecycleItems.length}
              </span>
            </button>

            {LIFECYCLE_STAGES.map((st) => {
              const active = stageFilter === st.key
              const cnt = stageCounts[st.key]
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStageFilter(active ? 'all' : st.key)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition active:scale-[0.985] ${
                    active
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-[var(--surface)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)] dark:bg-[#1a1a1d]'
                  }`}
                >
                  <span>{st.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">{cnt}</span>
                </button>
              )
            })}
          </div>

          {visibleItems.length === 0 ? (
            <div className="rounded-[20px] bg-[var(--surface)] py-14 text-center shadow-[0_6px_20px_-10px_rgba(24,24,27,0.08)] dark:bg-[#1a1a1d] dark:shadow-none">
              <p className="text-[13.5px] font-semibold text-[var(--min-ink)]">暂无匹配门店记录</p>
              {stageFilter !== 'all' || query ? (
                <button
                  type="button"
                  onClick={() => {
                    setStageFilter('all')
                    setQuery('')
                  }}
                  className="mt-3 rounded-full bg-[var(--neutral-3)] px-4 py-1.5 text-[12px] font-semibold text-[var(--min-ink)]"
                >
                  查看全部
                </button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleItems.map((item) => (
                <LifecycleStoreCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

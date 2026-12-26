import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  LIFECYCLE_STAGES,
  LifecycleStoreCard,
  type LifecycleStageKey,
  type LifecycleStoreItem,
  type StageState
} from '@/components/overview/LifecycleStoreCard'
import { assigneeOfCase, getCustomerCases } from '@/data/customer-pipeline'
import { useStoreFilings } from '@/data/kefu-filing'
import { usePatrolReports, usePatrolVisits } from '@/data/patrol-reports'
import { peixunScheduleStore, quyuSupervisorStore } from '@/data/peixun-gantt'
import { useStoresStore } from '@/data/stores'

export default function OverviewView() {
  const stores = useStoresStore()
  const filings = useStoreFilings()
  const trainingItems = peixunScheduleStore.useItems()
  const supervisorItems = quyuSupervisorStore.useItems()
  const patrolReports = usePatrolReports()
  const patrolVisits = usePatrolVisits()

  const [stageFilter, setStageFilter] = useState<LifecycleStageKey | 'all'>('all')
  const [query, setQuery] = useState('')

  const lifecycleItems = useMemo<LifecycleStoreItem[]>(() => {
    const list: LifecycleStoreItem[] = []
    const linkedCaseIds = new Set<string>()

    /* 1. 已建群入库的全部门店：串联真实跨部门进度 */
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
      const trainingActive = !trainingDone && (storeTrainings.length > 0 || trainingRecords.length > 0)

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

    /* 2. 尚在招商中心流转、未建群入库的客户 */
    const zhaoshangCases = getCustomerCases('zhaoshang')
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
  }, [stores, filings, trainingItems, supervisorItems, patrolReports, patrolVisits])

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

  return (
    <div className="space-y-5 px-1 pb-8">
      <header className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            全周期总览
          </h1>
          <p className="mt-0.5 text-[12.5px] text-[var(--min-ink-3)]">
            招商交接 → 建群建档 → 营建图纸 → 运营培训 → 督导开店 → 常态巡检
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-[240px]">
            <Ico
              name="search"
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--min-ink-3)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索门店、区域或负责人…"
              className="h-9 w-full rounded-full border border-[var(--neutral-7)] bg-[var(--surface)] pr-8 pl-8.5 text-[12.5px] text-[var(--min-ink)] transition focus:border-[var(--primary)] focus:outline-none dark:bg-[#1a1a1d]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[13px] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
              >
                ×
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* 顶部真实业务 6 环节筛选条 */}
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

      {/* 一店一条真实全周期列表 */}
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
    </div>
  )
}

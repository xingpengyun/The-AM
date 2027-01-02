import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import { PeixunWalletCardStack } from '@/components/PeixunWalletCardStack'
import { SelectField } from '@/components/ui/SelectField'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import {
  getActiveFocusTasksForStore,
  usePatrolFocusTasks
} from '@/data/patrol-focus-tasks'
import { usePatrolReports } from '@/data/patrol-reports'
import {
  formatDateISO,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import {
  isActiveCycleInspectionSchedule,
  isStoreInMyRegion,
  isStoreInspectedInCurrentCycle,
  useQuyuInspectionPolicy
} from '@/data/quyu-inspection-policy'
import type { StoreRecord } from '@/data/stores'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { getSession, type QuyuRole } from '@/utils/auth'

export interface QuyuInspectionTaskPanelProps {
  operatingStores: StoreRecord[]
  allItems: PeixunGanttItem[]
  assignableLanes: PeixunTrainingStore[]
  allLanes: PeixunTrainingStore[]
  selfLaneId?: string
  effectiveRole?: QuyuRole
  searchQuery: string
  compactMode?: boolean
  selectedStoreId: string | null
  onSelectStore: (storeId: string | null) => void
  onFocusDate: (isoDate: string) => void
  scheduleStore: GanttScheduleStore
}

interface InspectionDraft {
  storeId: string
  itemId?: string
  laneId: string
  date: string
  description: string
}

function formatShortMMDD(iso: string): string {
  return iso.slice(5).replace('-', '/')
}

export function QuyuInspectionTaskPanel({
  operatingStores,
  allItems,
  assignableLanes,
  allLanes,
  selfLaneId,
  effectiveRole = 'supervisor',
  searchQuery,
  compactMode = false,
  selectedStoreId,
  onSelectStore,
  onFocusDate,
  scheduleStore
}: QuyuInspectionTaskPanelProps) {
  const [subTab, setSubTab] = useState<'all' | 'region'>('all')
  const [provinceFilter, setProvinceFilter] = useState<string>('all')
  const [draft, setDraft] = useState<InspectionDraft | null>(null)
  const [draggingStoreId, setDraggingStoreId] = useState<string | null>(null)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const session = getSession()

  const policy = useQuyuInspectionPolicy()
  const { inspections } = useInspectionTrainingStore()
  const patrolReports = usePatrolReports()
  const patrolFocusTasks = usePatrolFocusTasks()

  const canAssignOthers = effectiveRole === 'gm' || effectiveRole === 'regional_manager'

  const laneById = useMemo(
    () => new Map(allLanes.map((l) => [l.id, l])),
    [allLanes]
  )

  /* 仅保留本周期尚未完成线下巡检且尚未排期的营业中门店；已排期任务直接显示在右侧时间轴，已提交线下巡检后自动隐藏，满周期自动重新出现 */
  const pendingInspectionStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const out: Array<{
      store: StoreRecord
      cycleMonths: 1 | 2
      lastInspectedAt?: string
      inMyRegion: boolean
    }> = []

    const inspectionItemsByStore = new Map<string, PeixunGanttItem[]>()
    for (const it of allItems) {
      if (it.taskKind !== 'inspection' || !it.storeId) continue
      const arr = inspectionItemsByStore.get(it.storeId) ?? []
      arr.push(it)
      inspectionItemsByStore.set(it.storeId, arr)
    }

    for (const store of operatingStores) {
      if (store.status !== '营业中') continue
      const check = isStoreInspectedInCurrentCycle(
        store,
        inspections,
        policy,
        patrolReports
      )
      if (check.inspected) continue
      const hasActiveSchedule = (inspectionItemsByStore.get(store.id) ?? []).some((it) =>
        isActiveCycleInspectionSchedule(it, check.cycleMonths)
      )
      if (hasActiveSchedule) continue

      if (q) {
        const hay = [store.name, store.province, store.city, store.regionalManager, store.franchiseeName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) continue
      }

      out.push({
        store,
        cycleMonths: check.cycleMonths,
        lastInspectedAt: check.lastInspectedAt,
        inMyRegion: isStoreInMyRegion(store, session)
      })
    }
    /* 按紧迫度排序：从未巡过店的排最前，其余按上次巡店时间从早到晚（超期越久越靠前） */
    out.sort((a, b) => {
      const aNever = !a.lastInspectedAt
      const bNever = !b.lastInspectedAt
      if (aNever !== bNever) return aNever ? -1 : 1
      if (a.lastInspectedAt && b.lastInspectedAt && a.lastInspectedAt !== b.lastInspectedAt) {
        return a.lastInspectedAt.localeCompare(b.lastInspectedAt)
      }
      return a.store.name.localeCompare(b.store.name, 'zh-CN')
    })
    return out
  }, [operatingStores, inspections, patrolReports, policy, searchQuery, allItems, session])

  const myRegionList = useMemo(
    () => pendingInspectionStores.filter((row) => row.inMyRegion),
    [pendingInspectionStores]
  )

  const baseRows = subTab === 'region' ? myRegionList : pendingInspectionStores

  const provinceOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of baseRows) {
      const prov = row.store.province?.trim() || '未填省份'
      counts.set(prov, (counts.get(prov) ?? 0) + 1)
    }
    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
    return [
      { value: 'all', label: `全部省份（${baseRows.length}）` },
      ...entries.map(([prov, cnt]) => ({
        value: prov,
        label: `${prov}（${cnt}）`
      }))
    ]
  }, [baseRows])

  const effectiveProvinceFilter =
    provinceFilter === 'all' || provinceOptions.some((o) => o.value === provinceFilter)
      ? provinceFilter
      : 'all'

  const visibleRows = useMemo(() => {
    if (effectiveProvinceFilter === 'all') return baseRows
    return baseRows.filter(
      (row) => (row.store.province?.trim() || '未填省份') === effectiveProvinceFilter
    )
  }, [baseRows, effectiveProvinceFilter])

  function openEditor(store: StoreRecord, existing?: PeixunGanttItem): void {
    if (draft && draft.storeId === store.id && draft.itemId === existing?.id) {
      setDraft(null)
      return
    }
    const defaultLaneId = canAssignOthers
      ? (existing?.trainingStoreId &&
          assignableLanes.some((l) => l.id === existing.trainingStoreId)
          ? existing.trainingStoreId
          : (selfLaneId && assignableLanes.some((l) => l.id === selfLaneId)
              ? selfLaneId
              : (assignableLanes[0]?.id ?? '')))
      : (selfLaneId ?? '')

    setDraft({
      storeId: store.id,
      itemId: existing?.id,
      laneId: defaultLaneId,
      date: existing?.startDate ?? todayIso,
      description: existing?.description ?? ''
    })
  }

  function handleSave(store: StoreRecord): void {
    if (!draft || draft.storeId !== store.id) return
    const targetLaneId = canAssignOthers ? draft.laneId : (selfLaneId ?? '')
    if (!targetLaneId) {
      toast(
        canAssignOthers
          ? '请先选择要分配的本区域员工'
          : '当前账号未匹配到本人时间轴泳道，请联系管理员在人员权限中确认部门配置',
        'warning'
      )
      return
    }
    const date = draft.date || todayIso
    if (date < todayIso) {
      toast('巡检任务只可安排在今天及之后，不可排在过去日期', 'warning')
      return
    }
    const lane = laneById.get(targetLaneId)
    const saved = scheduleStore.upsertStoreSchedule({
      itemId: draft.itemId,
      storeId: store.id,
      storeName: store.name,
      trainingStoreId: targetLaneId,
      startDate: date,
      endDate: date,
      title: `巡检 · ${store.name}`,
      description: draft.description.trim() || '例行门店巡检任务',
      tone: 'emerald',
      tags: ['巡检'],
      assignees: [lane?.name?.slice(0, 2) || '督导'],
      taskKind: 'inspection'
    })
    setDraft(null)
    onFocusDate(saved.startDate)
    toast(
      canAssignOthers
        ? `已将「${store.name}」巡检任务分配给 ${lane?.name ?? '成员'}（${formatShortMMDD(date)}）`
        : `已接取「${store.name}」巡检任务并排入您的时间轴（${formatShortMMDD(date)}）`,
      'success'
    )
  }

  function handleCancelSchedule(itemId: string, storeName: string): void {
    scheduleStore.deleteItem(itemId)
    setDraft(null)
    toast(`已取消「${storeName}」巡检排期，任务已回到未排期列表`, 'info')
  }

  return (
    <div className="space-y-2">
      {/* 巡检任务二级分支：全部待巡检 / 本区域（已排期任务直接显示在时间轴） */}
      <div
        className="px-store-sort-bar is-inspection-theme"
        style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}
        role="tablist"
        aria-label="巡检任务范围筛选"
      >
        <button
          type="button"
          className={`px-store-sort-btn${subTab === 'all' ? ' is-active' : ''}`}
          aria-pressed={subTab === 'all'}
          onClick={() => {
            setSubTab('all')
            onSelectStore(null)
          }}
        >
          {subTab === 'all' ? (
            <motion.span
              layoutId="quyu-inspection-subtab-pill"
              className="px-store-sort-pill"
              transition={SPRING_PILL}
              aria-hidden="true"
            />
          ) : null}
          <span className="px-store-sort-label">
            全部待巡检 <b>{pendingInspectionStores.length}</b>
          </span>
        </button>
        <button
          type="button"
          className={`px-store-sort-btn${subTab === 'region' ? ' is-active' : ''}`}
          aria-pressed={subTab === 'region'}
          onClick={() => {
            setSubTab('region')
            onSelectStore(null)
          }}
        >
          {subTab === 'region' ? (
            <motion.span
              layoutId="quyu-inspection-subtab-pill"
              className="px-store-sort-pill"
              transition={SPRING_PILL}
              aria-hidden="true"
            />
          ) : null}
          <span className="px-store-sort-label">
            本区域 <b>{myRegionList.length}</b>
          </span>
        </button>
      </div>

      {provinceOptions.length > 2 ? (
        <SelectField
          aria-label="按省份筛选待巡检门店"
          value={effectiveProvinceFilter}
          options={provinceOptions}
          onChange={setProvinceFilter}
        />
      ) : null}

      {visibleRows.length === 0 ? (
        <div className="px-store-empty">
          <Ico name="check" size={18} />
          <span>
            {subTab === 'region'
              ? '本区域暂无待排期的巡检门店'
              : '当前周期内所有已开业门店均已完成或已排期巡检'}
          </span>
          <span style={{ fontSize: 12, opacity: 0.8 }}>
            已排期任务直接显示在右侧时间轴，已巡店门店自动隐藏
          </span>
        </div>
      ) : compactMode ? (
        visibleRows.map(({ store }) => (
          <div
            key={store.id}
            className="px-store-card is-unscheduled is-compact"
            onClick={() => openEditor(store)}
          >
            <div className="px-store-card-top">
              <strong className="px-store-name">{store.name}</strong>
              <span className="px-store-count is-muted">待巡检</span>
            </div>
          </div>
        ))
      ) : (
        <PeixunWalletCardStack
          selectedId={selectedStoreId}
          onBringToFront={(storeId) => {
            onSelectStore(storeId)
          }}
          cards={visibleRows.map(({ store, cycleMonths, lastInspectedAt }) => {
            const isEditingThis = draft?.storeId === store.id
            const canDragCard = !isEditingThis
            const areaText = [store.province, store.city].filter(Boolean).join(' · ')
            const cycleLabel = cycleMonths === 2 ? '每 2 月 1 次' : '每月 1 次'
            const storeFocusTasks = getActiveFocusTasksForStore(patrolFocusTasks, {
              name: store.name,
              province: store.province,
              region: areaText
            })

            return {
              id: store.id,
              name: store.name,
              metaRight: cycleMonths === 2 ? '2月/次' : '每月/次',
              isScheduled: false,
              draggable: true,
              onDragStart: (e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData(
                  'application/x-peixun-store',
                  JSON.stringify({
                    storeId: store.id,
                    storeName: store.name,
                    primaryItemId: null,
                    spanDays: 1,
                    taskKind: 'inspection'
                  })
                )
                e.dataTransfer.setData('application/x-peixun-inspection', '1')
                e.dataTransfer.setData('text/plain', store.name)
                setDraggingStoreId(store.id)
              },
              onDragEnd: () => {
                setDraggingStoreId(null)
              },
              renderFront: () => (
                <div
                  draggable={canDragCard}
                  className={`px-store-card is-unscheduled !rounded-2xl !p-1.5${
                    isEditingThis ? ' is-selected' : ''
                  }${draggingStoreId === store.id ? ' is-dragging-card' : ''}`}
                  onDragStart={(e) => {
                    if (!canDragCard) {
                      e.preventDefault()
                      return
                    }
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData(
                      'application/x-peixun-store',
                      JSON.stringify({
                        storeId: store.id,
                        storeName: store.name,
                        primaryItemId: null,
                        spanDays: 1,
                        taskKind: 'inspection'
                      })
                    )
                    e.dataTransfer.setData('application/x-peixun-inspection', '1')
                    e.dataTransfer.setData('text/plain', store.name)
                    setDraggingStoreId(store.id)
                  }}
                  onDragEnd={() => {
                    setDraggingStoreId(null)
                  }}
                >
                  <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[var(--border-strong)] px-3.5 pt-3 pb-3 dark:border-white/18">
                    <div className="px-store-card-top">
                      <strong className="px-store-name text-[13.5px] font-semibold">
                        {store.name}
                      </strong>
                      <span className="px-store-count is-muted">待巡检</span>
                    </div>

                    {areaText ? (
                      <div className="px-store-meta -mt-1.5 text-[11px]">{areaText}</div>
                    ) : null}

                    {storeFocusTasks.length > 0 ? (
                      <div className="-mt-1 flex flex-wrap items-center gap-1">
                        {storeFocusTasks.map((ft) => (
                          <span
                            key={ft.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[var(--primary)]"
                          >
                            <Ico name="thumbtack" size={10} />
                            <span>重点 · {ft.itemTitle}</span>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-white/[0.06]">
                        <span className="whitespace-nowrap text-[10px] text-[var(--ink-3)]">
                          巡检周期
                        </span>
                        <span className="truncate text-[11.5px] font-medium text-[var(--min-mint-ink)]">
                          {cycleLabel}
                        </span>
                      </div>
                      <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-white/[0.06]">
                        <span className="whitespace-nowrap text-[10px] text-[var(--ink-3)]">
                          上次巡店
                        </span>
                        <span className="truncate font-mono text-[11.5px] font-medium tabular-nums text-[var(--ink-1)]">
                          {lastInspectedAt ? lastInspectedAt.slice(5, 10) : '未巡店'}
                        </span>
                      </div>
                    </div>

                    <div className="px-store-actions !mt-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="px-store-edit-btn w-full justify-center"
                        onClick={() => openEditor(store)}
                      >
                        <Ico name="calendar" size={11} />
                        <span>
                          {isEditingThis
                            ? '收起'
                            : canAssignOthers
                              ? '分配 / 接取巡检'
                              : '接取巡检任务'}
                        </span>
                      </button>
                    </div>

                    {isEditingThis && draft ? (
                      <div
                        className="px-store-editor !mt-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canAssignOthers ? (
                          <div className="px-inline-field">
                            <label htmlFor={`insp-lane-${store.id}`}>指派巡检人员</label>
                            <SelectField
                              id={`insp-lane-${store.id}`}
                              value={draft.laneId}
                              disabled={assignableLanes.length === 0}
                              placeholder="暂无可分配成员"
                              options={
                                assignableLanes.length === 0
                                  ? [{ value: '', label: '暂无可分配成员', disabled: true }]
                                  : assignableLanes.map((lane) => ({
                                      value: lane.id,
                                      label: lane.name
                                    }))
                              }
                              onChange={(next) => setDraft({ ...draft, laneId: next })}
                            />
                          </div>
                        ) : null}

                        <div className="px-inline-field">
                          <label>计划巡检日期</label>
                          <HandoverDatePicker
                            value={draft.date}
                            format="iso"
                            size="sm"
                            minDate={todayIso}
                            allowClear={false}
                            placeholder="选择巡检日期"
                            onChange={(next) => {
                              if (next) setDraft({ ...draft, date: next })
                            }}
                          />
                        </div>

                        <div className="px-inline-field">
                          <label htmlFor={`insp-note-${store.id}`}>巡检备注</label>
                          <input
                            id={`insp-note-${store.id}`}
                            type="text"
                            placeholder="例如：重点核查出杯品质与门店卫生…"
                            value={draft.description}
                            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                          />
                        </div>

                        <div className="px-inline-foot">
                          {draft.itemId ? (
                            <button
                              type="button"
                              className="px-inline-del"
                              onClick={() => handleCancelSchedule(draft.itemId as string, store.name)}
                            >
                              取消排期
                            </button>
                          ) : (
                            <span />
                          )}
                          <div className="px-inline-foot-right">
                            <button
                              type="button"
                              className="px-inline-btn"
                              onClick={() => setDraft(null)}
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              className="px-inline-btn is-primary"
                              onClick={() => handleSave(store)}
                            >
                              {canAssignOthers ? '保存并上时间轴' : '确认接取'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            }
          })}
        />
      )}
    </div>
  )
}

import { useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { SPRING_PILL } from '@/lib/motion'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import type { StoreRecord } from '@/data/stores'
import type { StoreStaffAccount } from '@/types/domain'
import {
  PEIXUN_GANTT_LABELS,
  addDaysISO,
  checkScheduleCapacityConflict,
  computeDailyLoadMap,
  diffDaysISO,
  formatDateISO,
  getItemOverloadInfo,
  peixunScheduleStore,
  type GanttBoardLabels,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import { toast } from '@/lib/toast'

export interface PeixunStoreSidebarProps {
  preparingStores: StoreRecord[]
  selectedStoreId: string | null
  onSelectStore: (storeId: string | null) => void
  items: PeixunGanttItem[]
  trainingStores: PeixunTrainingStore[]
  onFocusDate: (isoDate: string) => void
  scheduleStore?: GanttScheduleStore
  labels?: GanttBoardLabels
  readOnly?: boolean
  emptyTitle?: string
  emptyHint?: string
  restrictLanesByStoreManager?: boolean
}

interface InlineDraft {
  storeId: string
  itemId?: string
  trainingStoreId: string
  startDate: string
  endDate: string
  description: string
}

function formatShortMMDD(iso: string): string {
  return iso.slice(5).replace('-', '/')
}

function matchStoreStaffAccounts(
  staffAccounts: StoreStaffAccount[],
  storeId: string,
  storeName: string
): StoreStaffAccount[] {
  return staffAccounts.filter(
    (acc) =>
      acc.status !== 'disabled' &&
      ((storeId && acc.storeId === storeId) ||
        (storeName && acc.storeName === storeName))
  )
}

export function PeixunStoreSidebar({
  preparingStores,
  selectedStoreId,
  onSelectStore,
  items,
  trainingStores,
  onFocusDate,
  scheduleStore = peixunScheduleStore,
  labels = PEIXUN_GANTT_LABELS,
  readOnly = false,
  emptyTitle = '暂无「筹备中」门店',
  emptyHint = '可在「全门店管理」新增或调整门店状态',
  restrictLanesByStoreManager = false
}: PeixunStoreSidebarProps) {
  const [draft, setDraft] = useState<InlineDraft | null>(null)
  const [draggingStoreId, setDraggingStoreId] = useState<string | null>(null)
  const [filterTab, setFilterTab] = useState<'all' | 'unscheduled' | 'scheduled'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [compactMode, setCompactMode] = useState(false)
  const pointerDownRef = useRef<{ storeId: string; x: number; y: number } | null>(null)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const { staffAccounts } = useInspectionTrainingStore()

  const scheduledStoreIdSet = useMemo(() => {
    const set = new Set<string>()
    for (const it of items) {
      if (it.storeId) set.add(it.storeId)
    }
    return set
  }, [items])

  const { filteredByTab, unscheduledCount, scheduledCount } = useMemo(() => {
    const unscheduled: StoreRecord[] = []
    const scheduled: StoreRecord[] = []
    for (const s of preparingStores) {
      if (scheduledStoreIdSet.has(s.id)) {
        scheduled.push(s)
      } else {
        unscheduled.push(s)
      }
    }
    const list =
      filterTab === 'unscheduled'
        ? unscheduled
        : filterTab === 'scheduled'
          ? scheduled
          : [...unscheduled, ...scheduled]
    return {
      filteredByTab: list,
      unscheduledCount: unscheduled.length,
      scheduledCount: scheduled.length
    }
  }, [preparingStores, scheduledStoreIdSet, filterTab])

  const loadMap = useMemo(
    () => computeDailyLoadMap(items, trainingStores),
    [items, trainingStores]
  )

  const visibleStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return filteredByTab
    return filteredByTab.filter((store) => {
      const trainees = matchStoreStaffAccounts(staffAccounts, store.id, store.name)
      const haystack = [
        store.name,
        store.province,
        store.city,
        store.franchiseeName,
        store.regionalManager,
        ...trainees.map((t) => t.name)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [filteredByTab, searchQuery, staffAccounts])

  const trainingStoreMap = useMemo(
    () => new Map(trainingStores.map((ts) => [ts.id, ts])),
    [trainingStores]
  )

  const eligibleLanesForStore = (store: StoreRecord): PeixunTrainingStore[] => {
    if (!restrictLanesByStoreManager) return trainingStores
    const mgr = (store.regionalManager ?? '').trim()
    if (!mgr || mgr === '-') return trainingStores
    return trainingStores.filter(
      (lane) => lane.name.trim() === mgr || (lane.managerName ?? '').trim() === mgr
    )
  }

  const openEditor = (store: StoreRecord, existing?: PeixunGanttItem) => {
    const eligible = eligibleLanesForStore(store)
    const hasExistingInEligible =
      existing && eligible.some((lane) => lane.id === existing.trainingStoreId)
    const defaultTsId = hasExistingInEligible
      ? existing.trainingStoreId
      : (eligible[0]?.id ?? '')
    if (
      draft &&
      draft.storeId === store.id &&
      draft.itemId === existing?.id
    ) {
      setDraft(null)
      return
    }
    setDraft({
      storeId: store.id,
      itemId: existing?.id,
      trainingStoreId: defaultTsId,
      startDate: existing?.startDate ?? todayIso,
      endDate: existing?.endDate ?? addDaysISO(todayIso, 6),
      description: existing?.description ?? ''
    })
  }

  const conflictInfo = useMemo(() => {
    if (!draft) return null
    return checkScheduleCapacityConflict({
      trainingStoreId: draft.trainingStoreId,
      startDate: draft.startDate,
      endDate: draft.endDate,
      excludeItemId: draft.itemId,
      items,
      trainingStores
    })
  }, [draft, items, trainingStores])

  const handleSave = (store: StoreRecord) => {
    if (!draft || draft.storeId !== store.id) return
    const eligible = eligibleLanesForStore(store)
    if (restrictLanesByStoreManager) {
      if (eligible.length === 0) {
        toast(
          `当前区域管理「${store.regionalManager || '未指定'}」暂无可安排的本人或下属督导，请先在人员权限中配置`,
          'warning'
        )
        return
      }
      if (!eligible.some((lane) => lane.id === draft.trainingStoreId)) {
        toast('仅可安排该门店所属区域管理本人或其名下区域督导', 'warning')
        return
      }
    }
    const startDate = draft.startDate || todayIso
    const endDate =
      draft.endDate && draft.endDate >= startDate ? draft.endDate : startDate

    const conflict = checkScheduleCapacityConflict({
      trainingStoreId: draft.trainingStoreId,
      startDate,
      endDate,
      excludeItemId: draft.itemId,
      items,
      trainingStores
    })

    const saved = scheduleStore.upsertStoreSchedule({
      itemId: draft.itemId,
      storeId: store.id,
      storeName: store.name,
      trainingStoreId: draft.trainingStoreId,
      startDate,
      endDate,
      description: draft.description,
      assignees: [
        store.regionalManager?.trim().slice(0, 2) || '督导',
        store.franchiseeName?.trim().slice(0, 2) || '店长'
      ].filter(Boolean)
    })

    setDraft(null)
    onFocusDate(saved.startDate)

    const tsName =
      trainingStoreMap.get(saved.trainingStoreId)?.name ?? labels.laneNoun
    if (conflict.overloadedDays.length > 0) {
      toast(
        `已保存「${store.name}」${labels.scheduleNoun}至${tsName}，有 ${conflict.overloadedDays.length} 天超过${labels.laneLimitPrefix}（${conflict.capacity} ${labels.capacityUnit}），已在甘特图标红`,
        'warning',
        3400
      )
    } else {
      toast(
        `已将「${store.name}」${labels.scheduleNoun}同步至 ${tsName}（${formatShortMMDD(saved.startDate)} ~ ${formatShortMMDD(saved.endDate)}）`,
        'success'
      )
    }
  }

  const handleDelete = (itemId: string, storeName: string) => {
    scheduleStore.deleteItem(itemId)
    setDraft(null)
    toast(`已移除「${storeName}」的该段${labels.scheduleNoun}`, 'info')
  }

  return (
    <div className="px-store-list">
      {preparingStores.length > 0 && (
        <div className="px-store-toolbar">
          <div className="px-store-search-wrap">
            <Ico name="search" size={13} className="px-store-search-ico" />
            <input
              type="text"
              className="px-store-search-input"
              placeholder="搜索门店 / 城市 / 加盟商..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                className="px-store-search-clear"
                aria-label="清空搜索"
                onClick={() => setSearchQuery('')}
              >
                ×
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className={`px-store-compact-btn${compactMode ? ' is-active' : ''}`}
            aria-pressed={compactMode}
            title={compactMode ? '切换回完整详情卡片' : '切换简洁版（仅显示门店名称）'}
            onClick={() => setCompactMode((v) => !v)}
          >
            简
          </button>
        </div>
      )}

      {preparingStores.length > 0 && (
        <div
          className="px-store-sort-bar"
          role="group"
          aria-label="门店状态筛选"
        >
          <button
            type="button"
            className={`px-store-sort-btn${filterTab === 'all' ? ' is-active' : ''}`}
            aria-pressed={filterTab === 'all'}
            onClick={() => {
              setFilterTab('all')
              onSelectStore(null)
            }}
          >
            {filterTab === 'all' ? (
              <motion.span
                layoutId={`px-store-sort-pill-${labels.laneNoun}`}
                className="px-store-sort-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
            <span className="px-store-sort-label">
              全部 <b>{preparingStores.length}</b>
            </span>
          </button>
          <button
            type="button"
            className={`px-store-sort-btn${
              filterTab === 'unscheduled' ? ' is-active' : ''
            }`}
            aria-pressed={filterTab === 'unscheduled'}
            onClick={() => setFilterTab('unscheduled')}
          >
            {filterTab === 'unscheduled' ? (
              <motion.span
                layoutId={`px-store-sort-pill-${labels.laneNoun}`}
                className="px-store-sort-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
            <span className="px-store-sort-label">
              未排期 <b>{unscheduledCount}</b>
            </span>
          </button>
          <button
            type="button"
            className={`px-store-sort-btn${
              filterTab === 'scheduled' ? ' is-active' : ''
            }`}
            aria-pressed={filterTab === 'scheduled'}
            onClick={() => setFilterTab('scheduled')}
          >
            {filterTab === 'scheduled' ? (
              <motion.span
                layoutId={`px-store-sort-pill-${labels.laneNoun}`}
                className="px-store-sort-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
            <span className="px-store-sort-label">
              已排期 <b>{scheduledCount}</b>
            </span>
          </button>
        </div>
      )}

      {preparingStores.length === 0 ? (
        <div className="px-store-empty">
          <Ico name="store" size={20} />
          <span>{emptyTitle}</span>
          <span style={{ fontSize: 11, opacity: 0.8 }}>{emptyHint}</span>
        </div>
      ) : visibleStores.length === 0 ? (
        <div className="px-store-empty">
          <Ico name={searchQuery.trim() ? 'search' : 'store'} size={18} />
          <span>
            {searchQuery.trim() ? '未找到匹配的筹备门店' : '当前筛选下暂无门店'}
          </span>
          {(searchQuery.trim() || filterTab !== 'all') && (
            <button
              type="button"
              className="px-inline-btn"
              onClick={() => {
                setSearchQuery('')
                setFilterTab('all')
              }}
            >
              查看全部门店
            </button>
          )}
        </div>
      ) : (
        visibleStores.map((store) => {
          const isSelected = selectedStoreId === store.id
          const storeItems = items
            .filter((it) => it.storeId === store.id)
            .sort((a, b) => a.startDate.localeCompare(b.startDate))

          const primaryItem = storeItems[0]
          const primaryTs = primaryItem
            ? trainingStoreMap.get(primaryItem.trainingStoreId)
            : undefined
          const hasOverload = storeItems.some(
            (it) => getItemOverloadInfo(it, loadMap, trainingStores).isOverloaded
          )
          const areaText = [store.province, store.city].filter(Boolean).join(' · ')
          const trainees = matchStoreStaffAccounts(staffAccounts, store.id, store.name)
          const traineeSummary = trainees
            .map((t) => `${t.name}（${t.role}）`)
            .join('、')
          const isEditingThis = !readOnly && !compactMode && draft?.storeId === store.id

          return (
            <div
              key={store.id}
              role="button"
              tabIndex={0}
              draggable={!readOnly && !isEditingThis}
              title={readOnly ? '点击定位本人排期' : '点击筛选，或直接拖入右侧时间轴排期'}
              className={`px-store-card${
                primaryItem ? ' is-scheduled' : ' is-unscheduled'
              }${compactMode ? ' is-compact' : ''}${
                isSelected ? ' is-selected' : ''
              }${hasOverload ? ' is-overload' : ''}${
                draggingStoreId === store.id ? ' is-dragging-card' : ''
              }`}
              onPointerDown={(e) => {
                if (readOnly) return
                if (e.button === 0) {
                  pointerDownRef.current = {
                    storeId: store.id,
                    x: e.clientX,
                    y: e.clientY
                  }
                }
              }}
              onDragStart={(e) => {
                if (readOnly || isEditingThis) {
                  e.preventDefault()
                  return
                }
                const spanDays = primaryItem
                  ? Math.max(1, diffDaysISO(primaryItem.startDate, primaryItem.endDate) + 1)
                  : 7
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData(
                  'application/x-peixun-store',
                  JSON.stringify({
                    storeId: store.id,
                    storeName: store.name,
                    primaryItemId: primaryItem?.id ?? null,
                    spanDays
                  })
                )
                e.dataTransfer.setData('text/plain', store.name)
                setDraggingStoreId(store.id)
              }}
              onDragEnd={(e) => {
                setDraggingStoreId(null)
                const down = pointerDownRef.current
                pointerDownRef.current = null
                if (
                  down &&
                  down.storeId === store.id &&
                  e.dataTransfer?.dropEffect === 'none' &&
                  Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12
                ) {
                  onSelectStore(isSelected ? null : store.id)
                }
              }}
              onClick={() => {
                pointerDownRef.current = null
                onSelectStore(isSelected ? null : store.id)
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelectStore(isSelected ? null : store.id)
                }
              }}
            >
              <div className="px-store-card-top">
                <span className="px-store-name-wrap" title={store.name}>
                  {primaryItem ? (
                    <span className="px-store-flag" aria-label="已排期" title="已排期">
                      <Ico name="bookmark" size={14} />
                    </span>
                  ) : null}
                  <span className="px-store-name">{store.name}</span>
                </span>
                {!compactMode &&
                  (hasOverload ? (
                    <span className="px-store-count is-danger">超上限</span>
                  ) : primaryTs ? (
                    <span className="px-store-count">{primaryTs.name}</span>
                  ) : (
                    <span className="px-store-count is-muted">
                      {labels.unassignedBadge}
                    </span>
                  ))}
              </div>

              {!compactMode && (areaText || store.franchiseeName) && (
                <div className="px-store-meta">
                  {[areaText, store.franchiseeName && `加盟商 ${store.franchiseeName}`]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}

              {!compactMode && (store.openedAt || store.regionalManager) && (
                <div className="px-store-open">
                  <Ico name="calendar" size={11} />
                  <span>
                    {store.openedAt ? `预计开业 ${store.openedAt}` : ''}
                    {store.openedAt && store.regionalManager ? ' · ' : ''}
                    {store.regionalManager ? `区域管理 ${store.regionalManager}` : ''}
                  </span>
                </div>
              )}

              {!compactMode && (
                <div
                  className={`px-store-trainees${trainees.length === 0 ? ' is-empty' : ''}`}
                  title={traineeSummary || '请前往「加盟商管理」为该门店开通员工账号'}
                >
                  <Ico name="user" size={11} />
                  <span>
                    {trainees.length > 0
                      ? `培训人员：${trainees.map((t) => t.name).join('、')}（${trainees.length}人）`
                      : '培训人员：暂未创建员工账号'}
                  </span>
                </div>
              )}

              {!compactMode && primaryItem && (
                <div
                  className={`px-store-sched-line${hasOverload ? ' is-danger' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectStore(store.id)
                    onFocusDate(primaryItem.startDate)
                  }}
                  title="点击定位到甘特图对应日期"
                >
                  <span className="px-store-sched-range">
                    {formatShortMMDD(primaryItem.startDate)} ~{' '}
                    {formatShortMMDD(primaryItem.endDate)}（
                    {Math.max(1, diffDaysISO(primaryItem.startDate, primaryItem.endDate) + 1)}
                    天）
                  </span>
                  {storeItems.length > 1 && (
                    <span className="px-store-sched-extra">
                      +{storeItems.length - 1}段
                    </span>
                  )}
                </div>
              )}

              {!readOnly && !compactMode && (
                <div className="px-store-actions">
                  <button
                    type="button"
                    className="px-store-edit-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelectStore(store.id)
                      openEditor(store, primaryItem)
                    }}
                  >
                    <Ico name="calendar" size={11} />
                    <span>
                      {isEditingThis && draft?.itemId === primaryItem?.id
                        ? '收起排期'
                        : primaryItem
                          ? labels.editBtnLabel
                          : labels.assignBtnLabel}
                    </span>
                  </button>
                </div>
              )}

              {!readOnly && isEditingThis && draft && (
                <div
                  className="px-store-editor"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-inline-field">
                    <label htmlFor={`px-ts-${store.id}`}>
                      {labels.laneFieldLabel}
                    </label>
                    <select
                      id={`px-ts-${store.id}`}
                      value={draft.trainingStoreId}
                      onChange={(e) =>
                        setDraft({ ...draft, trainingStoreId: e.target.value })
                      }
                    >
                      {(() => {
                        const eligible = eligibleLanesForStore(store)
                        const mgr = (store.regionalManager ?? '').trim()
                        if (eligible.length === 0) {
                          return (
                            <option value="">
                              暂无可安排人员（请先在人员权限添加）
                            </option>
                          )
                        }
                        return eligible.map((ts) => {
                          const isMgrSelf = Boolean(
                            restrictLanesByStoreManager && mgr && ts.name.trim() === mgr
                          )
                          return (
                            <option key={ts.id} value={ts.id}>
                              {ts.name}
                              {isMgrSelf ? '（本人）' : ''}（{labels.laneLimitPrefix}{' '}
                              {ts.capacity} {labels.capacityUnit}）
                            </option>
                          )
                        })
                      })()}
                    </select>
                  </div>

                  <div className="px-inline-dates">
                    <div className="px-inline-field">
                      <label htmlFor={`px-start-${store.id}`}>开始日期</label>
                      <input
                        id={`px-start-${store.id}`}
                        type="date"
                        value={draft.startDate}
                        onChange={(e) => {
                          const nextStart = e.target.value
                          setDraft({
                            ...draft,
                            startDate: nextStart,
                            endDate:
                              draft.endDate < nextStart
                                ? nextStart
                                : draft.endDate
                          })
                        }}
                      />
                    </div>
                    <div className="px-inline-field">
                      <label htmlFor={`px-end-${store.id}`}>结束日期</label>
                      <input
                        id={`px-end-${store.id}`}
                        type="date"
                        value={draft.endDate}
                        min={draft.startDate}
                        onChange={(e) =>
                          setDraft({ ...draft, endDate: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="px-inline-field">
                    <label htmlFor={`px-note-${store.id}`}>排期备注</label>
                    <input
                      id={`px-note-${store.id}`}
                      type="text"
                      placeholder={labels.notesPlaceholder}
                      value={draft.description}
                      onChange={(e) =>
                        setDraft({ ...draft, description: e.target.value })
                      }
                    />
                  </div>

                  {conflictInfo && (
                    <div
                      className={`px-inline-alert${
                        conflictInfo.overloadedDays.length > 0
                          ? ' is-danger'
                          : ''
                      }`}
                    >
                      {conflictInfo.overloadedDays.length > 0 ? (
                        <>
                          超出{labels.laneLimitPrefix}！
                          {conflictInfo.overloadedDays
                            .slice(0, 3)
                            .map((d) => formatShortMMDD(d.date))
                            .join('、')}
                          {conflictInfo.overloadedDays.length > 3
                            ? ` 等 ${conflictInfo.overloadedDays.length} 天`
                            : ` 共 ${conflictInfo.overloadedDays.length} 天`}
                          将达 {conflictInfo.maxCount}/{conflictInfo.capacity}{' '}
                          {labels.capacityUnit}（保存后将标红提醒）
                        </>
                      ) : (
                        <>
                          该时段最高占用 {conflictInfo.maxCount}/
                          {conflictInfo.capacity} {labels.capacityUnit}，容量充足
                        </>
                      )}
                    </div>
                  )}

                  <div className="px-inline-foot">
                    {draft.itemId ? (
                      <button
                        type="button"
                        className="px-inline-del"
                        onClick={() =>
                          handleDelete(draft.itemId as string, store.name)
                        }
                      >
                        删除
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
                        保存排期
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

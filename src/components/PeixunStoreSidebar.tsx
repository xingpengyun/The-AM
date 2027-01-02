import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import { SelectField } from '@/components/ui/SelectField'
import { PeixunWalletCardStack } from '@/components/PeixunWalletCardStack'
import { QuyuInspectionTaskPanel } from '@/components/QuyuInspectionTaskPanel'
import { QuyuSpecialTaskPanel } from '@/components/patrol/QuyuSpecialTaskPanel'
import { QuyuTaskDeck } from '@/components/QuyuTaskDeck'
import {
  QuyuTeachingTaskPanel,
  computeLearningCoverage
} from '@/components/QuyuTeachingTaskPanel'
import { SPRING_PILL } from '@/lib/motion'
import { normalizeProvinceName } from '@/data/china-regions'
import { useInspectionTrainingStore } from '@/data/inspection-training'
import { usePatrolRectifyTasks } from '@/data/patrol-rectify'
import { usePatrolReports } from '@/data/patrol-reports'
import {
  isActiveCycleInspectionSchedule,
  isStoreInMyRegion,
  isStoreInspectedInCurrentCycle,
  useQuyuInspectionPolicy
} from '@/data/quyu-inspection-policy'
import type { StoreRecord } from '@/data/stores'
import type { StoreStaffAccount } from '@/types/domain'
import { getSession, listQuyuAccounts, type QuyuRole } from '@/utils/auth'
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
  /** 运营部督导开业排期模式：隐藏日期输入框，仅保留指派督导与备注；按「全门店管理」开业时间 + 顶部设定的开业天数自动排班 */
  openingScheduleMode?: boolean
  /** 顶部由部门主管/区域主管设定的督导开业驻店天数（默认 3 天） */
  openingDays?: number
  /** 设置中配置的门店学习天数（默认 9 天） */
  learningDays?: number
  /** 已开业（营业中）门店列表，用于「巡检任务」板块 */
  operatingStores?: StoreRecord[]
  /** 全部排期项（含全员已接取的巡检任务） */
  allScheduleItems?: PeixunGanttItem[]
  /** 全部泳道（用于展示巡检任务指派人） */
  allLanes?: PeixunTrainingStore[]
  /** 当前登录用户对应的泳道 ID（供普通督导一键接取巡检任务） */
  selfLaneId?: string
  /** 当前用户在运营部的有效角色 */
  effectiveRole?: QuyuRole
}

interface InlineDraft {
  storeId: string
  itemId?: string
  trainingStoreId: string
  startDate: string
  endDate: string
  description: string
}

const DEFAULT_OPENING_DAYS = 3
const DEFAULT_LEARNING_DAYS = 9

function normalizeIsoDate(raw?: string): string {
  const s = (raw ?? '').trim().replace(/\//g, '-')
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!m) return ''
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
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
  restrictLanesByStoreManager = false,
  openingScheduleMode = false,
  openingDays = DEFAULT_OPENING_DAYS,
  learningDays = DEFAULT_LEARNING_DAYS,
  operatingStores = [],
  allScheduleItems,
  allLanes,
  selfLaneId,
  effectiveRole
}: PeixunStoreSidebarProps) {
  const [openingScopeTab, setOpeningScopeTab] = useState<'all' | 'region'>('all')
  const [draft, setDraft] = useState<InlineDraft | null>(null)
  const [draggingStoreId, setDraggingStoreId] = useState<string | null>(null)
  /* 拖放到甘特图后会立刻触发重排/卸载源卡片，可能导致元素级 onDragEnd 未触发；
     监听全局 drop / dragend 兜底复位，防止卡片被放回后卡在 is-dragging-card（半透明）状态 */
  useEffect(() => {
    if (!draggingStoreId) return
    const clearDrag = () => setDraggingStoreId(null)
    window.addEventListener('dragend', clearDrag)
    window.addEventListener('drop', clearDrag)
    return () => {
      window.removeEventListener('dragend', clearDrag)
      window.removeEventListener('drop', clearDrag)
    }
  }, [draggingStoreId])
  const [filterTab, setFilterTab] = useState<'all' | 'unscheduled' | 'scheduled'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [compactMode, setCompactMode] = useState(false)
  const pointerDownRef = useRef<{ storeId: string; x: number; y: number } | null>(null)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const session = getSession()
  const { staffAccounts, inspections } = useInspectionTrainingStore()
  const patrolReports = usePatrolReports()
  const rectifyTasks = usePatrolRectifyTasks()
  const inspectionPolicy = useQuyuInspectionPolicy()

  const sourceScheduleItems = allScheduleItems ?? items

  const openingItems = useMemo(
    () =>
      sourceScheduleItems.filter(
        (it) => it.taskKind !== 'inspection' && it.taskKind !== 'special'
      ),
    [sourceScheduleItems]
  )

  const pendingSpecialCount = useMemo(() => {
    if (!openingScheduleMode) return 0
    const scheduledRectifyIds = new Set<string>()
    const scheduledGanttIds = new Set<string>()
    for (const it of sourceScheduleItems) {
      if (it.taskKind === 'special') {
        scheduledGanttIds.add(it.id)
        if (it.rectifyTaskId) scheduledRectifyIds.add(it.rectifyTaskId)
      }
    }
    return rectifyTasks.filter((t) => {
      if (t.status !== 'escalated_special') return false
      if (scheduledRectifyIds.has(t.id)) return false
      if (t.specialGanttItemId && scheduledGanttIds.has(t.specialGanttItemId)) return false
      return true
    }).length
  }, [openingScheduleMode, sourceScheduleItems, rectifyTasks])

  const pendingInspectionCount = useMemo(() => {
    if (!openingScheduleMode) return 0
    const inspectionItemsByStore = new Map<string, PeixunGanttItem[]>()
    for (const it of sourceScheduleItems) {
      if (it.taskKind !== 'inspection' || !it.storeId) continue
      const arr = inspectionItemsByStore.get(it.storeId) ?? []
      arr.push(it)
      inspectionItemsByStore.set(it.storeId, arr)
    }
    return operatingStores.filter((s) => {
      if (s.status !== '营业中') return false
      const check = isStoreInspectedInCurrentCycle(
        s,
        inspections,
        inspectionPolicy,
        patrolReports
      )
      if (check.inspected) return false
      const hasActiveSchedule = (inspectionItemsByStore.get(s.id) ?? []).some((it) =>
        isActiveCycleInspectionSchedule(it, check.cycleMonths)
      )
      return !hasActiveSchedule
    }).length
  }, [
    openingScheduleMode,
    operatingStores,
    sourceScheduleItems,
    inspections,
    patrolReports,
    inspectionPolicy
  ])

  const { scheduledStoreIdSet, completedOnlyStoreIdSet } = useMemo(() => {
    const activeSet = new Set<string>()
    const completedSet = new Set<string>()
    for (const it of openingItems) {
      if (!it.storeId) continue
      if (it.completed) {
        completedSet.add(it.storeId)
      } else {
        activeSet.add(it.storeId)
      }
    }
    const onlyCompleted = new Set<string>()
    for (const id of completedSet) {
      if (!activeSet.has(id)) onlyCompleted.add(id)
    }
    return {
      scheduledStoreIdSet: activeSet,
      completedOnlyStoreIdSet: onlyCompleted
    }
  }, [openingItems])

  const { filteredByTab, unscheduledCount, myRegionOpeningCount, scheduledCount } = useMemo(() => {
    const unscheduled: StoreRecord[] = []
    const scheduled: StoreRecord[] = []
    for (const s of preparingStores) {
      if (completedOnlyStoreIdSet.has(s.id)) {
        /* 已结业归档：保留右侧时间线灰色记录条，不再在左侧卡片堆中堆叠展示 */
        continue
      }
      if (scheduledStoreIdSet.has(s.id)) {
        scheduled.push(s)
      } else {
        unscheduled.push(s)
      }
    }
    const myRegionUnscheduled = unscheduled.filter((s) => isStoreInMyRegion(s, session))

    if (openingScheduleMode) {
      /* 运营部模式：已排期开店任务不显示在左侧，直接显示在右侧时间轴 */
      return {
        filteredByTab: openingScopeTab === 'region' ? myRegionUnscheduled : unscheduled,
        unscheduledCount: unscheduled.length,
        myRegionOpeningCount: myRegionUnscheduled.length,
        scheduledCount: scheduled.length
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
      myRegionOpeningCount: myRegionUnscheduled.length,
      scheduledCount: scheduled.length
    }
  }, [preparingStores, scheduledStoreIdSet, completedOnlyStoreIdSet, filterTab, openingScheduleMode, openingScopeTab, session])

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

    const quyuAccounts = listQuyuAccounts()
    const accountByUsername = new Map(
      quyuAccounts.map((a) => [a.username.toLowerCase(), a])
    )
    const accountByName = new Map(quyuAccounts.map((a) => [a.displayName.trim(), a]))
    const storeProv = normalizeProvinceName(store.province)
    const mgrAccount = accountByName.get(mgr)
    const mgrProvSet = new Set(
      (mgrAccount?.managedProvinces ?? []).map(normalizeProvinceName).filter(Boolean)
    )

    return trainingStores.filter((lane) => {
      if (lane.id.startsWith('sup-admin-') || lane.managerName === '系统管理员') {
        return true
      }
      if (lane.name.trim() === mgr || (lane.managerName ?? '').trim() === mgr) {
        return true
      }
      const laneAcc =
        (lane.supervisorUsername
          ? accountByUsername.get(lane.supervisorUsername.toLowerCase())
          : undefined) ?? accountByName.get(lane.name.trim())
      if (!laneAcc) return false

      // 显式归属该区域管理的下属督导（大小写不敏感）
      if (
        mgrAccount &&
        laneAcc.managerUsername &&
        laneAcc.managerUsername.toLowerCase() === mgrAccount.username.toLowerCase()
      ) {
        return true
      }

      // 若督导已明确归属其他区域管理，则不跨区混入
      const explicitMgrName =
        (lane.managerName ?? '').trim() ||
        (laneAcc.managerUsername
          ? accountByUsername.get(laneAcc.managerUsername.toLowerCase())?.displayName.trim() ?? ''
          : '')
      if (explicitMgrName && explicitMgrName !== mgr) {
        return false
      }

      // 督导负责省份覆盖该门店所在省份，或与该区域管理的分管省份重合（同大区）
      const supProvs = (laneAcc.managedProvinces ?? [])
        .map(normalizeProvinceName)
        .filter(Boolean)
      if (supProvs.length === 0) return false
      if (storeProv && supProvs.includes(storeProv)) return true
      if (mgrProvSet.size > 0 && supProvs.some((p) => mgrProvSet.has(p))) return true
      return false
    })
  }

  const openEditor = (store: StoreRecord, existing?: PeixunGanttItem) => {
    const eligible = eligibleLanesForStore(store)
    const hasExistingInEligible =
      existing && eligible.some((lane) => lane.id === existing.trainingStoreId)
    const defaultTsId = hasExistingInEligible
      ? existing.trainingStoreId
      : openingScheduleMode
        ? (eligible[0]?.id ?? '')
        : ''
    if (
      draft &&
      draft.storeId === store.id &&
      draft.itemId === existing?.id
    ) {
      setDraft(null)
      return
    }
    const storeOpenedIso = normalizeIsoDate(store.openedAt)
    const effectiveDays = Math.max(1, Math.min(30, Math.round(openingDays || DEFAULT_OPENING_DAYS)))
    const effectiveLearnDays = Math.max(
      1,
      Math.min(30, Math.round(learningDays || DEFAULT_LEARNING_DAYS))
    )
    const initialStart = openingScheduleMode
      ? storeOpenedIso
      : (existing?.startDate ?? todayIso)
    const initialEnd = openingScheduleMode
      ? initialStart
        ? addDaysISO(initialStart, effectiveDays - 1)
        : ''
      : (existing?.endDate ?? addDaysISO(todayIso, effectiveLearnDays - 1))

    setDraft({
      storeId: store.id,
      itemId: existing?.id,
      trainingStoreId: defaultTsId,
      startDate: initialStart,
      endDate: initialEnd,
      description: existing?.description ?? ''
    })
  }

  const effectiveOpeningDays = Math.max(
    1,
    Math.min(30, Math.round(openingDays || DEFAULT_OPENING_DAYS))
  )
  const effectiveLearningDays = Math.max(
    1,
    Math.min(30, Math.round(learningDays || DEFAULT_LEARNING_DAYS))
  )

  const conflictInfo = useMemo(() => {
    if (!draft || !draft.trainingStoreId) return null
    const startDate = draft.startDate
    const endDate =
      openingScheduleMode && startDate
        ? addDaysISO(startDate, effectiveOpeningDays - 1)
        : draft.endDate
    if (!startDate || !endDate) return null
    return checkScheduleCapacityConflict({
      trainingStoreId: draft.trainingStoreId,
      startDate,
      endDate,
      excludeItemId: draft.itemId,
      items,
      trainingStores
    })
  }, [draft, items, trainingStores, openingScheduleMode, effectiveOpeningDays])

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
      if (!draft.trainingStoreId || !eligible.some((lane) => lane.id === draft.trainingStoreId)) {
        toast('请先为该门店分配区域管理本人或其名下区域督导', 'warning')
        return
      }
    }

    const storeOpenedIso = normalizeIsoDate(store.openedAt)
    if (openingScheduleMode) {
      if (!storeOpenedIso) {
        toast('请先在「全门店管理」中为该门店设定开业时间，设定后可自动排班上时间轴', 'warning')
        return
      }
      if (!draft.trainingStoreId) {
        toast('请先为该门店分配督导', 'warning')
        return
      }
    } else if (!draft.trainingStoreId) {
      toast(`请先选择${labels.laneFieldLabel}`, 'warning')
      return
    }

    const startDate = openingScheduleMode ? storeOpenedIso : draft.startDate || todayIso
    const endDate = openingScheduleMode
      ? addDaysISO(startDate, effectiveOpeningDays - 1)
      : draft.endDate && draft.endDate >= startDate
        ? draft.endDate
        : startDate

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

  const peixunLearningItems = peixunScheduleStore.useItems()
  const unassignedTeachingCount = useMemo(() => {
    if (!openingScheduleMode) return 0
    const allQ = allScheduleItems ?? items
    return peixunLearningItems.filter(
      (it) =>
        it.endDate >= todayIso &&
        computeLearningCoverage(it, allQ, todayIso).needsTeacher
    ).length
  }, [allScheduleItems, items, openingScheduleMode, peixunLearningItems, todayIso])

  const openingStoreListSection = (
    <>
      {openingScheduleMode ? (
        <div
          className="px-store-sort-bar"
          style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}
          role="group"
          aria-label="开店任务范围筛选"
        >
          <button
            type="button"
            className={`px-store-sort-btn${openingScopeTab === 'all' ? ' is-active' : ''}`}
            aria-pressed={openingScopeTab === 'all'}
            onClick={() => {
              setOpeningScopeTab('all')
              onSelectStore(null)
            }}
          >
            {openingScopeTab === 'all' ? (
              <motion.span
                layoutId="quyu-opening-scope-pill"
                className="px-store-sort-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
            <span className="px-store-sort-label">
              全部待开店 <b>{unscheduledCount}</b>
            </span>
          </button>
          <button
            type="button"
            className={`px-store-sort-btn${openingScopeTab === 'region' ? ' is-active' : ''}`}
            aria-pressed={openingScopeTab === 'region'}
            onClick={() => {
              setOpeningScopeTab('region')
              onSelectStore(null)
            }}
          >
            {openingScopeTab === 'region' ? (
              <motion.span
                layoutId="quyu-opening-scope-pill"
                className="px-store-sort-pill"
                transition={SPRING_PILL}
                aria-hidden="true"
              />
            ) : null}
            <span className="px-store-sort-label">
              本区域 <b>{myRegionOpeningCount}</b>
            </span>
          </button>
        </div>
      ) : preparingStores.length > 0 && (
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
      ) : compactMode ? (
        visibleStores.map((store) => {
          const isSelected = selectedStoreId === store.id
          const storeItems = openingItems
            .filter((it) => it.storeId === store.id)
            .sort((a, b) => a.startDate.localeCompare(b.startDate))
          const primaryItem = storeItems[0]
          const hasOverload = storeItems.some(
            (it) => getItemOverloadInfo(it, loadMap, trainingStores).isOverloaded
          )
          return (
            <div
              key={store.id}
              role="button"
              tabIndex={0}
              className={`px-store-card is-compact${
                primaryItem ? ' is-scheduled' : ' is-unscheduled'
              }${isSelected ? ' is-selected' : ''}${hasOverload ? ' is-overload' : ''}`}
              onClick={() => {
                if (openingScheduleMode) return
                onSelectStore(isSelected ? null : store.id)
                const focusTarget =
                  primaryItem?.startDate || normalizeIsoDate(store.openedAt) || todayIso
                onFocusDate(focusTarget)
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
              </div>
            </div>
          )
        })
      ) : (
        <PeixunWalletCardStack
          selectedId={selectedStoreId}
          onBringToFront={(storeId) => {
            onSelectStore(storeId)
          }}
          cards={visibleStores.map((store) => {
            const isSelected = selectedStoreId === store.id
            const storeItems = openingItems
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
            const isEditingThis = !readOnly && draft?.storeId === store.id
            const canDragStore =
              !readOnly &&
              !isEditingThis &&
              (!openingScheduleMode ||
                Boolean(primaryItem) ||
                Boolean(normalizeIsoDate(store.openedAt)))
            const badgeText = hasOverload
              ? '超上限'
              : primaryTs
                ? primaryTs.name
                : labels.unassignedBadge

            const canDragBackCard =
              !readOnly &&
              (!openingScheduleMode ||
                Boolean(primaryItem) ||
                Boolean(normalizeIsoDate(store.openedAt)))

            return {
              id: store.id,
              name: store.name,
              metaRight: store.openedAt ? store.openedAt.slice(5) : badgeText,
              isScheduled: Boolean(primaryItem),
              isOverload: hasOverload,
              draggable: canDragBackCard,
              onDragStart: (e) => {
                if (!canDragBackCard) {
                  e.preventDefault()
                  return
                }
                const spanDays = primaryItem
                  ? Math.max(1, diffDaysISO(primaryItem.startDate, primaryItem.endDate) + 1)
                  : openingScheduleMode
                    ? effectiveOpeningDays
                    : effectiveLearningDays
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
              },
              onDragEnd: () => {
                setDraggingStoreId(null)
              },
              renderFront: () => (
                <div
                  role="button"
                  tabIndex={0}
                  draggable={canDragStore}
                  title={
                    readOnly
                      ? '点击定位本人排期'
                      : openingScheduleMode && !canDragStore
                        ? '请先点击展开，设定门店开业时间并分配督导后自动排班上时间轴'
                        : '点击筛选，或直接拖入右侧时间轴排期'
                  }
                  className={`px-store-card !rounded-2xl !p-1.5${
                    primaryItem ? ' is-scheduled' : ' is-unscheduled'
                  }${isSelected ? ' is-selected' : ''}${
                    hasOverload ? ' is-overload' : ''
                  }${draggingStoreId === store.id ? ' is-dragging-card' : ''}`}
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
                      : openingScheduleMode
                        ? effectiveOpeningDays
                        : effectiveLearningDays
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
                      !openingScheduleMode &&
                      down &&
                      down.storeId === store.id &&
                      e.dataTransfer?.dropEffect === 'none' &&
                      Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12
                    ) {
                      onSelectStore(store.id)
                      const focusTarget =
                        primaryItem?.startDate || normalizeIsoDate(store.openedAt) || todayIso
                      onFocusDate(focusTarget)
                    }
                  }}
                  onClick={() => {
                    pointerDownRef.current = null
                    if (openingScheduleMode) return
                    onSelectStore(store.id)
                    const focusTarget =
                      primaryItem?.startDate || normalizeIsoDate(store.openedAt) || todayIso
                    onFocusDate(focusTarget)
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget || openingScheduleMode) return
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectStore(store.id)
                      const focusTarget =
                        primaryItem?.startDate || normalizeIsoDate(store.openedAt) || todayIso
                      onFocusDate(focusTarget)
                    }
                  }}
                >
                  {/* 内层虚线框（对齐参考图 PaymentWallet 银行卡风格） */}
                  <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[var(--border-strong)] px-3.5 pt-3 pb-3 dark:border-white/18">
                    <div className="px-store-card-top">
                      <span className="px-store-name-wrap" title={store.name}>
                        {primaryItem ? (
                          <span className="px-store-flag" aria-label="已排期" title="已排期">
                            <Ico name="bookmark" size={14} />
                          </span>
                        ) : null}
                        <span className="px-store-name text-[13.5px] font-semibold">
                          {store.name}
                        </span>
                      </span>
                      {hasOverload ? (
                        <span className="px-store-count is-danger">超上限</span>
                      ) : primaryTs ? (
                        <span className="px-store-count">{primaryTs.name}</span>
                      ) : (
                        <span className="px-store-count is-muted">
                          {labels.unassignedBadge}
                        </span>
                      )}
                    </div>

                    {areaText ? (
                      <div className="px-store-meta -mt-1.5 text-[11px]">{areaText}</div>
                    ) : null}

                    {/* 适配窄栏与宽栏的紧凑核心信息卡（避免 3 列挤断文字） */}
                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-white/45 px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:bg-white/[0.06]">
                          <span className="whitespace-nowrap text-[10px] text-[var(--ink-3)]">
                            预计开业
                          </span>
                          <span className="truncate font-mono text-[11.5px] font-medium tabular-nums text-[var(--ink-1)]">
                            {store.openedAt ? store.openedAt.slice(5) : '-'}
                          </span>
                        </div>
                        <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-white/45 px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:bg-white/[0.06]">
                          <span className="whitespace-nowrap text-[10px] text-[var(--ink-3)]">
                            加盟商
                          </span>
                          <span className="truncate text-[11.5px] font-medium text-[var(--ink-1)]">
                            {store.franchiseeName ||
                              (store.regionalManager && store.regionalManager !== '-'
                                ? store.regionalManager
                                : '-')}
                          </span>
                        </div>
                      </div>
                      <div
                        className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-white/45 px-2.5 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:bg-white/[0.06]"
                        title={traineeSummary || '请前往「加盟商管理」为该门店开通员工账号'}
                      >
                        <span className="whitespace-nowrap text-[10.5px] text-[var(--ink-3)]">
                          培训人员
                        </span>
                        <span
                          className={`truncate font-mono text-[11.5px] font-medium tabular-nums ${
                            trainees.length > 0 ? 'text-[var(--ink-1)]' : 'text-[var(--ink-3)]'
                          }`}
                        >
                          {trainees.length > 0
                            ? `${trainees.map((t) => t.name).slice(0, 2).join('、')}（${trainees.length}人）`
                            : '暂未建号'}
                        </span>
                      </div>
                    </div>

                    {primaryItem ? (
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
                        {storeItems.length > 1 ? (
                          <span className="px-store-sched-extra">
                            +{storeItems.length - 1}段
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    {!readOnly ? (
                      <div className="px-store-actions !mt-0">
                        <button
                          type="button"
                          className="px-store-edit-btn w-full justify-center"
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
                    ) : null}

                    {!readOnly && isEditingThis && draft ? (
                      <div
                        className="px-store-editor !mt-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="px-inline-field">
                          <label htmlFor={`px-ts-${store.id}`}>
                            {labels.laneFieldLabel}
                          </label>
                          {(() => {
                            const eligible = eligibleLanesForStore(store)
                            return (
                              <SelectField
                                id={`px-ts-${store.id}`}
                                value={draft.trainingStoreId}
                                disabled={eligible.length === 0}
                                placeholder={
                                  eligible.length === 0
                                    ? openingScheduleMode
                                      ? '暂无可安排人员'
                                      : '暂无培训门店'
                                    : openingScheduleMode
                                      ? '请选择督导'
                                      : '请选择培训门店'
                                }
                                options={
                                  eligible.length === 0
                                    ? [{ value: '', label: openingScheduleMode ? '暂无可安排人员' : '暂无培训门店', disabled: true }]
                                    : eligible.map((ts) => ({
                                        value: ts.id,
                                        label: ts.name
                                      }))
                                }
                                onChange={(next) =>
                                  setDraft({ ...draft, trainingStoreId: next })
                                }
                              />
                            )
                          })()}
                        </div>

                        {openingScheduleMode ? null : (
                          <div className="px-inline-dates">
                            <div className="px-inline-field">
                              <label>开始日期</label>
                              <HandoverDatePicker
                                value={draft.startDate}
                                format="iso"
                                size="sm"
                                minDate={todayIso}
                                allowClear={false}
                                placeholder="开始"
                                onChange={(nextStart) => {
                                  if (!nextStart) return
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
                              <label>结束日期</label>
                              <HandoverDatePicker
                                value={draft.endDate}
                                format="iso"
                                size="sm"
                                minDate={draft.startDate || todayIso}
                                allowClear={false}
                                placeholder="结束"
                                onChange={(nextEnd) => {
                                  if (!nextEnd) return
                                  setDraft({ ...draft, endDate: nextEnd })
                                }}
                              />
                            </div>
                          </div>
                        )}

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

                        {conflictInfo && conflictInfo.overloadedDays.length > 0 ? (
                          <div className="px-inline-alert is-danger">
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
                          </div>
                        ) : null}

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
                              {openingScheduleMode ? '保存并自动排班' : '保存排期'}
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
    </>
  )

  return (
    <div className="px-store-list">
      {(preparingStores.length > 0 || (openingScheduleMode && operatingStores.length > 0)) && (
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

      {openingScheduleMode ? (
        <QuyuTaskDeck
          compactMode={compactMode}
          keepOpenKey={draft ? 'opening' : null}
          onActiveChange={(next) => {
            if (next !== 'opening') setDraft(null)
          }}
          cards={[
            {
              key: 'opening',
              label: '开店任务',
              count: unscheduledCount,
              tone: 'blue',
              content: openingStoreListSection
            },
            {
              key: 'special',
              label: '专项任务',
              count: pendingSpecialCount,
              tone: 'coral',
              content: (
                <QuyuSpecialTaskPanel
                  allItems={allScheduleItems ?? items}
                  assignableLanes={trainingStores}
                  allLanes={allLanes ?? trainingStores}
                  selfLaneId={selfLaneId}
                  effectiveRole={effectiveRole}
                  searchQuery={searchQuery}
                  compactMode={compactMode}
                  onFocusDate={onFocusDate}
                  scheduleStore={scheduleStore}
                />
              )
            },
            {
              key: 'inspection',
              label: '巡店任务',
              count: pendingInspectionCount,
              tone: 'mint',
              content: (
                <QuyuInspectionTaskPanel
                  operatingStores={operatingStores}
                  allItems={allScheduleItems ?? items}
                  assignableLanes={trainingStores}
                  allLanes={allLanes ?? trainingStores}
                  selfLaneId={selfLaneId}
                  effectiveRole={effectiveRole}
                  searchQuery={searchQuery}
                  compactMode={compactMode}
                  selectedStoreId={selectedStoreId}
                  onSelectStore={onSelectStore}
                  onFocusDate={onFocusDate}
                  scheduleStore={scheduleStore}
                />
              )
            },
            {
              key: 'teaching',
              label: '带教任务',
              count: unassignedTeachingCount,
              tone: 'violet',
              content: (
                <QuyuTeachingTaskPanel
                  allQuyuItems={allScheduleItems ?? items}
                  assignableLanes={trainingStores}
                  effectiveRole={effectiveRole}
                  searchQuery={searchQuery}
                  compactMode={compactMode}
                  onFocusDate={onFocusDate}
                />
              )
            }
          ]}
        />
      ) : (
        openingStoreListSection
      )}
    </div>
  )
}

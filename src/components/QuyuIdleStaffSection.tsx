import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { SelectField } from '@/components/ui/SelectField'
import {
  addDaysISO,
  diffDaysISO,
  formatDateISO,
  peixunScheduleStore,
  quyuSupervisorStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  CARD_ITEM_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL,
  SPRING_TACTILE
} from '@/lib/motion'
import type { QuyuAccessContext } from '@/lib/quyu-access'
import { toast } from '@/lib/toast'
import {
  getSession,
  listDepartmentStaffAccounts,
  listQuyuAccounts,
  subscribeAccountsChanged,
  type AccountSummary
} from '@/utils/auth'

type IdleDeptFilter = 'all' | 'quyu' | 'peixun'

interface IdlePersonCard {
  key: string
  name: string
  dept: 'quyu' | 'peixun'
  deptLabel: string
  groupLabel?: string
  laneId?: string
}

interface LearningStoreOption {
  peixunItemId: string
  storeId: string
  storeName: string
  baseName: string
  startDate: string
  endDate: string
}

interface TeachModalState {
  person: IdlePersonCard
  peixunItemId: string
  days: number
  note: string
}

export interface QuyuIdleStaffSectionProps {
  access: QuyuAccessContext
  quyuItems: PeixunGanttItem[]
  quyuLanes: PeixunTrainingStore[]
  onFocusDate?: (dateIso: string) => void
}

function isDateWithinRange(dateIso: string, startIso: string, endIso: string): boolean {
  return Boolean(startIso && endIso && startIso <= dateIso && dateIso <= endIso)
}

export function QuyuIdleStaffSection({
  access,
  quyuItems,
  quyuLanes,
  onFocusDate
}: QuyuIdleStaffSectionProps) {
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const tomorrowIso = useMemo(() => addDaysISO(todayIso, 1), [todayIso])

  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [deptFilter, setDeptFilter] = useState<IdleDeptFilter>('all')
  const [accountTick, setAccountTick] = useState(0)
  const [teachModal, setTeachModal] = useState<TeachModalState | null>(null)

  const peixunItems = peixunScheduleStore.useItems()
  const peixunLanes = peixunScheduleStore.useLanes()

  useEffect(() => {
    return subscribeAccountsChanged(() => setAccountTick((t) => t + 1))
  }, [])

  const isSupervisorOnly = access.effectiveRole === 'supervisor'
  const canAssignTeaching = !access.readOnly && !isSupervisorOnly
  const session = getSession()

  // 当天正在培训部学习的门店列表（供主管派空闲督导去教学）
  const learningTodayList = useMemo<LearningStoreOption[]>(() => {
    const laneNameMap = new Map(peixunLanes.map((l) => [l.id, l.name]))
    return peixunItems
      .filter((it) => isDateWithinRange(selectedDate, it.startDate, it.endDate))
      .map((it) => ({
        peixunItemId: it.id,
        storeId: it.storeId,
        storeName: it.storeName || it.title,
        baseName: laneNameMap.get(it.trainingStoreId) ?? '培训基地',
        startDate: it.startDate,
        endDate: it.endDate
      }))
  }, [peixunItems, peixunLanes, selectedDate])

  const { quyuIdle, peixunIdle } = useMemo(() => {
    void accountTick
    const allQuyuAccounts = listQuyuAccounts()
    const accountByUsername = new Map(allQuyuAccounts.map((a) => [a.username, a]))

    // 1. 运营中心（quyu）一线督导（严格排除 admin / dept_admin / region_admin）
    const quyuStaff = listDepartmentStaffAccounts('quyu')
    const laneByUsername = new Map<string, PeixunTrainingStore>()
    const laneByName = new Map<string, PeixunTrainingStore>()
    for (const lane of quyuLanes) {
      if (lane.supervisorUsername) laneByUsername.set(lane.supervisorUsername, lane)
      const n = lane.name.trim()
      if (n && !laneByName.has(n)) laneByName.set(n, lane)
    }

    const busyQuyuLaneIds = new Set<string>()
    const busyQuyuNames = new Set<string>()
    for (const item of quyuItems) {
      if (!isDateWithinRange(selectedDate, item.startDate, item.endDate)) continue
      if (item.trainingStoreId) busyQuyuLaneIds.add(item.trainingStoreId)
      if (item.assignees) {
        for (const a of item.assignees) {
          if (a.trim()) busyQuyuNames.add(a.trim())
        }
      }
    }

    // 区域督导权限：仅可见自己（若在切换预览下级视角，则按预览目标泳道匹配）
    const visibleQuyuStaff: AccountSummary[] = isSupervisorOnly
      ? quyuStaff.filter((acc) => {
          if (access.isPreviewingSubordinate) {
            const targetLane = access.visibleLanes[0]
            if (!targetLane) return false
            return (
              (targetLane.supervisorUsername &&
                targetLane.supervisorUsername === acc.username) ||
              targetLane.name.trim() === acc.displayName.trim()
            )
          }
          return Boolean(
            session &&
              (acc.username === session.username ||
                acc.displayName.trim() === session.displayName.trim())
          )
        })
      : quyuStaff

    const quyuFree: IdlePersonCard[] = []
    for (const acc of visibleQuyuStaff) {
      const name = acc.displayName.trim()
      const matchedLane =
        laneByUsername.get(acc.username) ?? laneByName.get(name)
      const isBusy =
        (matchedLane ? busyQuyuLaneIds.has(matchedLane.id) : false) ||
        busyQuyuNames.has(name)
      if (isBusy) continue
      const managerName =
        (acc.managerUsername
          ? accountByUsername.get(acc.managerUsername)?.displayName.trim()
          : undefined) ?? matchedLane?.managerName
      quyuFree.push({
        key: `quyu-${acc.username}`,
        name,
        dept: 'quyu',
        deptLabel: '运营中心',
        groupLabel: managerName ? `${managerName}组` : undefined,
        laneId: matchedLane?.id
      })
    }

    // 2. 培训部（peixun）一线人员（仅区域主管及以上可见，严格排除部门主管）
    const peixunFree: IdlePersonCard[] = []
    if (!isSupervisorOnly) {
      const peixunStaff = listDepartmentStaffAccounts('peixun')
      const busyPeixunLaneIds = new Set<string>()
      const busyPeixunNames = new Set<string>()
      for (const item of peixunItems) {
        if (!isDateWithinRange(selectedDate, item.startDate, item.endDate)) continue
        if (item.trainingStoreId) busyPeixunLaneIds.add(item.trainingStoreId)
        if (item.assignees) {
          for (const a of item.assignees) {
            if (a.trim()) busyPeixunNames.add(a.trim())
          }
        }
      }

      const peixunLaneByName = new Map<string, PeixunTrainingStore>()
      for (const lane of peixunLanes) {
        const n = lane.name.trim()
        if (n && !peixunLaneByName.has(n)) peixunLaneByName.set(n, lane)
      }

      for (const acc of peixunStaff) {
        const name = acc.displayName.trim()
        const matchedLane = peixunLaneByName.get(name)
        const isBusy =
          (matchedLane ? busyPeixunLaneIds.has(matchedLane.id) : false) ||
          busyPeixunNames.has(name) ||
          busyQuyuNames.has(name)
        if (isBusy) continue
        peixunFree.push({
          key: `peixun-${acc.username}`,
          name,
          dept: 'peixun',
          deptLabel: '培训部'
        })
      }
    }

    return { quyuIdle: quyuFree, peixunIdle: peixunFree }
  }, [
    accountTick,
    access.isPreviewingSubordinate,
    access.visibleLanes,
    isSupervisorOnly,
    peixunItems,
    peixunLanes,
    quyuItems,
    quyuLanes,
    selectedDate,
    session
  ])

  const visibleCards = useMemo(() => {
    if (isSupervisorOnly) return quyuIdle
    if (deptFilter === 'quyu') return quyuIdle
    if (deptFilter === 'peixun') return peixunIdle
    return [...quyuIdle, ...peixunIdle]
  }, [deptFilter, isSupervisorOnly, peixunIdle, quyuIdle])

  const totalCount = isSupervisorOnly
    ? quyuIdle.length
    : quyuIdle.length + peixunIdle.length

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return
    setSelectedDate(nextDate)
    onFocusDate?.(nextDate)
  }

  const openTeachModal = (person: IdlePersonCard) => {
    if (!canAssignTeaching || learningTodayList.length === 0) return
    setTeachModal({
      person,
      peixunItemId: learningTodayList[0].peixunItemId,
      days: 1,
      note: ''
    })
  }

  const handleConfirmTeach = () => {
    if (!teachModal) return
    if (selectedDate < todayIso) {
      toast('教学任务只可安排在今天及之后，不可排在过去日期', 'warning')
      return
    }
    const targetLearning = learningTodayList.find(
      (it) => it.peixunItemId === teachModal.peixunItemId
    )
    if (!targetLearning) {
      toast('请选择当天正在学习的门店', 'warning')
      return
    }
    const maxSpan = Math.max(1, diffDaysISO(selectedDate, targetLearning.endDate) + 1)
    const finalDays = Math.max(1, Math.min(maxSpan, teachModal.days))
    const endDate = addDaysISO(selectedDate, finalDays - 1)
    const targetLaneId =
      teachModal.person.laneId ??
      access.visibleLanes[0]?.id ??
      quyuLanes[0]?.id ??
      'sup-1'

    // 1. 写入运营中心督导时间轴（紫罗兰教学色块）
    quyuSupervisorStore.addItem({
      storeId: targetLearning.storeId,
      storeName: targetLearning.storeName,
      trainingStoreId: targetLaneId,
      title: `教学 · ${targetLearning.storeName}`,
      description:
        teachModal.note.trim() ||
        `前往「${targetLearning.baseName}」指导门店学习`,
      startDate: selectedDate,
      endDate,
      tone: 'violet',
      tags: ['教学'],
      assignees: [teachModal.person.name],
      taskKind: 'teaching'
    })

    // 2. 双向同步培训部对应学习排期条：标记带教督导
    const existingPeixunItem = peixunItems.find(
      (it) => it.id === targetLearning.peixunItemId
    )
    if (existingPeixunItem) {
      const supportTag = `带教:${teachModal.person.name}`
      const prevTags = existingPeixunItem.tags ?? []
      if (!prevTags.includes(supportTag)) {
        peixunScheduleStore.updateItem(existingPeixunItem.id, {
          tags: [...prevTags, supportTag]
        })
      }
    }

    toast(
      `已安排 ${teachModal.person.name} 于 ${selectedDate} 前往「${targetLearning.storeName}」教学（${finalDays}天）`,
      'success'
    )
    setTeachModal(null)
    onFocusDate?.(selectedDate)
  }

  return (
    <aside className="dept-node-info" aria-label="空闲督导与培训人员">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="dept-info-kicker">空闲督导</span>
          <span className="inline-flex items-center rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[var(--primary)]">
            {totalCount} 人
          </span>
          {canAssignTeaching && learningTodayList.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--min-lavender-soft)] px-2.5 py-0.5 text-[11.5px] font-medium tabular-nums text-[var(--min-lavender-ink)]">
              <i className="h-1.5 w-1.5 rounded-full bg-[var(--purple)]" aria-hidden="true" />
              在学 {learningTodayList.length} 店
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--neutral-3)] p-0.5 dark:bg-[var(--neutral-5)]">
            <button
              type="button"
              onClick={() => handleDateChange(todayIso)}
              className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-all active:scale-[0.97] ${
                selectedDate === todayIso
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[var(--neutral-4)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              今天
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(tomorrowIso)}
              className={`rounded-full px-2.5 py-1 text-[12px] font-medium transition-all active:scale-[0.97] ${
                selectedDate === tomorrowIso
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[var(--neutral-4)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              明天
            </button>
          </div>

          <input
            type="date"
            aria-label="选择查看空闲人员的日期"
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className="h-[30px] rounded-full border border-transparent bg-[var(--neutral-3)] px-3 font-mono text-[12px] font-medium text-[var(--ink)] outline-none transition-all hover:bg-[var(--neutral-4)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.14)] dark:bg-[var(--neutral-5)] dark:focus:bg-[var(--neutral-4)]"
          />

          {!isSupervisorOnly ? (
            <SegmentedControl
              aria-label="按部门筛选空闲人员"
              layoutId="quyu-idle-dept-filter"
              variant="brand"
              size="sm"
              value={deptFilter}
              options={[
                { value: 'all', label: `全部 ${totalCount}` },
                { value: 'quyu', label: `运营中心 ${quyuIdle.length}` },
                { value: 'peixun', label: `培训部 ${peixunIdle.length}` }
              ]}
              onChange={(next) => setDeptFilter(next)}
            />
          ) : null}
        </div>
      </div>

      {visibleCards.length === 0 ? (
        <div className="mt-3 flex items-center justify-center rounded-[14px] bg-[var(--neutral-3)]/70 py-7 text-[13px] text-[var(--ink-3)] dark:bg-[var(--neutral-5)]/60">
          {selectedDate} 暂无空闲人员
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {visibleCards.map((person, index) => {
              const isPeixun = person.dept === 'peixun'
              const canDragToTimeline = !access.readOnly
              return (
                <motion.div
                  key={person.key}
                  layout
                  initial={CARD_ITEM_VARIANTS.initial}
                  animate={CARD_ITEM_VARIANTS.animate}
                  exit={CARD_ITEM_VARIANTS.exit}
                  transition={{
                    ...SPRING_TACTILE,
                    delay: Math.min(index, 8) * 0.024
                  }}
                  className="min-w-0"
                >
                  <div
                    draggable={canDragToTimeline}
                    onDragStart={(e) => {
                      if (!canDragToTimeline) return
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData(
                        'application/x-quyu-idle-staff',
                        JSON.stringify({
                          name: person.name,
                          dept: person.dept,
                          deptLabel: person.deptLabel,
                          laneId: person.laneId,
                          selectedDate
                        })
                      )
                    }}
                    className={`flex items-center gap-2.5 rounded-[12px] bg-[var(--neutral-3)]/75 px-3 py-2.5 transition-all duration-150 hover:-translate-y-[1px] hover:bg-[var(--neutral-3)] hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.12)] dark:bg-[var(--neutral-5)]/70 dark:hover:bg-[var(--neutral-5)] dark:hover:shadow-[0_8px_18px_-6px_rgba(0,0,0,0.5)]${
                      canDragToTimeline
                        ? ' cursor-grab select-none active:cursor-grabbing active:scale-[0.985]'
                        : ''
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold ${
                        isPeixun
                          ? 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
                          : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      }`}
                    >
                      {person.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          {person.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                            isPeixun
                              ? 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
                              : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                          }`}
                        >
                          {person.deptLabel}
                        </span>
                        {person.groupLabel ? (
                          <span className="truncate text-[10.5px] text-[var(--ink-3)]">
                            {person.groupLabel}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {canAssignTeaching && learningTodayList.length > 0 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openTeachModal(person)
                        }}
                        className="shrink-0 rounded-full bg-[var(--min-lavender-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-lavender-ink)] transition-all duration-150 hover:bg-[var(--purple)] hover:text-white active:scale-95"
                      >
                        去教学
                      </button>
                    ) : (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-[var(--green)]"
                        title="当天空闲"
                        aria-label="当天空闲"
                      />
                    )}
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* 主管专属：安排空闲人员去当天在学门店教学 */}
      <AnimatePresence>
        {teachModal ? (
          <motion.div
            key="quyu-teach-backdrop"
            {...BACKDROP_VARIANTS}
            transition={BACKDROP_TRANSITION}
            className="pxg-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="安排门店教学"
            onClick={() => setTeachModal(null)}
          >
            <motion.div
              key="quyu-teach-card"
              {...MODAL_VARIANTS}
              transition={SPRING_PANEL}
              className="pxg-modal pxg-modal--tray"
              style={{ maxWidth: 460 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pxg-modal-head">
                <span className="pxg-modal-title">
                  安排门店教学 · {teachModal.person.name}
                </span>
                <div className="pxg-modal-head-right">
                  <span className="pxg-tray-status-pill">
                    {selectedDate}
                  </span>
                  <button
                    type="button"
                    className="pxg-bar-more"
                    onClick={() => setTeachModal(null)}
                    aria-label="关闭"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="pxg-modal-body">
                <div className="pxg-field">
                  <label htmlFor="quyu-teach-store">当天在学门店</label>
                  <SelectField
                    id="quyu-teach-store"
                    value={teachModal.peixunItemId}
                    placeholder="选择在学门店"
                    searchPlaceholder="搜索在学门店…"
                    options={learningTodayList.map((st) => ({
                      value: st.peixunItemId,
                      label: st.storeName,
                      hint: st.baseName
                    }))}
                    onChange={(next) =>
                      setTeachModal({ ...teachModal, peixunItemId: next })
                    }
                  />
                </div>

                {(() => {
                  const chosen = learningTodayList.find(
                    (it) => it.peixunItemId === teachModal.peixunItemId
                  )
                  const maxDays = chosen
                    ? Math.max(1, diffDaysISO(selectedDate, chosen.endDate) + 1)
                    : 3
                  const dayChoices = [1, 2, 3].filter((d) => d <= maxDays)
                  const safeDays = Math.min(teachModal.days, maxDays)
                  return (
                    <div className="pxg-field">
                      <label>教学天数</label>
                      <SegmentedControl
                        aria-label="教学天数"
                        layoutId="quyu-teach-days-pill"
                        variant="brand"
                        size="md"
                        value={safeDays}
                        options={dayChoices.map((d) => ({
                          value: d,
                          label: `${d}天`
                        }))}
                        onChange={(d) => setTeachModal({ ...teachModal, days: d })}
                      />
                    </div>
                  )
                })()}

                <div className="pxg-field">
                  <label htmlFor="quyu-teach-note">教学备注</label>
                  <textarea
                    id="quyu-teach-note"
                    rows={2}
                    placeholder="例如：协助出杯实操、标准动线带教…"
                    value={teachModal.note}
                    onChange={(e) =>
                      setTeachModal({ ...teachModal, note: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="pxg-modal-foot">
                <div className="pxg-modal-actions ml-auto">
                  <button
                    type="button"
                    className="pxg-tool-btn"
                    onClick={() => setTeachModal(null)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="pxg-tool-btn is-primary"
                    onClick={handleConfirmTeach}
                  >
                    确认安排
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </aside>
  )
}

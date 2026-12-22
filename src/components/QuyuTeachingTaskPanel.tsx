import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import Ico from '@/components/Ico'
import { PeixunWalletCardStack } from '@/components/PeixunWalletCardStack'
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
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { listDepartmentStaffAccounts, type QuyuRole } from '@/utils/auth'

export interface QuyuTeachingTaskPanelProps {
  allQuyuItems: PeixunGanttItem[]
  assignableLanes: PeixunTrainingStore[]
  effectiveRole?: QuyuRole
  searchQuery: string
  compactMode?: boolean
  onFocusDate: (isoDate: string) => void
}

export interface LearningDaySlot {
  date: string
  teachers: string[]
  isCovered: boolean
}

export interface LearningCoverageInfo {
  totalDays: number
  coveredDays: number
  uncoveredDates: string[]
  firstUncoveredDate: string | null
  needsTeacher: boolean
  teachers: string[]
  daySlots: LearningDaySlot[]
}

interface TeachingDraft {
  peixunItemId: string
  teacherKey: string
  startDate: string
  days: number
  note: string
}

interface AssignableTeacherOption {
  key: string
  name: string
  deptLabel: string
  laneId: string
  isPeixun: boolean
}

type TeachingScope = 'unassigned' | 'all'

function formatShortMMDD(iso: string): string {
  return iso.slice(5).replace('-', '/')
}

function getDayNumber(iso: string): number {
  return Number.parseInt(iso.slice(8, 10), 10)
}

function enumerateRangeDates(startIso: string, endIso: string): string[] {
  const result: string[] = []
  const span = Math.max(0, diffDaysISO(startIso, endIso))
  for (let i = 0; i <= span; i += 1) {
    result.push(addDaysISO(startIso, i))
  }
  return result
}

/**
 * 按天精确核算培训部学习排期的带教覆盖情况：
 * 一家门店学习 N 天，可能第 1 天 A 督导、第 2 天 B 督导；
 * 只要仍有任意一天未安排带教人（uncoveredDates.length > 0），就继续保留在「待派带教」里。
 */
export function computeLearningCoverage(
  peixunItem: PeixunGanttItem,
  quyuItems: PeixunGanttItem[],
  todayIso?: string
): LearningCoverageInfo {
  const allDates = enumerateRangeDates(peixunItem.startDate, peixunItem.endDate)
  const matchingTeachingItems = quyuItems.filter((q) => {
    if (q.taskKind !== 'teaching') return false
    const sameStore =
      (peixunItem.storeId && q.storeId === peixunItem.storeId) ||
      (peixunItem.storeName && q.storeName === peixunItem.storeName)
    if (!sameStore) return false
    return q.startDate <= peixunItem.endDate && peixunItem.startDate <= q.endDate
  })

  const allTeacherSet = new Set<string>()
  const daySlots: LearningDaySlot[] = allDates.map((date) => {
    const dayTeachers = new Set<string>()
    for (const q of matchingTeachingItems) {
      if (q.startDate <= date && date <= q.endDate) {
        for (const a of q.assignees ?? []) {
          const clean = a.trim()
          if (clean) {
            dayTeachers.add(clean)
            allTeacherSet.add(clean)
          }
        }
        if (dayTeachers.size === 0) {
          dayTeachers.add('已安排')
        }
      }
    }
    const list = Array.from(dayTeachers)
    return {
      date,
      teachers: list,
      isCovered: list.length > 0
    }
  })

  const uncoveredDates = daySlots.filter((s) => !s.isCovered).map((s) => s.date)
  const coveredDays = daySlots.length - uncoveredDates.length
  const firstUncoveredDate =
    (todayIso ? uncoveredDates.find((d) => d >= todayIso) : undefined) ??
    uncoveredDates[0] ??
    null

  return {
    totalDays: daySlots.length,
    coveredDays,
    uncoveredDates,
    firstUncoveredDate,
    needsTeacher: uncoveredDates.length > 0,
    teachers: Array.from(allTeacherSet),
    daySlots
  }
}

export function QuyuTeachingTaskPanel({
  allQuyuItems,
  assignableLanes,
  effectiveRole,
  searchQuery,
  compactMode = false,
  onFocusDate
}: QuyuTeachingTaskPanelProps) {
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const peixunItems = peixunScheduleStore.useItems()
  const peixunLanes = peixunScheduleStore.useLanes()

  const [scope, setScope] = useState<TeachingScope>('unassigned')
  const [draft, setDraft] = useState<TeachingDraft | null>(null)

  const canAssign = effectiveRole !== 'supervisor'

  /* 运营部督导 + 培训部一线讲师均可安排（谁有时间谁去） */
  const teacherOptions = useMemo<AssignableTeacherOption[]>(() => {
    const list: AssignableTeacherOption[] = assignableLanes.map((lane) => ({
      key: `quyu:${lane.id}`,
      name: lane.name,
      deptLabel: '运营中心',
      laneId: lane.id,
      isPeixun: false
    }))
    const fallbackLaneId = assignableLanes[0]?.id ?? 'sup-1'
    const existingNames = new Set(list.map((t) => t.name.trim()))
    for (const acc of listDepartmentStaffAccounts('peixun')) {
      const name = acc.displayName.trim()
      if (!name || existingNames.has(name)) continue
      existingNames.add(name)
      list.push({
        key: `peixun:${acc.username}`,
        name,
        deptLabel: '培训部',
        laneId: fallbackLaneId,
        isPeixun: true
      })
    }
    return list
  }, [assignableLanes])

  const learningRows = useMemo(() => {
    const laneMap = new Map(peixunLanes.map((l) => [l.id, l.name]))
    const q = searchQuery.trim().toLowerCase()

    return peixunItems
      .filter((it) => !it.completed && it.endDate >= todayIso)
      .map((it) => {
        const coverage = computeLearningCoverage(it, allQuyuItems, todayIso)
        return {
          item: it,
          storeName: it.storeName || it.title,
          baseName: laneMap.get(it.trainingStoreId) ?? '培训基地',
          coverage
        }
      })
      .filter((row) => {
        if (!q) return true
        return (
          row.storeName.toLowerCase().includes(q) ||
          row.baseName.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (a.coverage.needsTeacher !== b.coverage.needsTeacher) {
          return a.coverage.needsTeacher ? -1 : 1
        }
        return a.item.startDate.localeCompare(b.item.startDate)
      })
  }, [allQuyuItems, peixunItems, peixunLanes, searchQuery, todayIso])

  const needsTeacherCount = useMemo(
    () => learningRows.filter((r) => r.coverage.needsTeacher).length,
    [learningRows]
  )

  const visibleRows = useMemo(
    () =>
      scope === 'unassigned'
        ? learningRows.filter((r) => r.coverage.needsTeacher)
        : learningRows,
    [learningRows, scope]
  )

  const isTeacherBusyOnDate = (opt: AssignableTeacherOption, dateIso: string): boolean => {
    const busyInQuyu = allQuyuItems.some(
      (it) =>
        it.startDate <= dateIso &&
        dateIso <= it.endDate &&
        ((!opt.isPeixun && it.trainingStoreId === opt.laneId) ||
          Boolean(it.assignees?.some((a) => a.trim() === opt.name)))
    )
    if (busyInQuyu) return true
    if (opt.isPeixun) {
      return peixunItems.some(
        (it) =>
          it.startDate <= dateIso &&
          dateIso <= it.endDate &&
          Boolean(it.assignees?.some((a) => a.trim() === opt.name))
      )
    }
    return false
  }

  const openDraft = (row: (typeof learningRows)[number], preferredDate?: string) => {
    if (!canAssign) return
    const fallbackStart =
      row.item.startDate >= todayIso ? row.item.startDate : todayIso
    const startDate =
      preferredDate && preferredDate >= todayIso
        ? preferredDate
        : (row.coverage.firstUncoveredDate ?? fallbackStart)
    const firstFreeTeacher =
      teacherOptions.find((t) => !isTeacherBusyOnDate(t, startDate)) ??
      teacherOptions[0]
    setDraft({
      peixunItemId: row.item.id,
      teacherKey: firstFreeTeacher?.key ?? '',
      startDate,
      days: 1,
      note: ''
    })
  }

  const handleConfirm = (row: (typeof learningRows)[number]) => {
    if (!draft) return
    if (draft.startDate < todayIso) {
      toast('教学任务只可安排在今天及之后，不可排在过去日期', 'warning')
      return
    }
    const chosen = teacherOptions.find((t) => t.key === draft.teacherKey)
    if (!chosen) {
      toast('请选择带教人员', 'warning')
      return
    }
    const maxSpan = Math.max(1, diffDaysISO(draft.startDate, row.item.endDate) + 1)
    const finalDays = Math.max(1, Math.min(maxSpan, draft.days))
    const endDate = addDaysISO(draft.startDate, finalDays - 1)

    quyuSupervisorStore.addItem({
      storeId: row.item.storeId,
      storeName: row.storeName,
      trainingStoreId: chosen.laneId,
      title: `教学 · ${row.storeName}`,
      description:
        draft.note.trim() || `前往「${row.baseName}」指导门店学习`,
      startDate: draft.startDate,
      endDate,
      tone: 'violet',
      tags: ['教学'],
      assignees: [chosen.name],
      taskKind: 'teaching'
    })

    const supportTag = `带教:${chosen.name}`
    const prevTags = row.item.tags ?? []
    if (!prevTags.includes(supportTag)) {
      peixunScheduleStore.updateItem(row.item.id, {
        tags: [...prevTags, supportTag]
      })
    }

    toast(
      `已安排 ${chosen.name} 于 ${formatShortMMDD(draft.startDate)} 前往「${row.storeName}」带教（${finalDays}天）`,
      'success'
    )
    setDraft(null)
    onFocusDate(draft.startDate)
  }

  return (
    <>
      <div
        className="px-store-sort-bar"
        style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}
        role="group"
        aria-label="带教任务范围筛选"
      >
        <button
          type="button"
          className={`px-store-sort-btn${scope === 'unassigned' ? ' is-active' : ''}`}
          aria-pressed={scope === 'unassigned'}
          onClick={() => setScope('unassigned')}
        >
          {scope === 'unassigned' ? (
            <motion.span
              layoutId="quyu-teaching-scope-pill"
              className="px-store-sort-pill"
              transition={SPRING_PILL}
              aria-hidden="true"
            />
          ) : null}
          <span className="px-store-sort-label">
            待派带教 <b>{needsTeacherCount}</b>
          </span>
        </button>
        <button
          type="button"
          className={`px-store-sort-btn${scope === 'all' ? ' is-active' : ''}`}
          aria-pressed={scope === 'all'}
          onClick={() => setScope('all')}
        >
          {scope === 'all' ? (
            <motion.span
              layoutId="quyu-teaching-scope-pill"
              className="px-store-sort-pill"
              transition={SPRING_PILL}
              aria-hidden="true"
            />
          ) : null}
          <span className="px-store-sort-label">
            全部在学 <b>{learningRows.length}</b>
          </span>
        </button>
      </div>

      {visibleRows.length === 0 ? (
        <div className="px-store-empty">
          <strong>{scope === 'unassigned' ? '暂无待派带教门店' : '暂无在学门店'}</strong>
        </div>
      ) : compactMode ? (
        visibleRows.map((row) => {
          const { coverage } = row
          const isEditing = draft?.peixunItemId === row.item.id
          return (
            <div
              key={row.item.id}
              className={`px-store-card is-compact${coverage.needsTeacher ? ' is-unscheduled' : ' is-scheduled'}${isEditing ? ' is-selected' : ''}`}
              onClick={() => {
                if (canAssign) {
                  if (isEditing) setDraft(null)
                  else openDraft(row)
                }
              }}
            >
              <div className="px-store-card-top">
                <strong className="px-store-name">{row.storeName}</strong>
                <span className="px-store-count is-muted">
                  {coverage.needsTeacher
                    ? `缺 ${coverage.uncoveredDates.length}/${coverage.totalDays}天`
                    : `已排满`}
                </span>
              </div>
            </div>
          )
        })
      ) : (
        <PeixunWalletCardStack
          cards={visibleRows.map((row) => {
            const { coverage } = row
            const isEditing = draft?.peixunItemId === row.item.id
            const minDate = row.item.startDate >= todayIso ? row.item.startDate : todayIso
            const maxSpan = isEditing
              ? Math.max(1, diffDaysISO(draft.startDate, row.item.endDate) + 1)
              : 3
            const dayChoices = [1, 2, 3].filter((d) => d <= maxSpan)

            const draftEndDate =
              isEditing && draft
                ? addDaysISO(draft.startDate, Math.max(1, Math.min(maxSpan, draft.days)) - 1)
                : null

            return {
              id: row.item.id,
              name: row.storeName,
              metaRight: coverage.needsTeacher
                ? `缺${coverage.uncoveredDates.length}天`
                : '已排满',
              isScheduled: !coverage.needsTeacher,
              renderFront: () => (
                <div
                  className={`px-store-card !rounded-2xl !p-1.5${
                    coverage.needsTeacher ? ' is-unscheduled' : ' is-scheduled'
                  }${isEditing ? ' is-selected' : ''}`}
                  onClick={() => {
                    onFocusDate(coverage.firstUncoveredDate ?? minDate)
                  }}
                >
                  <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[var(--border-strong)] px-3.5 pt-3 pb-3 dark:border-white/18">
                    <div className="px-store-card-top">
                      <strong className="px-store-name text-[13.5px] font-semibold">
                        {row.storeName}
                      </strong>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums ${
                          coverage.needsTeacher
                            ? 'bg-[var(--brand-soft)] text-[var(--primary)]'
                            : 'bg-[var(--neutral-3)] text-[var(--ink-2)] dark:bg-[var(--neutral-4)]'
                        }`}
                      >
                        {coverage.needsTeacher
                          ? `缺 ${coverage.uncoveredDates.length}/${coverage.totalDays}天`
                          : `已排满 ${coverage.totalDays}天`}
                      </span>
                    </div>

                    <div className="px-store-meta -mt-1.5 text-[11px]">
                      {[
                        row.baseName,
                        `${formatShortMMDD(row.item.startDate)}–${formatShortMMDD(row.item.endDate)}`
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>

                    {/* 逐日带教覆盖格：点任意未排日期直接给那天派人 */}
                    <div className="flex flex-wrap gap-1">
                      {coverage.daySlots.map((slot) => {
                        const inDraftRange =
                          isEditing &&
                          draft &&
                          draftEndDate !== null &&
                          slot.date >= draft.startDate &&
                          slot.date <= draftEndDate
                        return (
                          <button
                            key={slot.date}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (canAssign && slot.date >= todayIso) {
                                openDraft(row, slot.date)
                              } else {
                                onFocusDate(slot.date)
                              }
                            }}
                            title={
                              slot.isCovered
                                ? `${slot.date} 已安排：${slot.teachers.join('、')}`
                                : `${slot.date} 待安排带教（点击派人）`
                            }
                            className={`grid h-[22px] min-w-[24px] place-items-center rounded-[6px] px-1 font-mono text-[10.5px] font-semibold tabular-nums transition active:scale-95 ${
                              slot.isCovered
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                : 'bg-[var(--brand-soft)] text-[var(--primary)] hover:bg-[var(--primary)]/20'
                            }${inDraftRange ? ' ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--surface)]' : ''}`}
                          >
                            {getDayNumber(slot.date)}
                          </button>
                        )
                      })}
                    </div>

                    {canAssign ? (
                      <div className="px-store-actions !mt-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="px-store-edit-btn w-full justify-center"
                          onClick={() => {
                            if (isEditing) setDraft(null)
                            else openDraft(row)
                          }}
                        >
                          <Ico name="calendar" size={11} />
                          <span>
                            {isEditing
                              ? '收起'
                              : coverage.needsTeacher
                                ? '安排带教'
                                : '追加带教'}
                          </span>
                        </button>
                      </div>
                    ) : null}

                    {isEditing && draft ? (
                      <div
                        className="px-store-editor !mt-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="px-inline-field">
                          <label>带教人员</label>
                          <SelectField
                            value={draft.teacherKey}
                            placeholder="选择督导或培训部人员"
                            searchPlaceholder="搜索姓名…"
                            options={teacherOptions
                              .map((opt) => {
                                const busy = isTeacherBusyOnDate(opt, draft.startDate)
                                return {
                                  value: opt.key,
                                  label: opt.name,
                                  hint: `${opt.deptLabel} · ${busy ? '当日有排期' : '当日空闲'}`,
                                  busy
                                }
                              })
                              .sort((a, b) => Number(a.busy) - Number(b.busy))
                              .map(({ value, label, hint }) => ({ value, label, hint }))}
                            onChange={(next) => setDraft({ ...draft, teacherKey: next })}
                          />
                        </div>

                        <div className="px-inline-field">
                          <label>带教开始日期</label>
                          <HandoverDatePicker
                            value={draft.startDate}
                            format="iso"
                            size="sm"
                            minDate={minDate}
                            allowClear={false}
                            placeholder="选择带教日期"
                            onChange={(next) => {
                              if (!next) return
                              const clamped =
                                next > row.item.endDate ? row.item.endDate : next
                              setDraft({ ...draft, startDate: clamped })
                            }}
                          />
                        </div>

                        <div className="px-inline-field">
                          <label>带教天数</label>
                          <div className="flex gap-1.5">
                            {dayChoices.map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => setDraft({ ...draft, days: d })}
                                className={`flex-1 rounded-[8px] py-1 text-[11.5px] font-semibold transition ${
                                  Math.min(draft.days, maxSpan) === d
                                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                    : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {d}天
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="px-inline-field">
                          <label>带教备注</label>
                          <input
                            type="text"
                            placeholder="例如：出杯实操、动线带教…"
                            value={draft.note}
                            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                          />
                        </div>

                        <div className="px-inline-foot">
                          <span />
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
                              onClick={() => handleConfirm(row)}
                            >
                              确认派单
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
}

import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import { HandoverDatePicker } from '@/components/HandoverPickers'
import { SelectField } from '@/components/ui/SelectField'
import {
  assignSpecialTaskSchedule,
  cancelSpecialPatrolTask,
  usePatrolRectifyTasks,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import { usePatrolAccessScope } from '@/data/patrol-reports'
import {
  formatDateISO,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import { toast } from '@/lib/toast'
import { getSession, type QuyuRole } from '@/utils/auth'

export interface QuyuSpecialTaskPanelProps {
  allItems: PeixunGanttItem[]
  assignableLanes: PeixunTrainingStore[]
  allLanes: PeixunTrainingStore[]
  selfLaneId?: string
  effectiveRole?: QuyuRole
  searchQuery: string
  compactMode?: boolean
  onFocusDate: (isoDate: string) => void
  scheduleStore: GanttScheduleStore
}

interface SpecialDraft {
  taskId: string
  laneId: string
  date: string
}

export function QuyuSpecialTaskPanel({
  allItems,
  assignableLanes,
  allLanes,
  selfLaneId,
  effectiveRole = 'supervisor',
  searchQuery,
  compactMode = false,
  onFocusDate,
  scheduleStore
}: QuyuSpecialTaskPanelProps) {
  const rectifyTasks = usePatrolRectifyTasks()
  const [draft, setDraft] = useState<SpecialDraft | null>(null)
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])
  const session = getSession()
  const operatorName = session?.displayName || session?.username || '合规稽核'

  const canAssignOthers = effectiveRole === 'gm' || effectiveRole === 'regional_manager'

  const laneById = useMemo(
    () => new Map(allLanes.map((l) => [l.id, l])),
    [allLanes]
  )

  /* 已排到甘特图上的专项任务不再显示在「专项任务」卡里 */
  const scheduledRectifyIds = useMemo(() => {
    const ids = new Set<string>()
    for (const it of allItems) {
      if (it.taskKind === 'special' && it.rectifyTaskId) {
        ids.add(it.rectifyTaskId)
      }
    }
    return ids
  }, [allItems])

  const scheduledGanttIds = useMemo(() => {
    const ids = new Set<string>()
    for (const it of allItems) {
      if (it.taskKind === 'special') ids.add(it.id)
    }
    return ids
  }, [allItems])

  const patrolScope = usePatrolAccessScope()
  const pendingTasks = useMemo<PatrolRectifyTask[]>(() => {
    const q = searchQuery.trim().toLowerCase()
    const myLaneNames = new Set(assignableLanes.map((l) => l.name.trim()))
    return rectifyTasks.filter((task) => {
      if (task.status !== 'escalated_special') return false
      if (scheduledRectifyIds.has(task.id)) return false
      if (task.specialGanttItemId && scheduledGanttIds.has(task.specialGanttItemId)) {
        return false
      }
      if (patrolScope.level !== 'all') {
        const assignedToVisibleLane = Boolean(
          task.specialAssignedSupervisorName &&
            myLaneNames.has(task.specialAssignedSupervisorName.trim())
        )
        const inScope = patrolScope.matchesStoreName(
          task.storeName,
          task.inspectorName,
          task.storeId,
          task.region,
          task.inspectorUsername
        )
        if (!assignedToVisibleLane && !inScope) return false
      }
      if (!q) return true
      const hay = [task.storeName, task.region, task.inspectorName, ...task.issues]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rectifyTasks, scheduledRectifyIds, scheduledGanttIds, searchQuery, patrolScope, assignableLanes])

  const openEditor = (task: PatrolRectifyTask) => {
    if (draft?.taskId === task.id) {
      setDraft(null)
      return
    }
    const defaultLaneId = canAssignOthers
      ? selfLaneId && assignableLanes.some((l) => l.id === selfLaneId)
        ? selfLaneId
        : (assignableLanes[0]?.id ?? '')
      : (selfLaneId ?? '')
    setDraft({
      taskId: task.id,
      laneId: defaultLaneId,
      date: todayIso
    })
  }

  const handleSave = (task: PatrolRectifyTask) => {
    if (!draft || draft.taskId !== task.id) return
    const targetLaneId = canAssignOthers ? draft.laneId : (selfLaneId ?? '')
    if (!targetLaneId) {
      toast(
        canAssignOthers
          ? '请先选择要分配的督导'
          : '当前账号未匹配到本人泳道，请联系管理员配置',
        'warning'
      )
      return
    }
    const date = draft.date || todayIso
    if (date < todayIso) {
      toast('专项巡检只可安排在今天及之后', 'warning')
      return
    }
    const lane = laneById.get(targetLaneId)
    const supervisorName = lane?.name || '督导'
    const saved = scheduleStore.upsertStoreSchedule({
      storeId: task.storeId || task.storeName,
      storeName: task.storeName,
      trainingStoreId: targetLaneId,
      startDate: date,
      endDate: date,
      title: `专项 · ${task.storeName}`,
      description: task.issues.slice(0, 3).join('；') || '超期未整改专项巡检',
      tone: 'coral',
      tags: ['专项巡检'],
      assignees: [supervisorName.slice(0, 2)],
      taskKind: 'special',
      rectifyTaskId: task.id,
      reportId: task.reportId
    })
    assignSpecialTaskSchedule(task.id, {
      laneId: targetLaneId,
      supervisorName,
      date,
      ganttItemId: saved.id
    })
    setDraft(null)
    onFocusDate(date)
    toast(`已将「${task.storeName}」专项巡检分配给 ${supervisorName}（${date}）`, 'success')
  }

  if (pendingTasks.length === 0) {
    return (
      <div className="quyu-special-empty">
        <Ico name="shield" size={20} className="quyu-special-empty-ico" />
        <p className="quyu-special-empty-title">暂无专项巡检门店</p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {pendingTasks.map((task) => {
        const isEditing = draft?.taskId === task.id
        const previewIssues = task.issues.slice(0, compactMode ? 1 : 2)
        return (
          <div
            key={task.id}
            draggable={!isEditing}
            onDragStart={(e) => {
              setDraggingTaskId(task.id)
              e.dataTransfer.effectAllowed = 'copy'
              e.dataTransfer.setData(
                'application/x-bonbon-store',
                JSON.stringify({
                  storeId: task.storeId || task.storeName,
                  storeName: task.storeName,
                  spanDays: 1,
                  taskKind: 'special',
                  rectifyTaskId: task.id,
                  reportId: task.reportId,
                  description: task.issues.slice(0, 3).join('；') || '超期未整改专项巡检'
                })
              )
            }}
            onDragEnd={() => setDraggingTaskId(null)}
            className={`rounded-2xl bg-[var(--neutral-1)] p-3 transition dark:bg-white/[0.04] ${
              draggingTaskId === task.id ? 'opacity-60' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      task.isManualSpecial
                        ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                        : 'bg-rose-500/14 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                    }`}
                  >
                    {task.isManualSpecial ? '稽核专项' : '超期专项'}
                  </span>
                  <span className="truncate text-[13.5px] font-bold text-[var(--min-ink)]">
                    {task.storeName}
                  </span>
                </div>
                {task.region ? (
                  <p className="mt-1 truncate text-[11px] text-[var(--min-ink-3)]">
                    {task.region}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {patrolScope.canAuditCompliance ? (
                  confirmCancelId === task.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const res = cancelSpecialPatrolTask(task.id, operatorName)
                          setConfirmCancelId(null)
                          if (res) {
                            toast(
                              res === 'deleted'
                                ? `已删除「${task.storeName}」专项巡检`
                                : `已取消「${task.storeName}」专项指派`,
                              'info'
                            )
                          }
                        }}
                        className="cursor-pointer rounded-lg bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white active:scale-95"
                      >
                        确认
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(null)}
                        className="cursor-pointer rounded-lg bg-[var(--neutral-3)] px-2 py-1 text-[11px] font-medium text-[var(--min-ink-2)]"
                      >
                        返回
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      aria-label={task.isManualSpecial ? '删除专项' : '取消专项'}
                      title={task.isManualSpecial ? '删除专项' : '取消专项'}
                      onClick={() => setConfirmCancelId(task.id)}
                      className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-[var(--min-ink-3)] transition hover:bg-rose-500/12 hover:text-rose-500 active:scale-95"
                    >
                      <Ico name="trash" size={13} />
                    </button>
                  )
                ) : null}
                <button
                  type="button"
                  onClick={() => openEditor(task)}
                  className="cursor-pointer rounded-xl bg-[var(--primary)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--primary-foreground)] transition active:scale-95"
                >
                  {isEditing ? '收起' : '排班'}
                </button>
              </div>
            </div>

            {previewIssues.length > 0 ? (
              <div className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-[var(--min-ink-2)]">
                {previewIssues.map((line, i) => (
                  <p key={i} className="line-clamp-1">
                    {i + 1}. {line}
                  </p>
                ))}
                {task.issues.length > previewIssues.length ? (
                  <p className="text-[11px] text-[var(--min-ink-3)]">
                    等共 {task.issues.length} 项{task.isManualSpecial ? '专项重点' : '未整改问题'}
                  </p>
                ) : null}
              </div>
            ) : null}

            {isEditing && draft ? (
              <div className="mt-2.5 space-y-2 border-t border-[var(--line-soft)] pt-2.5">
                {canAssignOthers ? (
                  <SelectField
                    aria-label="选择督导"
                    value={draft.laneId}
                    onChange={(v) => setDraft({ ...draft, laneId: v })}
                    placeholder="选择执行督导"
                    options={assignableLanes.map((l) => ({
                      value: l.id,
                      label: l.name
                    }))}
                  />
                ) : null}
                <HandoverDatePicker
                  value={draft.date}
                  onChange={(v) => setDraft({ ...draft, date: v })}
                  placeholder="选择专项日期"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="cursor-pointer rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--min-ink-2)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(task)}
                    className="cursor-pointer rounded-xl bg-[var(--primary)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--primary-foreground)] active:scale-95"
                  >
                    确认排入甘特图
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

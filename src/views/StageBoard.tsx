import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Ico from '@/components/Ico'
import { departmentOfParam, routeStageKeyOf, stageOfParam, stages } from '@/data/org'
import { getAllTaskRecords, type TaskRecord } from '@/data/task-records'
import { childTasksOf, taskTriggerLabels, tasksOf, triggerTypeOf } from '@/data/tasks'
import { canAccessTask, isAdminOnlyTask } from '@/utils/auth'
import type { StandardTask } from '@/types/domain'

type StageFilter = 'all' | 'pending' | 'done'

function StageTaskRow({
  task,
  record,
  expanded,
  onToggleExpand,
  onOpen,
  isChild = false
}: {
  task: StandardTask
  record?: TaskRecord
  expanded: boolean
  onToggleExpand: () => void
  onOpen: () => void
  isChild?: boolean
}) {
  const locked = !canAccessTask(task.id, task.dept)
  const effectiveRecord = locked ? undefined : record
  const status = effectiveRecord?.status ?? 'todo'
  const trigger = triggerTypeOf(task)
  const hasSop = !locked && Boolean(task.action || task.deliverable || task.trigger || task.iface)

  return (
    <div className={isChild ? 'border-t border-[var(--line-soft)]' : ''}>
      <div
        className={`group flex flex-col gap-3 px-4 py-4 transition-colors sm:flex-row sm:flex-nowrap sm:items-center sm:gap-3.5 sm:px-5 ${
          locked ? 'stage-row-locked' : 'hover:bg-[var(--min-pod-soft)]'
        }`}
      >
        <button
          type="button"
          disabled={locked}
          onClick={() => {
            if (locked) return
            onOpen()
          }}
          className={`flex w-full min-w-0 flex-1 items-center gap-3.5 text-left${
            locked ? ' cursor-not-allowed' : ''
          }`}
        >
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-[10.5px] font-bold transition-colors ${
              locked
                ? 'bg-[var(--locked-badge)] text-[var(--locked-ink)]'
                : status === 'done'
                  ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                  : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-2)] group-hover:bg-[var(--min-black)] group-hover:text-[var(--min-black-ink)]'
            }`}
          >
            {task.code}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[13.5px] font-semibold ${
                  locked ? 'text-[var(--locked-ink)]' : 'text-[var(--min-ink)]'
                }`}
              >
                {task.name}
              </span>
              {locked ? (
                <span className="min-locked-pill">
                  <Ico name="lock" size={11} />
                  <span>{isAdminOnlyTask(task.id) ? '仅管理员' : '无权限 · 已置灰'}</span>
                </span>
              ) : (
                <>
                  {task.partner && task.partner !== '—' ? (
                    <span className="rounded-full bg-[var(--min-pod-soft)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--min-ink-2)]">
                      协同 · {task.partner}
                    </span>
                  ) : null}
                  {trigger ? (
                    <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--min-blue-ink)]">
                      {taskTriggerLabels[trigger]}
                    </span>
                  ) : null}
                </>
              )}
            </span>
            {!locked && task.action ? (
              <span className="mt-1 block line-clamp-1 text-[11.5px] text-[var(--min-ink-3)]">
                {task.action}
              </span>
            ) : locked ? (
              <span className="mt-1 block line-clamp-1 text-[11.5px] text-[var(--locked-sub)]">
                {isAdminOnlyTask(task.id)
                  ? '该节点仅管理员可操作，普通员工不可进入'
                  : '当前账号未被分配该节点权限，已置灰不可进入'}
              </span>
            ) : null}
          </span>
        </button>

        <div className="flex flex-wrap items-center justify-end gap-2.5 sm:shrink-0 sm:flex-nowrap sm:pl-0">
          {hasSop ? (
            <button
              type="button"
              onClick={onToggleExpand}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                expanded
                  ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                  : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              {expanded ? '收起规范' : '规范'}
            </button>
          ) : null}
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (locked) return
              onOpen()
            }}
            className={
              locked
                ? 'cursor-not-allowed rounded-full bg-[var(--locked-badge)] px-3.5 py-1 text-[11.5px] font-semibold text-[var(--locked-ink)]'
                : 'rounded-full bg-[var(--min-black)] px-3.5 py-1 text-[11.5px] font-semibold text-[var(--min-black-ink)] transition-opacity hover:opacity-88'
            }
          >
            {locked ? '无权限' : effectiveRecord ? '查看' : '填报 →'}
          </button>
        </div>
      </div>

      {expanded && hasSop ? (
        <div className="mx-5 mb-4 rounded-2xl bg-[var(--min-pod-soft)] p-4">
          <div className="grid gap-3 text-[12px] md:grid-cols-2">
            {task.action ? (
              <div>
                <div className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">执行动作</div>
                <div className="mt-0.5 leading-relaxed text-[var(--min-ink)]">{task.action}</div>
              </div>
            ) : null}
            {task.deliverable ? (
              <div>
                <div className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">交付物要求</div>
                <div className="mt-0.5 leading-relaxed text-[var(--min-ink)]">{task.deliverable}</div>
              </div>
            ) : null}
            {task.trigger ? (
              <div>
                <div className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">触发与流转规则</div>
                <div className="mt-0.5 leading-relaxed text-[var(--min-ink)]">{task.trigger}</div>
              </div>
            ) : null}
            {task.iface && task.iface !== '—' ? (
              <div>
                <div className="text-[10.5px] font-semibold text-[var(--min-ink-3)]">交接界面</div>
                <div className="mt-0.5 leading-relaxed text-[var(--min-ink)]">{task.iface}</div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function StageBoard() {
  const { dept: deptParam, stage: stageParam } = useParams()
  const navigate = useNavigate()
  const dept = departmentOfParam(deptParam)
  const stage = stageOfParam(stageParam)

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<StageFilter>('all')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const list = useMemo(() => (stage ? tasksOf(dept.key, stage.key) : []), [dept.key, stage])
  const topTasks = useMemo(() => list.filter((task) => !task.parent), [list])
  const allRecords = useMemo(() => getAllTaskRecords(), [dept.key, stage?.key])
  const doneCount = list.filter((t) => allRecords[t.id]?.status === 'done').length
  const pendingCount = list.length - doneCount
  const pct = list.length ? Math.round((doneCount / list.length) * 100) : 0

  const stageIdx = stage ? stages.findIndex((s) => s.key === stage.key) : -1
  const prevStage = stageIdx > 0 ? stages[stageIdx - 1] : null
  const nextStage = stageIdx >= 0 && stageIdx < stages.length - 1 ? stages[stageIdx + 1] : null

  const normalizedQuery = query.trim().toLowerCase()

  const visibleGroups = useMemo(() => {
    const matches = (task: StandardTask): boolean => {
      const status = allRecords[task.id]?.status ?? 'todo'
      if (filter === 'done' && status !== 'done') return false
      if (filter === 'pending' && status === 'done') return false
      if (!normalizedQuery) return true
      return (
        task.name.toLowerCase().includes(normalizedQuery) ||
        task.code.toLowerCase().includes(normalizedQuery) ||
        (task.action ?? '').toLowerCase().includes(normalizedQuery) ||
        (task.partner ?? '').toLowerCase().includes(normalizedQuery)
      )
    }
    return topTasks
      .map((parent) => {
        const allChildren = childTasksOf(parent)
        const matchedChildren = allChildren.filter(matches)
        const parentMatches = matches(parent)
        if (!parentMatches && matchedChildren.length === 0) return null
        return {
          parent,
          children: normalizedQuery || filter !== 'all' ? matchedChildren : allChildren
        }
      })
      .filter((g): g is { parent: StandardTask; children: StandardTask[] } => g !== null)
  }, [topTasks, allRecords, normalizedQuery, filter])

  function openTask(task: StandardTask): void {
    if (!stage) return
    navigate(`/dept/${dept.key}/stage/${stage.key}/task/${encodeURIComponent(task.code)}`)
  }

  return (
    <div className="space-y-5">
      <header className="min-frosted-card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {stage ? (
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--min-black)] font-mono text-[14px] font-bold text-[var(--min-black-ink)] shadow-sm">
                {stage.no}
              </span>
            ) : null}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[var(--min-ink)]">
                  {stage ? stage.name : '阶段看板'}
                </h1>
                <span className="rounded-full bg-[var(--min-pod)] px-3 py-0.5 text-[11px] font-semibold text-[var(--min-ink-2)]">
                  {dept.name}
                </span>
              </div>
              <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
                {stage ? `${stage.hint} · 共 ${list.length} 项标准任务` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {prevStage ? (
              <button
                type="button"
                className="min-circle-btn"
                aria-label={`上一阶段：${prevStage.no} ${prevStage.name}`}
                title={`上一阶段：${prevStage.no} ${prevStage.name}`}
                onClick={() => navigate(`/dept/${dept.key}/stage/${prevStage.key}`)}
              >
                ‹
              </button>
            ) : null}
            {nextStage ? (
              <button
                type="button"
                className="min-circle-btn"
                aria-label={`下一阶段：${nextStage.no} ${nextStage.name}`}
                title={`下一阶段：${nextStage.no} ${nextStage.name}`}
                onClick={() => navigate(`/dept/${dept.key}/stage/${nextStage.key}`)}
              >
                ›
              </button>
            ) : null}
            <button
              type="button"
              className="min-pill-btn"
              onClick={() => navigate(stage ? `/dept/${dept.key}?stage=${routeStageKeyOf(dept.key, stage.key)}` : `/dept/${dept.key}`)}
            >
              返回部门
            </button>
          </div>
        </div>

        {list.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <span className="rounded-full bg-[var(--min-pod)] px-3 py-1 text-[11.5px] font-bold tabular-nums text-[var(--min-ink)]">
              已完成 {doneCount} / {list.length} · {pct}%
            </span>
            <div className="h-2 min-w-[180px] flex-1 overflow-hidden rounded-full bg-[var(--min-pod)]">
              <div
                className="h-full rounded-full bg-[var(--min-blue)] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        ) : null}
      </header>

      {list.length === 0 ? (
        <div className="min-frosted-card p-12 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--min-pod)] text-[var(--min-ink-2)]">
            <Ico name="inbox" size={20} />
          </div>
          <h2 className="mt-3 text-[16px] font-bold text-[var(--min-ink)]">
            {stage ? `${stage.no} ${stage.name}` : '阶段看板'} · 暂无标准任务
          </h2>
          <p className="mx-auto mt-1.5 max-w-[440px] text-[12.5px] text-[var(--min-ink-2)]">
            {dept.name} 在当前阶段未配置标准任务，可在上方悬浮胶囊轴切换至其他有效阶段。
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            <button
              type="button"
              className="min-pill-btn is-primary"
              onClick={() => navigate(stage ? `/dept/${dept.key}?stage=${routeStageKeyOf(dept.key, stage.key)}` : `/dept/${dept.key}`)}
            >
              返回部门工作台
            </button>
          </div>
        </div>
      ) : (
        <section className="min-frosted-card p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-[8px] bg-[var(--min-pod)] p-1">
              {(
                [
                  { key: 'all', label: '全部', count: list.length },
                  { key: 'pending', label: '待完成', count: pendingCount },
                  { key: 'done', label: '已完成', count: doneCount }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-full px-3.5 py-1 text-[11.5px] font-semibold transition-all ${
                    filter === tab.key
                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  {tab.label} <span className="opacity-70">{tab.count}</span>
                </button>
              ))}
            </div>

            <div className="min-search-pill">
              <Ico name="search" size={14} className="min-search-ico" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选任务名或编码…"
              />
              {query ? (
                <button
                  type="button"
                  className="min-search-clear"
                  onClick={() => setQuery('')}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>

          {visibleGroups.length === 0 ? (
            <div className="min-pod p-10 text-center">
              <p className="text-[13px] font-semibold text-[var(--min-ink)]">没有匹配的任务</p>
              <button
                type="button"
                className="min-pill-btn mt-3"
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                }}
              >
                清除筛选
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {visibleGroups.map(({ parent, children }) => (
                <article key={parent.id} className="min-pod overflow-hidden">
                  <StageTaskRow
                    task={parent}
                    record={allRecords[parent.id]}
                    expanded={Boolean(expandedIds[parent.id])}
                    onToggleExpand={() =>
                      setExpandedIds((prev) => ({ ...prev, [parent.id]: !prev[parent.id] }))
                    }
                    onOpen={() => openTask(parent)}
                  />
                  {children.length > 0 ? (
                    <div className="border-t border-[var(--line-soft)] bg-[var(--min-pod-soft)]/55 pl-4 sm:pl-6">
                      {children.map((child) => (
                        <StageTaskRow
                          key={child.id}
                          task={child}
                          record={allRecords[child.id]}
                          expanded={Boolean(expandedIds[child.id])}
                          onToggleExpand={() =>
                            setExpandedIds((prev) => ({ ...prev, [child.id]: !prev[child.id] }))
                          }
                          onOpen={() => openTask(child)}
                          isChild
                        />
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

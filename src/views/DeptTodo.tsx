import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Ico from '@/components/Ico'
import { departmentOfParam, displayStageOf, formatStageLabel, stages } from '@/data/org'
import { getAllTaskRecords } from '@/data/task-records'
import { taskTriggerLabels, tasksOfDepartment, triggerTypeOf } from '@/data/tasks'
import { canAccessTask } from '@/utils/auth'
import type { StageKey, TaskStatus } from '@/types/domain'

type TodoTab = 'todo' | 'active' | 'done' | 'all'

export default function DeptTodo() {
  const { dept: deptParam } = useParams()
  const navigate = useNavigate()
  const dept = departmentOfParam(deptParam)

  const [tab, setTab] = useState<TodoTab>('todo')
  const [stageFilter, setStageFilter] = useState<'all' | StageKey>('all')
  const [query, setQuery] = useState('')

  const records = useMemo(() => getAllTaskRecords(), [])
  const deptTasks = useMemo(() => tasksOfDepartment(dept.key), [dept.key])
  const deptStageList = useMemo(() => {
    const keys = new Set(deptTasks.map((t) => t.stage))
    return stages.filter((s) => keys.has(s.key))
  }, [deptTasks])

  const statusOf = (id: string): TaskStatus => records[id]?.status ?? 'todo'

  const counts = useMemo(() => {
    let todo = 0
    let active = 0
    let done = 0
    for (const t of deptTasks) {
      const s = statusOf(t.id)
      if (s === 'done') done += 1
      else if (s === 'todo') todo += 1
      else active += 1
    }
    const pct = deptTasks.length ? Math.round((done / deptTasks.length) * 100) : 0
    return { todo, active, done, total: deptTasks.length, pct }
  }, [deptTasks, records])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return deptTasks.filter((t) => {
      const s = statusOf(t.id)
      if (tab === 'todo' && s !== 'todo') return false
      if (tab === 'active' && (s === 'todo' || s === 'done')) return false
      if (tab === 'done' && s !== 'done') return false
      if (stageFilter !== 'all' && t.stage !== stageFilter) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.partner ?? '').toLowerCase().includes(q)
      )
    })
  }, [deptTasks, records, tab, stageFilter, query])

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            我的待办
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
            {dept.name} · 已授权{' '}
            {deptTasks.filter((t) => canAccessTask(t.id, dept.key)).length} / {counts.total}{' '}
            项标准任务 · 当前完成率 {counts.pct}%
          </p>
        </div>

        <button
          type="button"
          className="min-pill-btn"
          onClick={() => navigate(`/dept/${dept.key}`)}
        >
          返回部门工作台
        </button>
      </header>

      <section className="min-frosted-card p-6">
        <div className="grid gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setTab('todo')}
            className={`min-pod flex items-center justify-between p-5 text-left transition-all ${
              tab === 'todo' ? 'ring-2 ring-[var(--min-black)]' : 'min-pod-hover'
            }`}
          >
            <div>
              <span className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">待办理任务</span>
              <div className="mt-1.5 text-[28px] font-bold tabular-nums text-[var(--min-ink)]">
                {counts.todo}
              </div>
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--min-coral-soft)] text-[12px] font-bold text-[var(--min-coral-ink)]">
              待办
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('active')}
            className={`min-pod flex items-center justify-between p-5 text-left transition-all ${
              tab === 'active' ? 'ring-2 ring-[var(--min-black)]' : 'min-pod-hover'
            }`}
          >
            <div>
              <span className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">进行与待审核</span>
              <div className="mt-1.5 text-[28px] font-bold tabular-nums text-[var(--min-ink)]">
                {counts.active}
              </div>
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--min-blue-soft)] text-[12px] font-bold text-[var(--min-blue-ink)]">
              推进
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('done')}
            className={`min-pod flex items-center justify-between p-5 text-left transition-all ${
              tab === 'done' ? 'ring-2 ring-[var(--min-black)]' : 'min-pod-hover'
            }`}
          >
            <div>
              <span className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">已完成归档</span>
              <div className="mt-1.5 text-[28px] font-bold tabular-nums text-[var(--min-ink)]">
                {counts.done}
              </div>
            </div>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--min-mint-soft)] text-[12px] font-bold text-[var(--min-mint-ink)]">
              {counts.pct}%
            </span>
          </button>
        </div>
      </section>

      <section className="min-frosted-card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-[8px] bg-[var(--min-pod)] p-1">
            {(
              [
                { key: 'todo', label: '待办理', count: counts.todo },
                { key: 'active', label: '推进中', count: counts.active },
                { key: 'done', label: '已完成', count: counts.done },
                { key: 'all', label: '全部', count: counts.total }
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`rounded-[6px] px-3.5 py-1 text-[11.5px] font-semibold transition-all ${
                  tab === item.key
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                {item.label} <span className="opacity-70">{item.count}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as 'all' | StageKey)}
              aria-label="按阶段筛选"
              className="h-9 rounded-[6px] border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3.5 text-[12px] font-medium text-[var(--min-ink)] outline-none"
            >
              <option value="all">全部阶段 ({deptStageList.length})</option>
              {deptStageList.map((st) => {
                const sd = displayStageOf(dept.key, st.key)
                return (
                  <option key={st.key} value={st.key}>
                    {formatStageLabel(sd)}
                  </option>
                )
              })}
            </select>

            <div className="min-search-pill">
              <Ico name="search" size={14} className="min-search-ico" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索待办任务…"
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
        </div>

        {filtered.length === 0 ? (
          <div className="min-pod p-12 text-center">
            <p className="text-[14px] font-semibold text-[var(--min-ink)]">当前队列已清空</p>
            <p className="mt-1 text-[12px] text-[var(--min-ink-3)]">
              可切换其他状态页签查看全部任务
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((task) => {
              const st = displayStageOf(dept.key, task.stage)
              const locked = !canAccessTask(task.id, dept.key)
              const status = locked ? 'todo' : statusOf(task.id)
              const trigger = triggerTypeOf(task)
              return (
                <div
                  key={task.id}
                  className={`min-pod flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 ${
                    locked ? 'stage-row-locked' : 'min-pod-hover'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/dept/${dept.key}/stage/${task.stage}/task/${encodeURIComponent(task.code)}`
                      )
                    }
                    className="flex w-full min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-[10.5px] font-bold ${
                        locked
                          ? 'bg-[var(--locked-badge)] text-[var(--locked-ink)]'
                          : 'bg-[var(--min-pod-soft)] text-[var(--min-ink-2)]'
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
                        <span className="rounded-full bg-[var(--min-pod-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-2)]">
                          {formatStageLabel(st)}
                        </span>
                        {locked ? (
                          <span className="min-locked-pill">
                            <Ico name="lock" size={11} />
                            <span>无权限 · 已置灰</span>
                          </span>
                        ) : trigger ? (
                          <span className="text-[11px] text-[var(--min-ink-3)]">
                            {taskTriggerLabels[trigger]}
                          </span>
                        ) : null}
                      </span>
                      {!locked && task.action ? (
                        <span className="mt-0.5 block line-clamp-1 text-[11.5px] text-[var(--min-ink-3)]">
                          {task.action}
                        </span>
                      ) : locked ? (
                        <span className="mt-0.5 block line-clamp-1 text-[11.5px] text-[var(--locked-sub)]">
                          当前账号未被分配该节点权限
                        </span>
                      ) : null}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center justify-end gap-3 sm:shrink-0 sm:flex-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/dept/${dept.key}/stage/${task.stage}/task/${encodeURIComponent(task.code)}`
                        )
                      }
                      className={`min-pill-btn ${
                        locked
                          ? 'bg-[var(--locked-badge)] text-[var(--locked-ink)]'
                          : status === 'done'
                            ? ''
                            : 'is-primary'
                      }`}
                    >
                      {locked ? '已锁定' : status === 'done' ? '查看档案' : '去办理 →'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { Card, type CardAccent } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import {
  CARD_LAYOUT_TRANSITION,
  SPRING_PILL,
  cardGridVariants,
  cardItemVariants
} from '@/lib/motion'
import {
  departmentByKey,
  departments,
  processes,
  stageByKey,
  stages
} from '@/data/org'
import { getAllTaskRecords } from '@/data/task-records'
import { standardTasks, tasksOf, tasksOfDepartment } from '@/data/tasks'
import type { StageKey, TaskStatus } from '@/types/domain'

type ViewMode = 'departments' | 'pipeline'

export default function OverviewView() {
  const navigate = useNavigate()
  const [viewMode, setViewMode] = useState<ViewMode>('departments')
  const [selectedStage, setSelectedStage] = useState<StageKey | null>(null)
  const [deptQuery, setDeptQuery] = useState('')

  const records = useMemo(() => getAllTaskRecords(), [])
  const statusOf = (taskId: string): TaskStatus => records[taskId]?.status ?? 'todo'

  const summary = useMemo(() => {
    const total = standardTasks.length
    let done = 0
    let active = 0
    let todo = 0
    for (const task of standardTasks) {
      const s = statusOf(task.id)
      if (s === 'done') done += 1
      else if (s === 'todo') todo += 1
      else active += 1
    }
    const pct = total ? Math.round((done / total) * 100) : 0
    return { total, done, active, todo, pct }
  }, [records])

  const stageStats = useMemo(() => {
    return stages.map((stage) => {
      const tasks = standardTasks.filter((t) => t.stage === stage.key)
      const done = tasks.filter((t) => statusOf(t.id) === 'done').length
      const deptKeys = Array.from(new Set(tasks.map((t) => t.dept)))
      const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
      return { stage, tasks, done, deptKeys, pct }
    })
  }, [records])

  const deptCards = useMemo(() => {
    const q = deptQuery.trim().toLowerCase()
    return departments
      .map((dept) => {
        const allTasks = tasksOfDepartment(dept.key)
        const scopedTasks = selectedStage
          ? allTasks.filter((t) => t.stage === selectedStage)
          : allTasks
        const done = scopedTasks.filter((t) => statusOf(t.id) === 'done').length
        const stageList = stages.filter((s) => tasksOf(dept.key, s.key).length > 0)
        const pct = scopedTasks.length ? Math.round((done / scopedTasks.length) * 100) : 0
        return { dept, tasks: scopedTasks, done, stageList, pct }
      })
      .filter((item) => {
        if (selectedStage && item.tasks.length === 0) return false
        if (!q) return true
        return (
          item.dept.name.toLowerCase().includes(q) ||
          item.dept.short.toLowerCase().includes(q) ||
          item.dept.duty.toLowerCase().includes(q)
        )
      })
  }, [records, selectedStage, deptQuery])

  const selectedStageObj = selectedStage ? stageByKey[selectedStage] : null

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            全周期运营总览
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
            {departments.length} 个业务部门 · {summary.total} 项标准任务 · {processes.length} 项跨部门工序
          </p>
        </div>

        <SegmentedControl
          aria-label="总览视图切换"
          layoutId="overview-view-mode-pill"
          variant="brand"
          size="md"
          value={viewMode}
          options={[
            { value: 'departments', label: '部门矩阵' },
            { value: 'pipeline', label: '阶段流水线' }
          ]}
          onChange={(next) => setViewMode(next)}
        />
      </header>

      {/* 核心总览卡：平直顶栏阶段切换 + 4 枚指标仓 */}
      <section className="min-flow-shell">
        <div className="min-flow-top-band">
          <div className="min-stage-dock-inner" role="tablist" aria-label="阶段快速筛选">
            {stageStats.map(({ stage, tasks }) => {
              const active = selectedStage === stage.key
              return (
                <button
                  key={stage.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`min-dock-node${active ? ' is-on' : ''}${tasks.length === 0 ? ' opacity-45' : ''}`}
                  onClick={() => setSelectedStage(active ? null : stage.key)}
                  title={`${stage.no} ${stage.name} · ${tasks.length} 项任务`}
                >
                  {active ? (
                    <motion.span
                      layoutId="overview-stage-spotlight"
                      className="min-dock-spotlight"
                      transition={SPRING_PILL}
                      aria-hidden="true"
                    >
                      <span className="min-dock-beam-wrap">
                        <span className="min-dock-beam" />
                      </span>
                    </motion.span>
                  ) : null}
                  <span className="min-dock-code">{stage.no}</span>
                </button>
              )
            })}
          </div>

          {selectedStage ? (
            <button
              type="button"
              className="min-pill-btn shrink-0"
              style={{ marginLeft: 'auto' }}
              onClick={() => setSelectedStage(null)}
            >
              查看全部 ×
            </button>
          ) : null}
        </div>

        <div className="min-flow-body" style={{ minHeight: 0 }}>
          <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
            <div className="min-flow-title">
              <h2>S1 – S11 全周期脉络</h2>
              <span>点击上方阶段标签可即时联动筛选下方部门与任务</span>
            </div>
            {selectedStageObj ? (
              <span className="text-[12px] font-medium text-[var(--min-ink-2)]">
                当前筛选：{selectedStageObj.no} {selectedStageObj.name}
              </span>
            ) : null}
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">标准任务总量</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                {summary.total}
              </b>
              <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                10 有效阶段
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">已完成任务</span>
              <span className="text-[12px] font-bold tabular-nums text-[var(--status-success)]">
                {summary.pct}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                {summary.done}
              </b>
              <span className="text-[12px] text-[var(--text-muted)]">/ {summary.total}</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--status-success)] transition-all duration-300"
                style={{ width: `${summary.pct}%` }}
              />
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">待启动办理</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                {summary.todo}
              </b>
              <span className="rounded-full bg-[var(--status-warning-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--status-warning)]">
                待推进
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">进行与审核中</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                {summary.active}
              </b>
              <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                协同处理
              </span>
            </div>
          </div>
        </div>
        </div>
      </section>

      {viewMode === 'departments' ? (
        <section className="min-frosted-card p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">
                {selectedStageObj
                  ? `${selectedStageObj.no} ${selectedStageObj.name} · 参与部门`
                  : '业务部门工作台'}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                共 {deptCards.length} 个部门 · 点击阶段胶囊或卡片进入任务流
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {selectedStageObj ? (
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => setSelectedStage(null)}
                >
                  清除 {selectedStageObj.no} 筛选 ×
                </button>
              ) : null}
              <div className="min-search-pill">
                <Ico name="search" size={14} className="min-search-ico" />
                <input
                  value={deptQuery}
                  onChange={(e) => setDeptQuery(e.target.value)}
                  placeholder="筛选部门或职责…"
                />
                {deptQuery ? (
                  <button
                    type="button"
                    className="min-search-clear"
                    onClick={() => setDeptQuery('')}
                  >
                    ×
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {deptCards.length === 0 ? (
            <div className="min-pod p-10 text-center">
              <p className="text-[13.5px] font-semibold text-[var(--min-ink)]">没有匹配的部门</p>
              <button
                type="button"
                className="min-pill-btn mt-3"
                onClick={() => {
                  setDeptQuery('')
                  setSelectedStage(null)
                }}
              >
                重置筛选
              </button>
            </div>
          ) : (
            <motion.div
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
              variants={cardGridVariants}
              initial="hidden"
              animate="visible"
            >
              {deptCards.map(({ dept, tasks, done, stageList, pct }, index) => {
                const accents: CardAccent[] = ['primary', 'info', 'success', 'warning', 'accent']
                const accent = accents[index % accents.length]
                return (
                <motion.div
                  key={dept.key}
                  custom={index}
                  variants={cardItemVariants}
                  layout="position"
                  transition={CARD_LAYOUT_TRANSITION}
                >
                  <Card
                    interactive
                    accent={accent}
                    className="flex h-full flex-col p-5"
                    onClick={() =>
                      navigate(
                        selectedStage
                          ? `/dept/${dept.key}/stage/${selectedStage}`
                          : `/dept/${dept.key}`
                      )
                    }
                  >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--min-pod-soft)] text-[var(--min-ink)] transition-colors group-hover:bg-[var(--min-black)] group-hover:text-[var(--min-black-ink)]">
                        <Ico name={dept.icon} size={17} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[14.5px] font-bold text-[var(--min-ink)]">
                          {dept.name}
                        </h3>
                        <span className="text-[11px] text-[var(--min-ink-3)]">
                          {stageList.length} 个阶段 · {tasks.length} 项任务
                        </span>
                      </div>
                    </div>

                    <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
                      {done}/{tasks.length}
                    </span>
                  </div>

                  <p className="mt-3.5 line-clamp-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                    {dept.duty}
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-1.5">
                    {stageList.slice(0, 6).map((st) => (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => navigate(`/dept/${dept.key}/stage/${st.key}`)}
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                          selectedStage === st.key
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]'
                        }`}
                      >
                        {st.no} {st.name}
                      </button>
                    ))}
                    {stageList.length > 6 ? (
                      <span className="px-1 text-[10.5px] text-[var(--text-muted)]">
                        +{stageList.length - 6}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-auto pt-4">
                    <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/dept/${dept.key}/todo`)
                        }}
                        className="text-[11.5px] font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                      >
                        待办队列
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(
                            selectedStage
                              ? `/dept/${dept.key}/stage/${selectedStage}`
                              : `/dept/${dept.key}`
                          )
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-subtle)] px-3.5 py-1 text-[11.5px] font-semibold text-[var(--text-primary)] transition-all group-hover:bg-[var(--cta-bg)] group-hover:text-[var(--cta-text)]"
                      >
                        <span>进入工作台</span>
                        <span
                          aria-hidden="true"
                          className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
                        >
                          →
                        </span>
                      </button>
                    </div>
                  </div>
                  </Card>
                </motion.div>
                )
              })}
            </motion.div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          {stageStats
            .filter(({ stage }) => !selectedStage || stage.key === selectedStage)
            .map(({ stage, tasks, done, deptKeys, pct }) => (
              <div key={stage.key} className="min-frosted-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--min-black)] font-mono text-[12px] font-bold text-[var(--min-black-ink)]">
                      {stage.no}
                    </span>
                    <div>
                      <h3 className="text-[15px] font-bold text-[var(--min-ink)]">{stage.name}</h3>
                      <p className="text-[11.5px] text-[var(--min-ink-3)]">{stage.hint}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-[var(--min-pod)] px-3 py-1 text-[11.5px] font-bold tabular-nums text-[var(--min-ink)]">
                      完成 {done}/{tasks.length} · {pct}%
                    </span>
                  </div>
                </div>

                {deptKeys.length === 0 ? (
                  <div className="mt-4 rounded-2xl bg-[var(--min-pod)] px-4 py-3 text-[12px] text-[var(--min-ink-3)]">
                    该阶段暂未配置标准任务
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                    {deptKeys.map((deptKey) => {
                      const dept = departmentByKey[deptKey]
                      const deptStageTasks = tasks.filter((t) => t.dept === deptKey)
                      return (
                        <div key={deptKey} className="min-pod p-4">
                          <div className="mb-2.5 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => navigate(`/dept/${dept.key}/stage/${stage.key}`)}
                              className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[var(--min-ink)] hover:opacity-75"
                            >
                              <Ico name={dept.icon} size={14} />
                              <span>{dept.name}</span>
                            </button>
                            <span className="rounded-full bg-[var(--min-pod-soft)] px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-[var(--min-ink-2)]">
                              {deptStageTasks.length}
                            </span>
                          </div>

                          <div className="space-y-1">
                            {deptStageTasks.slice(0, 4).map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/dept/${dept.key}/stage/${stage.key}/task/${encodeURIComponent(t.code)}`
                                  )
                                }
                                className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[12px] transition-colors hover:bg-[var(--min-pod-soft)]"
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className="font-mono text-[10px] font-bold text-[var(--min-ink-3)]">
                                    {t.code}
                                  </span>
                                  <span className="truncate font-medium text-[var(--min-ink)]">
                                    {t.name}
                                  </span>
                                </span>
                              </button>
                            ))}
                            {deptStageTasks.length > 4 ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/dept/${dept.key}/stage/${stage.key}`)}
                                className="px-2.5 pt-1 text-[11px] font-semibold text-[var(--min-blue-ink)] hover:underline"
                              >
                                查看全部 {deptStageTasks.length} 项 →
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ))}
        </section>
      )}
    </div>
  )
}

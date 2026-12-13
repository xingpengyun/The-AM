import { useNavigate, useParams } from 'react-router-dom'
import TaskFormContent from '@/components/TaskFormContent'
import TaskLockedNotice from '@/components/TaskLockedNotice'
import { departmentOfParam, routeStageKeyOf, stageOfParam } from '@/data/org'
import { taskOf, taskTriggerLabels, tasksOf, tasksOfDepartment, triggerTypeOf } from '@/data/tasks'
import { canAccessTask } from '@/utils/auth'

export default function TaskFormView() {
  const { dept: deptParam, stage: stageParam, code } = useParams()
  const navigate = useNavigate()
  const dept = departmentOfParam(deptParam)
  const stage = stageOfParam(stageParam)
  const task = stage && typeof code === 'string' ? taskOf(dept.key, stage.key, code) : null
  const isLead = task?.dept === 'zhaoshang' && task?.code === 'L1'

  const stageTasks = stage ? tasksOf(dept.key, stage.key) : []
  const taskIdx = task ? stageTasks.findIndex((t) => t.id === task.id) : -1
  const prevTask = taskIdx > 0 ? stageTasks[taskIdx - 1] : null
  const nextTask = taskIdx >= 0 && taskIdx < stageTasks.length - 1 ? stageTasks[taskIdx + 1] : null

  if (!task || !stage) {
    return (
      <div className="min-frosted-card p-12 text-center">
        <h1 className="text-[18px] font-bold text-[var(--min-ink)]">未找到该标准任务</h1>
        <p className="mt-2 text-[12.5px] text-[var(--min-ink-2)]">
          请从部门任务流或阶段看板重新进入。
        </p>
        <button
          type="button"
          className="min-pill-btn is-primary mt-4"
          onClick={() => navigate(stage ? `/dept/${dept.key}?stage=${routeStageKeyOf(dept.key, stage.key)}` : `/dept/${dept.key}`)}
        >
          返回部门工作台
        </button>
      </div>
    )
  }

  const allowed = canAccessTask(task.id, dept.key)
  const authorizedDeptTasks = tasksOfDepartment(dept.key).filter((t) =>
    canAccessTask(t.id, dept.key)
  )
  const trigger = triggerTypeOf(task)
  const hasPartner = Boolean(task.partner && task.partner !== '—')

  return (
    <div className="space-y-5">
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                allowed
                  ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                  : 'bg-[var(--locked-badge)] text-[var(--locked-ink)]'
              }`}
            >
              {task.code}
            </span>
            <span className="rounded-full bg-[var(--min-pod)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-ink-2)]">
              {stage.no} {stage.name}
            </span>
            {!allowed ? <span className="min-locked-pill">无权限 · 已置灰锁定</span> : null}
          </div>
          <h1
            className={`mt-2 text-[26px] font-bold tracking-[-0.03em] ${
              allowed ? 'text-[var(--min-ink)]' : 'text-[var(--locked-ink)]'
            }`}
          >
            {task.name}
          </h1>
          <p className="mt-1 text-[12px] text-[var(--min-ink-2)]">
            {dept.name}
            {allowed && hasPartner ? ` · 协同 ${task.partner}` : ''}
            {allowed && trigger ? ` · ${taskTriggerLabels[trigger]}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {prevTask ? (
            <button
              type="button"
              className="min-circle-btn"
              title={`上一项：${prevTask.code} ${prevTask.name}`}
              onClick={() =>
                navigate(
                  `/dept/${dept.key}/stage/${stage.key}/task/${encodeURIComponent(prevTask.code)}`
                )
              }
            >
              ‹
            </button>
          ) : null}
          {nextTask ? (
            <button
              type="button"
              className="min-circle-btn"
              title={`下一项：${nextTask.code} ${nextTask.name}`}
              onClick={() =>
                navigate(
                  `/dept/${dept.key}/stage/${stage.key}/task/${encodeURIComponent(nextTask.code)}`
                )
              }
            >
              ›
            </button>
          ) : null}
          <button
            type="button"
            className="min-pill-btn"
            onClick={() => navigate(`/dept/${dept.key}/stage/${stage.key}`)}
          >
            返回阶段看板
          </button>
        </div>
      </header>

      {!allowed ? (
        <TaskLockedNotice
          task={task}
          authorizedTasks={authorizedDeptTasks}
          onSelectTask={(target) =>
            navigate(
              `/dept/${dept.key}/stage/${target.stage}/task/${encodeURIComponent(target.code)}`
            )
          }
          onBack={() => navigate(`/dept/${dept.key}?stage=${routeStageKeyOf(dept.key, stage.key)}`)}
          backLabel="返回部门工作台"
        />
      ) : (
        <TaskFormContent
          key={task.id}
          task={task}
          stage={stage}
          dept={dept}
          onSubmitted={() => {
            if (isLead) navigate('/dept/zhaoshang/stage/s1/task/L2')
            else navigate(`/dept/${dept.key}/stage/${stage.key}`)
          }}
        />
      )}
    </div>
  )
}

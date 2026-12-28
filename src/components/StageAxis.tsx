import { useLocation, useNavigate } from 'react-router-dom'
import { departmentOfParam, processesOfDepartment, stageOfParam, stages } from '@/data/org'
import { tasksOf, tasksOfDepartment } from '@/data/tasks'
import type { Stage } from '@/types/domain'

function parseDeptParam(pathname: string): string | undefined {
  return pathname.match(/^\/dept\/([^/]+)/)?.[1]
}

function parseStageParam(pathname: string, search: string): string | undefined {
  const fromQuery = new URLSearchParams(search).get('stage')
  if (fromQuery) return fromQuery
  return pathname.match(/^\/dept\/[^/]+\/stage\/([^/]+)/)?.[1]
}

export default function StageAxis({ inline = false }: { inline?: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()

  const dept = departmentOfParam(parseDeptParam(location.pathname))
  const stage = stageOfParam(parseStageParam(location.pathname, location.search))

  const deptStageKeys = new Set<string>([
    ...processesOfDepartment(dept.key).map((p) => p.stage),
    ...tasksOfDepartment(dept.key).map((t) => t.stage)
  ])

  function goStage(target: Stage): void {
    navigate(`/dept/${dept.key}?stage=${target.key}`)
  }

  const tabs = (
    <>
      {stages.map((s) => {
        const count = tasksOf(dept.key, s.key).length
        const related = deptStageKeys.has(s.key)
        const isCurrent = stage?.key === s.key
        return (
          <button
            key={s.key}
            role="tab"
            aria-selected={isCurrent}
            className={`stage-chip${isCurrent ? ' on' : ''}${related ? '' : ' dim'}`}
            title={
              related
                ? `${s.no} ${s.name} · ${s.hint}（${count} 项任务）`
                : `${s.no} ${s.name} · 该部门暂无相关任务`
            }
            onClick={() => goStage(s)}
          >
            <b>{s.no}</b>
            <span>{s.name}</span>
            {count > 0 ? <em className="stage-chip-count">{count}</em> : null}
          </button>
        )
      })}
    </>
  )

  if (inline) {
    return (
      <div className="stage-track stage-track-inline" role="tablist" aria-label="阶段">
        {tabs}
      </div>
    )
  }

  return (
    <div className="stage-axis">
      <div className="stage-track" role="tablist" aria-label="阶段">
        {tabs}
      </div>
    </div>
  )
}

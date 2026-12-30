import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  activateOnlinePatrolTaskNowForTest,
  formatOnlineTaskCountdown,
  getEffectiveOnlineTaskStatus,
  useOnlinePatrolTasks
} from '@/data/online-patrol-tasks'
import { usePatrolAccessScope } from '@/data/patrol-reports'
import { toast } from '@/lib/toast'
import { allowedDepartmentsOf, getSession } from '@/utils/auth'

type OnlineFilterKey = 'all' | 'ready' | 'waiting'

export default function ComplianceOnlinePendingBoard() {
  const session = getSession()
  const scope = usePatrolAccessScope()
  const tasks = useOnlinePatrolTasks()
  const [filter, setFilter] = useState<OnlineFilterKey>('all')
  const [keyword, setKeyword] = useState('')

  const allowedDepts = allowedDepartmentsOf(session)
  const canManage = Boolean(
    session &&
      (session.role === 'admin' ||
        allowedDepts === null ||
        allowedDepts.includes('compliance'))
  )

  const scopedActive = useMemo(() => {
    const nowMs = Date.now()
    return tasks
      .filter((task) => {
        if (task.status === 'completed') return false
        if (scope.level !== 'all' && !scope.matchesStoreName(task.storeName, task.inspectorName)) {
          return false
        }
        return true
      })
      .map((task) => ({
        task,
        eff: getEffectiveOnlineTaskStatus(task, nowMs),
        countdown: formatOnlineTaskCountdown(task.scheduledAt, nowMs)
      }))
      .sort((a, b) => {
        if (a.eff !== b.eff) return a.eff === 'ready' ? -1 : 1
        return a.task.scheduledAt.localeCompare(b.task.scheduledAt)
      })
  }, [tasks, scope])

  const readyCount = scopedActive.filter((r) => r.eff === 'ready').length
  const waitingCount = scopedActive.filter((r) => r.eff === 'waiting').length

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return scopedActive.filter(({ task, eff }) => {
      if (filter !== 'all' && eff !== filter) return false
      if (!q) return true
      return `${task.storeName} ${task.region} ${task.inspectorName}`.toLowerCase().includes(q)
    })
  }, [scopedActive, filter, keyword])

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-[var(--ink)]">待线上巡检</h3>
          <p className="mt-0.5 text-[11.5px] tabular-nums text-[var(--ink-3)]">
            线下闭环 7 天后自动生成
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
          <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-0.5 text-[var(--min-blue-ink)]">
            待巡检 {readyCount}
          </span>
          <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[var(--ink-2)]">
            待生成 {waitingCount}
          </span>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex shrink-0 items-center rounded-full bg-[var(--neutral-3)] p-0.5 text-[11.5px] font-semibold">
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'ready', label: '待巡检' },
              { key: 'waiting', label: '待生成' }
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`whitespace-nowrap rounded-full px-2.5 py-1 transition ${
                filter === opt.key
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--ink-3)]">
            <Ico name="search" size={12} />
          </span>
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索门店或区域…"
            className="h-8 w-full rounded-full bg-[var(--neutral-3)] pr-3 pl-7 text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex min-h-[190px] flex-col items-center justify-center rounded-2xl bg-[var(--neutral-1)] px-5 py-10 text-center">
          <div className="mb-2 grid h-10 w-10 place-items-center rounded-2xl bg-[var(--neutral-3)] text-[var(--ink-3)]">
            <Ico name="clipboard" size={18} />
          </div>
          <p className="text-[13px] font-semibold text-[var(--ink)]">
            {scopedActive.length === 0 ? '暂无待线上巡检任务' : '未匹配到相关门店'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filtered.map(({ task, eff, countdown }) => {
            const isReady = eff === 'ready'
            const closedDate = task.offlineClosedAt.slice(0, 10)
            return (
              <li
                key={task.id}
                className="space-y-2 rounded-2xl bg-[var(--neutral-2)] p-3.5 shadow-[var(--shadow-sm)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-bold text-[var(--ink)]">
                      {task.storeName}
                    </div>
                    <div className="mt-0.5 truncate text-[11.5px] text-[var(--ink-3)]">
                      {task.region} · {task.inspectorName}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                      isReady
                        ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                        : 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
                    }`}
                  >
                    {isReady ? '已生成 · 待巡检' : countdown}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-2 text-[11px] tabular-nums text-[var(--ink-3)]">
                  <span>
                    闭环 {closedDate} · 计划 {task.scheduledDate}
                  </span>
                  {!isReady && canManage ? (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = activateOnlinePatrolTaskNowForTest(task.id)
                        if (updated) {
                          toast('已立即生成线上巡检任务，移动端现可搜索该门店', 'success')
                        }
                      }}
                      className="shrink-0 cursor-pointer rounded-full bg-[var(--min-amber-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--min-amber-ink)] transition hover:opacity-90 active:scale-95"
                    >
                      立即生成
                    </button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

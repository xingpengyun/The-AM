import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  approveRectifyTask,
  auditConfirmEscalateToSpecial,
  auditDismissOverdueTask,
  formatDeadlineCountdown,
  getEffectiveRectifyStatus,
  rejectRectifyTask,
  usePatrolRectifyTasks,
  type EffectiveRectifyStatus
} from '@/data/patrol-rectify'
import { usePatrolAccessScope } from '@/data/patrol-reports'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

type FilterKey = 'overdue' | 'submitted' | 'escalated' | 'all'

function statusMeta(status: EffectiveRectifyStatus): { label: string; cls: string } {
  switch (status) {
    case 'overdue_pending_audit':
      return {
        label: '超期未整改 · 待稽核确认',
        cls: 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
      }
    case 'escalated_special':
      return {
        label: '稽核已确认 · 转入专项',
        cls: 'bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300'
      }
    case 'submitted':
      return {
        label: '门店已回传 · 待督导确认',
        cls: 'bg-[var(--primary)]/12 text-[var(--primary)]'
      }
    case 'approved':
      return {
        label: '督导已确认 · 整改完成',
        cls: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
      }
    case 'audit_dismissed':
      return {
        label: '稽核暂不转专项',
        cls: 'bg-[var(--neutral-3)] text-[var(--min-ink-3)]'
      }
    default:
      return {
        label: '整改中',
        cls: 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
      }
  }
}

export function OverdueAuditPanel() {
  const session = getSession()
  const scope = usePatrolAccessScope()
  const tasks = usePatrolRectifyTasks()
  const [filter, setFilter] = useState<FilterKey>('overdue')

  const canAudit = scope.canAuditCompliance
  const operatorName = session?.displayName || session?.username || '管理员'
  const myDisplayName = session?.displayName?.trim() || ''

  const enriched = useMemo(
    () =>
      tasks
        .filter((t) => {
          if (scope.level === 'all') return true
          if (myDisplayName && t.specialAssignedSupervisorName?.trim() === myDisplayName) return true
          return scope.matchesStoreName(
            t.storeName,
            t.inspectorName,
            t.storeId,
            t.region,
            t.inspectorUsername
          )
        })
        .map((t) => ({
          task: t,
          effStatus: getEffectiveRectifyStatus(t),
          countdown: formatDeadlineCountdown(t.deadlineAt)
        })),
    [tasks, scope, myDisplayName]
  )

  const counts = useMemo(() => {
    let overdue = 0
    let submitted = 0
    let escalated = 0
    for (const row of enriched) {
      if (row.effStatus === 'overdue_pending_audit') overdue += 1
      else if (row.effStatus === 'submitted') submitted += 1
      else if (row.effStatus === 'escalated_special') escalated += 1
    }
    return { overdue, submitted, escalated, all: enriched.length }
  }, [enriched])

  const visibleRows = useMemo(() => {
    if (filter === 'overdue') {
      return enriched.filter((r) => r.effStatus === 'overdue_pending_audit')
    }
    if (filter === 'submitted') {
      return enriched.filter((r) => r.effStatus === 'submitted')
    }
    if (filter === 'escalated') {
      return enriched.filter((r) => r.effStatus === 'escalated_special')
    }
    return enriched
  }, [enriched, filter])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-[11px] bg-[var(--neutral-1)] p-1 dark:bg-[#121215]">
          {(
            [
              { key: 'overdue', label: '超期待稽核', count: counts.overdue },
              { key: 'submitted', label: '待督导确认', count: counts.submitted },
              { key: 'escalated', label: '已转入专项', count: counts.escalated },
              { key: 'all', label: '全部记录', count: counts.all }
            ] as const
          ).map((tab) => {
            const active = filter === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--min-ink)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[#24242a]'
                    : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 ? (
                  <span className="rounded-full bg-[var(--neutral-3)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[var(--min-ink-2)]">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="rounded-[16px] bg-[var(--neutral-1)]/70 py-14 text-center text-[13px] text-[var(--min-ink-3)] dark:bg-white/[0.03]">
          暂无对应状态的整改记录
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRows.map(({ task, effStatus, countdown }) => {
            const meta = statusMeta(effStatus)
            return (
              <div
                key={task.id}
                className="space-y-3 rounded-[16px] bg-[var(--neutral-1)]/85 p-4 dark:bg-[#141417]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-bold text-[var(--min-ink)]">
                      {task.storeName}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}>
                      {meta.label}
                    </span>
                    {effStatus === 'pending' || effStatus === 'overdue_pending_audit' ? (
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          countdown.overdue ? 'text-rose-500' : 'text-[var(--min-ink-3)]'
                        }`}
                      >
                        {countdown.label}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                    督导：{task.inspectorName} · 时效 {task.rectifyHours} 小时
                  </span>
                </div>

                <ul className="space-y-1 text-[12.5px] leading-relaxed text-[var(--min-ink-2)]">
                  {task.issues.slice(0, 4).map((line, i) => (
                    <li key={i} className="truncate">
                      {i + 1}. {line}
                    </li>
                  ))}
                  {task.issues.length > 4 ? (
                    <li className="text-[11.5px] text-[var(--min-ink-3)]">
                      另有 {task.issues.length - 4} 项问题
                    </li>
                  ) : null}
                </ul>

                {task.storePhotos && task.storePhotos.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                      门店回传整改照片（{task.storePhotos.length} 张）
                      {task.storeNote ? ` · ${task.storeNote}` : ''}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {task.storePhotos.map((src, idx) => (
                        <img
                          key={idx}
                          src={src}
                          alt={`整改照片 ${idx + 1}`}
                          className="h-16 w-16 rounded-[10px] object-cover"
                        />
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* 督导核验操作（门店已回传照片，限本单责任人/主管/合规稽核） */}
                {effStatus === 'submitted' &&
                (canAudit ||
                  scope.level === 'all' ||
                  scope.level === 'region' ||
                  (myDisplayName && task.inspectorName?.trim() === myDisplayName)) ? (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        rejectRectifyTask(task.reportId, operatorName, '整改照片未达标，请重新整改')
                        toast('已退回门店重新整改', 'info')
                      }}
                      className="h-8 cursor-pointer rounded-[9px] bg-[var(--surface)] px-3 text-[12px] font-semibold text-[var(--min-ink-2)] transition hover:text-rose-500 active:scale-[0.985]"
                    >
                      退回重改
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        approveRectifyTask(task.reportId, operatorName)
                        toast(`已确认「${task.storeName}」整改完成`, 'success')
                      }}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[9px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                    >
                      <Ico name="check" size={12} />
                      <span>确认整改完成</span>
                    </button>
                  </div>
                ) : null}

                {/* 合规稽核操作（超期未整改，由稽核确认是否转入专项应用） */}
                {effStatus === 'overdue_pending_audit' && canAudit ? (
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        auditDismissOverdueTask(task.reportId, operatorName)
                        toast(`已标记「${task.storeName}」暂不转入专项`, 'info')
                      }}
                      className="h-8 cursor-pointer rounded-[9px] bg-[var(--surface)] px-3 text-[12px] font-semibold text-[var(--min-ink-2)] transition hover:text-[var(--min-ink)] active:scale-[0.985]"
                    >
                      暂不转入
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        auditConfirmEscalateToSpecial(task.reportId, operatorName)
                        toast(`稽核已确认将「${task.storeName}」转入专项应用`, 'success')
                      }}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[9px] bg-rose-600 px-3.5 text-[12px] font-semibold text-white transition hover:bg-rose-700 active:scale-[0.985]"
                    >
                      <Ico name="shield" size={12} />
                      <span>确认转入专项应用</span>
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

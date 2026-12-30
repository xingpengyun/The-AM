import { useEffect, useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  formatOperationLogRole,
  OPERATION_LOG_MODULE_LABELS,
  refreshOperationLogs,
  useOperationLogs,
  type OperationLogLevel,
  type OperationLogModule
} from '@/data/operation-logs'
import { departmentByKey, isDepartmentKey } from '@/data/org'
import { cn } from '@/lib/utils'

const MODULE_OPTIONS: Array<{ key: 'all' | OperationLogModule; label: string }> = [
  { key: 'all', label: '全部模块' },
  { key: 'patrol', label: OPERATION_LOG_MODULE_LABELS.patrol },
  { key: 'selfcheck', label: OPERATION_LOG_MODULE_LABELS.selfcheck },
  { key: 'rectify', label: OPERATION_LOG_MODULE_LABELS.rectify },
  { key: 'patrol_config', label: OPERATION_LOG_MODULE_LABELS.patrol_config },
  { key: 'schedule', label: OPERATION_LOG_MODULE_LABELS.schedule },
  { key: 'store', label: OPERATION_LOG_MODULE_LABELS.store },
  { key: 'account', label: OPERATION_LOG_MODULE_LABELS.account }
]

const PAGE_SIZE = 50

function formatLocalDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function isSameLocalDay(iso: string, now: Date): boolean {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return false
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}

function levelBadgeClass(level: OperationLogLevel): string {
  if (level === 'danger') {
    return 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
  }
  if (level === 'warning') {
    return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
  }
  return 'bg-[var(--neutral-3)] text-[var(--min-ink)]'
}

export default function OperationLogsView() {
  const { items, loading, loaded } = useOperationLogs()
  const [moduleFilter, setModuleFilter] = useState<'all' | OperationLogModule>('all')
  const [sensitiveOnly, setSensitiveOnly] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  useEffect(() => {
    void refreshOperationLogs(500)
  }, [])

  const stats = useMemo(() => {
    const now = new Date()
    let sensitive = 0
    let today = 0
    const operators = new Set<string>()
    for (const item of items) {
      if (item.level === 'danger' || item.level === 'warning') sensitive += 1
      if (isSameLocalDay(item.createdAt, now)) today += 1
      const who = item.operatorUsername || item.operatorName
      if (who) operators.add(who)
    }
    return {
      total: items.length,
      sensitive,
      today,
      operators: operators.size
    }
  }, [items])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return items.filter((item) => {
      if (moduleFilter !== 'all' && item.module !== moduleFilter) return false
      if (sensitiveOnly && item.level === 'info') return false
      if (q) {
        const hay = [
          item.operatorName,
          item.operatorUsername,
          item.action,
          item.target,
          item.detail ?? '',
          OPERATION_LOG_MODULE_LABELS[item.module] ?? ''
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, moduleFilter, sensitiveOnly, keyword])

  const shown = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [moduleFilter, sensitiveOnly, keyword])

  return (
    <div className="space-y-5 px-1 pb-8">
      {/* 页头 */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            操作日志
          </h1>
          <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--min-ink-3)]">
            {filtered.length} 条记录
          </span>
        </div>

        <button
          type="button"
          onClick={() => void refreshOperationLogs(500)}
          disabled={loading}
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-[12.5px] font-semibold text-[var(--min-ink)] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.12)] transition hover:bg-[var(--neutral-3)] active:scale-[0.98]',
            loading && 'opacity-65'
          )}
        >
          <Ico name="refresh" size={14} className={loading ? 'animate-spin' : undefined} />
          <span>{loading ? '刷新中' : '刷新'}</span>
        </button>
      </header>

      {/* 核心指标卡 */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[18px] bg-[var(--surface)] p-4 shadow-[0_4px_18px_-10px_rgba(15,23,42,0.12)]">
          <div className="text-[12px] font-medium text-[var(--min-ink-3)]">总记录</div>
          <div className="mt-1.5 text-[24px] font-bold tabular-nums tracking-[-0.02em] text-[var(--min-ink)]">
            {stats.total}
          </div>
        </div>
        <div className="rounded-[18px] bg-[var(--surface)] p-4 shadow-[0_4px_18px_-10px_rgba(15,23,42,0.12)]">
          <div className="text-[12px] font-medium text-[var(--min-ink-3)]">删除与敏感</div>
          <div className="mt-1.5 text-[24px] font-bold tabular-nums tracking-[-0.02em] text-[var(--min-coral-ink)]">
            {stats.sensitive}
          </div>
        </div>
        <div className="rounded-[18px] bg-[var(--surface)] p-4 shadow-[0_4px_18px_-10px_rgba(15,23,42,0.12)]">
          <div className="text-[12px] font-medium text-[var(--min-ink-3)]">今日操作</div>
          <div className="mt-1.5 text-[24px] font-bold tabular-nums tracking-[-0.02em] text-[var(--primary)]">
            {stats.today}
          </div>
        </div>
        <div className="rounded-[18px] bg-[var(--surface)] p-4 shadow-[0_4px_18px_-10px_rgba(15,23,42,0.12)]">
          <div className="text-[12px] font-medium text-[var(--min-ink-3)]">涉及操作人</div>
          <div className="mt-1.5 text-[24px] font-bold tabular-nums tracking-[-0.02em] text-[var(--min-ink)]">
            {stats.operators}
          </div>
        </div>
      </section>

      {/* 筛选栏 */}
      <section className="space-y-3 rounded-[20px] bg-[var(--surface)] p-4 shadow-[0_6px_24px_-14px_rgba(15,23,42,0.14)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 items-center gap-2 rounded-full bg-[var(--neutral-3)]/80 px-3.5 py-2">
            <Ico name="search" size={14} className="shrink-0 text-[var(--min-ink-3)]" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索操作人、门店、对象或动作..."
              className="w-full bg-transparent text-[13px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] focus:outline-none"
            />
            {keyword ? (
              <button
                type="button"
                onClick={() => setKeyword('')}
                className="shrink-0 text-[11.5px] font-medium text-[var(--min-ink-3)] hover:text-[var(--min-ink)]"
              >
                清除
              </button>
            ) : null}
          </div>

          <button
            type="button"
            aria-pressed={sensitiveOnly}
            onClick={() => setSensitiveOnly((v) => !v)}
            className={cn(
              'inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98]',
              sensitiveOnly
                ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                : 'bg-[var(--neutral-3)] text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
            )}
          >
            仅看删除/敏感
          </button>
        </div>

        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {MODULE_OPTIONS.map((opt) => {
            const active = moduleFilter === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setModuleFilter(opt.key)}
                className={cn(
                  'shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition active:scale-[0.97]',
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--neutral-3)]/75 text-[var(--min-ink-3)] hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]'
                )}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* 日志列表 */}
      <section className="overflow-hidden rounded-[20px] bg-[var(--surface)] shadow-[0_6px_24px_-14px_rgba(15,23,42,0.14)]">
        {loading && !loaded ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-[14px] bg-[var(--neutral-3)]/70"
              />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--neutral-3)] text-[var(--min-ink-3)]">
              <Ico name="history" size={22} />
            </div>
            <div className="mt-3 text-[14px] font-semibold text-[var(--min-ink)]">
              暂无匹配的操作记录
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--neutral-3)]/80">
            {shown.map((entry) => {
              const deptName =
                entry.department && isDepartmentKey(entry.department)
                  ? departmentByKey[entry.department]?.name
                  : undefined
              return (
                <li
                  key={entry.id}
                  className={cn(
                    'flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-[var(--neutral-3)]/35 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5',
                    entry.level === 'danger' && 'bg-[var(--min-coral-soft)]/30'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          levelBadgeClass(entry.level)
                        )}
                      >
                        {entry.action}
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-[var(--neutral-3)]/80 px-2 py-0.5 text-[11px] font-medium text-[var(--min-ink-3)]">
                        {OPERATION_LOG_MODULE_LABELS[entry.module] ?? entry.module}
                      </span>
                      <span className="min-w-0 truncate text-[13.5px] font-semibold text-[var(--min-ink)]">
                        {entry.target}
                      </span>
                    </div>

                    {entry.detail ? (
                      <div className="break-words text-[12.5px] leading-relaxed text-[var(--min-ink-3)]">
                        {entry.detail}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--min-ink-3)] sm:flex-col sm:items-end sm:gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[var(--min-ink)]">
                        {entry.operatorName}
                      </span>
                      <span className="rounded-md bg-[var(--neutral-3)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--min-ink-3)]">
                        {formatOperationLogRole(entry.operatorRole)}
                      </span>
                      {deptName ? (
                        <span className="text-[11px] text-[var(--min-ink-3)]">
                          {deptName}
                        </span>
                      ) : null}
                    </div>
                    <time className="text-[11.5px] tabular-nums text-[var(--min-ink-3)]">
                      {formatLocalDateTime(entry.createdAt)}
                    </time>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {filtered.length > visibleCount ? (
          <div className="flex justify-center border-t border-[var(--neutral-3)]/70 p-3">
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              className="inline-flex h-9 items-center rounded-full bg-[var(--neutral-3)] px-5 text-[12.5px] font-semibold text-[var(--min-ink)] transition hover:bg-[var(--neutral-4)] active:scale-[0.98]"
            >
              加载更多（剩余 {filtered.length - visibleCount} 条）
            </button>
          </div>
        ) : null}
      </section>
    </div>
  )
}

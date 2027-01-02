import { useEffect, useMemo, useState } from 'react'
import { fetchPatrolReportsPage } from '@/api/patrol-api'
import {
  isSelfCheckReport,
  normalizeStoreNameForMatch,
  usePatrolReports,
  type PatrolChecklistItem,
  type PatrolReportRecord
} from '@/data/patrol-reports'

export interface PreviousDeductionItem {
  id: string
  title: string
  group: string
  selectedScore?: number
  note?: string
  isRedline: boolean
}

export interface PreviousPatrolDeductionsInfo {
  reportId: string
  patrolDate: string
  submittedAt: string
  inspectorName: string
  score?: number
  items: PreviousDeductionItem[]
  byId: Map<string, PreviousDeductionItem>
  byTitle: Map<string, PreviousDeductionItem>
}

function isChecklistItemDeducted(item: PatrolChecklistItem): boolean {
  if (item.notApplicable) return false
  if (!item.passed) return true
  if (
    item.selectedScore !== undefined &&
    item.scoreOptions &&
    item.scoreOptions.length > 0
  ) {
    const maxPos = Math.max(0, ...item.scoreOptions.filter((v) => v > 0))
    if ((maxPos > 0 && item.selectedScore < maxPos) || item.selectedScore < 0) {
      return true
    }
  }
  return false
}

function matchesTargetStore(
  rep: PatrolReportRecord,
  storeId?: string,
  storeName?: string
): boolean {
  const sid = storeId?.trim()
  if (sid && rep.storeId?.trim() === sid) return true
  const targetNorm = normalizeStoreNameForMatch(storeName)
  if (targetNorm && normalizeStoreNameForMatch(rep.storeName) === targetNorm) {
    return true
  }
  return false
}

function compareReportNewestFirst(a: PatrolReportRecord, b: PatrolReportRecord): number {
  const ta = Date.parse(a.submittedAt || a.patrolDate || '')
  const tb = Date.parse(b.submittedAt || b.patrolDate || '')
  if (Number.isFinite(ta) && Number.isFinite(tb) && tb !== ta) return tb - ta
  return (b.submittedAt || b.patrolDate || '').localeCompare(
    a.submittedAt || a.patrolDate || ''
  )
}

export function formatPreviousDeductionBadge(item: PreviousDeductionItem): string {
  if (item.isRedline) return '违规'
  if (item.selectedScore !== undefined) return `${item.selectedScore}分`
  return '异常'
}

export function usePreviousOfflineDeductions(
  storeId?: string,
  storeName?: string
): PreviousPatrolDeductionsInfo | null {
  const localReports = usePatrolReports()
  const [remoteReports, setRemoteReports] = useState<PatrolReportRecord[]>([])

  useEffect(() => {
    const sid = storeId?.trim()
    const sname = storeName?.trim()
    if (!sid && !sname) {
      setRemoteReports([])
      return
    }
    let cancelled = false
    void (async () => {
      let items: PatrolReportRecord[] = []
      if (sname) {
        const res = await fetchPatrolReportsPage({
          category: 'offline',
          isSelfCheck: false,
          storeName: sname,
          page: 1,
          pageSize: 5
        })
        if (res?.items?.length) items = res.items
      }
      if (items.length === 0 && sid) {
        const res = await fetchPatrolReportsPage({
          category: 'offline',
          isSelfCheck: false,
          storeId: sid,
          page: 1,
          pageSize: 5
        })
        if (res?.items?.length) items = res.items
      }
      if (!cancelled) setRemoteReports(items)
    })()
    return () => {
      cancelled = true
    }
  }, [storeId, storeName])

  return useMemo(() => {
    if (!storeId?.trim() && !storeName?.trim()) return null

    const byReportId = new Map<string, PatrolReportRecord>()
    for (const r of [...localReports, ...remoteReports]) {
      if (r.category !== 'offline' || isSelfCheckReport(r)) continue
      if (!matchesTargetStore(r, storeId, storeName)) continue
      if (!byReportId.has(r.id)) byReportId.set(r.id, r)
    }

    const candidates = Array.from(byReportId.values()).sort(compareReportNewestFirst)
    const latest = candidates[0]
    if (!latest) return null

    const items: PreviousDeductionItem[] = []
    const byId = new Map<string, PreviousDeductionItem>()
    const byTitle = new Map<string, PreviousDeductionItem>()

    for (const ck of latest.checklist ?? []) {
      if (!isChecklistItemDeducted(ck)) continue
      const entry: PreviousDeductionItem = {
        id: ck.id,
        title: ck.title,
        group: ck.group,
        selectedScore: ck.selectedScore,
        note: ck.note?.trim() || undefined,
        isRedline: ck.group.includes('红线')
      }
      items.push(entry)
      byId.set(entry.id, entry)
      byTitle.set(entry.title.trim(), entry)
    }

    if (items.length === 0) return null

    return {
      reportId: latest.id,
      patrolDate: latest.patrolDate || latest.submittedAt.slice(0, 10),
      submittedAt: latest.submittedAt,
      inspectorName: latest.inspectorName,
      score: latest.score,
      items,
      byId,
      byTitle
    }
  }, [localReports, remoteReports, storeId, storeName])
}

export interface PreviousPatrolDeductionsCardProps {
  info: PreviousPatrolDeductionsInfo
  title?: string
  onlyPreviousActive?: boolean
  onToggleOnlyPrevious?: () => void
  onJumpToItem?: (item: PreviousDeductionItem) => void
}

export function PreviousPatrolDeductionsCard({
  info,
  title = '上次巡检丢分项',
  onlyPreviousActive = false,
  onToggleOnlyPrevious,
  onJumpToItem
}: PreviousPatrolDeductionsCardProps) {
  const [expanded, setExpanded] = useState(true)

  return (
    <section className="ios-card rounded-[18px] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h4 className="truncate text-[13.5px] font-bold text-[var(--ios-ink,var(--min-ink))]">
            {title}
          </h4>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-500/14 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-600 dark:text-amber-300">
            {info.items.length} 项
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onToggleOnlyPrevious ? (
            <button
              type="button"
              onClick={onToggleOnlyPrevious}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                onlyPreviousActive
                  ? 'bg-amber-500 text-white'
                  : 'bg-[var(--ios-surface-2,var(--neutral-3))] text-[var(--ios-ink-2,var(--min-ink-2))]'
              }`}
            >
              {onlyPreviousActive ? '显示全部' : '只看丢分项'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-full bg-[var(--ios-surface-2,var(--neutral-3))] px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-ink-2,var(--min-ink-2))] transition active:scale-95"
          >
            {expanded ? '收起' : '展开'}
          </button>
        </div>
      </div>

      <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--ios-ink-3,var(--min-ink-3))]">
        {info.patrolDate}
        {info.score !== undefined ? ` · 上次 ${info.score} 分` : ''}
        {info.inspectorName ? ` · ${info.inspectorName}` : ''}
      </p>

      {expanded ? (
        <div className="mt-2.5 space-y-1.5">
          {info.items.map((item) => {
            const badge = formatPreviousDeductionBadge(item)
            const content = (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10.5px] font-medium text-[var(--ios-ink-3,var(--min-ink-3))]">
                      {item.group}
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold leading-[1.4] text-[var(--ios-ink,var(--min-ink))]">
                      {item.title}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      item.isRedline
                        ? 'bg-rose-500/16 text-rose-600 dark:text-rose-300'
                        : 'bg-amber-500/14 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {badge}
                  </span>
                </div>
                {item.note ? (
                  <p className="mt-1 line-clamp-2 text-[11.5px] leading-[1.45] text-[var(--ios-ink-2,var(--min-ink-2))]">
                    {item.note}
                  </p>
                ) : null}
              </>
            )

            return onJumpToItem ? (
              <button
                key={item.id}
                type="button"
                onClick={() => onJumpToItem(item)}
                className="block w-full rounded-[12px] bg-[var(--ios-surface-2,var(--neutral-3))]/75 px-3 py-2 text-left transition active:scale-[0.985]"
              >
                {content}
              </button>
            ) : (
              <div
                key={item.id}
                className="rounded-[12px] bg-[var(--ios-surface-2,var(--neutral-3))]/75 px-3 py-2"
              >
                {content}
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}

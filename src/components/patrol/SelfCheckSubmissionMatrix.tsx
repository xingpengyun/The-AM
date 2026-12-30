import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import {
  confirmSelfCheckReport,
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import { useStoresStore, type StoreRecord } from '@/data/stores'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

export interface SelfCheckMatrixScopeOverride {
  label: string
  matchesSelfCheck: (r: PatrolReportRecord) => boolean
  matchesStore?: (s: StoreRecord) => boolean
}

type MatrixFilter = 'all' | 'missing_open' | 'done_today' | 'has_close'

interface CellState {
  openReport?: PatrolReportRecord
  closeReport?: PatrolReportRecord
  hasOpen: boolean
  hasClose: boolean
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function extractIsoDay(raw?: string): string {
  if (!raw) return ''
  const m = raw.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (!m) return ''
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

function resolveShift(rep: PatrolReportRecord): 'open' | 'close' {
  return rep.selfCheckShift === 'close' ? 'close' : 'open'
}

function buildRecentDays(
  count: number
): Array<{ iso: string; label: string; shortLabel: string; isToday: boolean }> {
  const list: Array<{ iso: string; label: string; shortLabel: string; isToday: boolean }> = []
  const now = new Date()
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const iso = toIsoDate(d)
    const isToday = i === 0
    const label = isToday ? '今日' : `${d.getMonth() + 1}/${d.getDate()}`
    const shortLabel = isToday ? '今日' : String(d.getDate()).padStart(2, '0')
    list.push({ iso, label, shortLabel, isToday })
  }
  return list
}

function statusSummaryOf(cell: CellState): string {
  const openConfirmed = Boolean(cell.openReport?.supervisorConfirmedAt)
  const closeConfirmed = Boolean(cell.closeReport?.supervisorConfirmedAt)
  const parts: string[] = []
  if (cell.hasOpen) {
    parts.push(`自检${openConfirmed ? '已确认' : '待督导确认'}`)
  } else if (!cell.hasClose) {
    parts.push('未交')
  }
  if (cell.hasClose) {
    parts.push(`周清${closeConfirmed ? '已确认' : '待督导确认'}`)
  }
  return parts.join(' · ')
}

export function SelfCheckSubmissionMatrix({
  scopeOverride
}: {
  scopeOverride?: SelfCheckMatrixScopeOverride
}) {
  const scope = usePatrolAccessScope()
  const allStores = useStoresStore()
  const allReports = usePatrolReports()
  const session = getSession()
  const [filter, setFilter] = useState<MatrixFilter>('all')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 10
  const [pinnedCellKey, setPinnedCellKey] = useState<{
    storeId: string
    storeName: string
    dayIso: string
  } | null>(null)
  const [hovered, setHovered] = useState<{
    storeName: string
    dayIso: string
    cell: CellState
  } | null>(null)
  const listScrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setPage(1)
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0
    }
  }, [filter, scopeOverride?.label])

  useEffect(() => {
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0
    }
  }, [page])

  const days = useMemo(() => buildRecentDays(7), [])
  const todayIso = days[days.length - 1]?.iso ?? ''
  const daySet = useMemo(() => new Set(days.map((d) => d.iso)), [days])

  /* 1. 将近 7 天自检报告按 storeId / storeName + 日期 聚合开档与收档 */
  const { cellMap, reportedStoreIds, reportedStoreNames } = useMemo(() => {
    const matcher = scopeOverride?.matchesSelfCheck ?? scope.matchesSelfCheck
    const map = new Map<string, CellState>()
    const idSet = new Set<string>()
    const nameSet = new Set<string>()
    for (const rep of allReports) {
      if (!isSelfCheckReport(rep)) continue
      if (!matcher(rep)) continue
      const day = extractIsoDay(rep.patrolDate || rep.submittedAt)
      if (!day || !daySet.has(day)) continue
      if (rep.storeId) idSet.add(rep.storeId)
      if (rep.storeName) nameSet.add(rep.storeName.trim())
      const shift = resolveShift(rep)
      const keys = [
        rep.storeId ? `id:${rep.storeId}:${day}` : '',
        rep.storeName ? `name:${rep.storeName.trim()}:${day}` : ''
      ].filter(Boolean)
      for (const k of keys) {
        const prev = map.get(k) ?? { hasOpen: false, hasClose: false }
        const openReport = shift === 'open' ? rep : prev.openReport
        const closeReport = shift === 'close' ? rep : prev.closeReport
        map.set(k, {
          openReport,
          closeReport,
          hasOpen: Boolean(openReport),
          hasClose: Boolean(closeReport)
        })
      }
    }
    return { cellMap: map, reportedStoreIds: idSet, reportedStoreNames: nameSet }
  }, [allReports, scope, scopeOverride, daySet])

  /* 2. 过滤当前权限视角下需每日自检的门店（在营门店 + 近 7 天已提交自检的门店） */
  const scopedStores = useMemo(() => {
    const candidates = allStores.filter(
      (s) =>
        s.status === '营业中' ||
        s.status === '异常' ||
        reportedStoreIds.has(s.id) ||
        reportedStoreNames.has(s.name.trim())
    )
    if (scopeOverride?.matchesStore) {
      return candidates.filter(
        (s) =>
          scopeOverride.matchesStore!(s) ||
          reportedStoreIds.has(s.id) ||
          reportedStoreNames.has(s.name.trim())
      )
    }
    if (scope.level === 'all') return candidates
    return candidates.filter((s) =>
      reportedStoreIds.has(s.id) ||
      reportedStoreNames.has(s.name.trim()) ||
      scope.matchesSelfCheck({
        id: s.id,
        storeId: s.id,
        storeName: s.name,
        region: [s.province, s.city].filter(Boolean).join(' · '),
        category: 'offline',
        inspectorName: '',
        patrolDate: todayIso,
        submittedAt: todayIso,
        checkInType: 'gps',
        photos: [],
        summary: ''
      })
    )
  }, [allStores, scope, scopeOverride, todayIso, reportedStoreIds, reportedStoreNames])

  const rows = useMemo(() => {
    return scopedStores
      .map((store) => {
        const cells = days.map((d) => {
          const hit =
            cellMap.get(`id:${store.id}:${d.iso}`) ??
            cellMap.get(`name:${store.name.trim()}:${d.iso}`) ?? {
              hasOpen: false,
              hasClose: false
            }
          return { day: d, cell: hit }
        })
        const todayCell = cells[cells.length - 1]?.cell ?? { hasOpen: false, hasClose: false }
        const todayScore = (todayCell.hasClose ? 2 : 0) + (todayCell.hasOpen ? 1 : 0)
        const hasWeeklyClose = cells.some((c) => c.cell.hasClose)
        const weekCount = cells.reduce(
          (sum, c) => sum + (c.cell.hasOpen ? 1 : 0) + (c.cell.hasClose ? 1 : 0),
          0
        )
        return { store, cells, todayCell, todayScore, hasWeeklyClose, weekCount }
      })
      .sort((a, b) => {
        if (b.todayScore !== a.todayScore) return b.todayScore - a.todayScore
        if (b.weekCount !== a.weekCount) return b.weekCount - a.weekCount
        return a.store.name.localeCompare(b.store.name, 'zh-CN')
      })
  }, [scopedStores, days, cellMap])

  const missingOpenCount = useMemo(
    () => rows.filter((r) => !r.todayCell.hasOpen).length,
    [rows]
  )
  const doneTodayCount = useMemo(
    () => rows.filter((r) => r.todayCell.hasOpen).length,
    [rows]
  )
  const hasCloseCount = useMemo(
    () => rows.filter((r) => r.hasWeeklyClose).length,
    [rows]
  )

  const visibleRows = useMemo(() => {
    if (filter === 'missing_open') return rows.filter((r) => !r.todayCell.hasOpen)
    if (filter === 'done_today') return rows.filter((r) => r.todayCell.hasOpen)
    if (filter === 'has_close') return rows.filter((r) => r.hasWeeklyClose)
    return rows
  }, [rows, filter])

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRows = useMemo(
    () => visibleRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [visibleRows, safePage]
  )

  return (
    <aside
      aria-label="门店每日自检提交矩阵"
      className="flex h-full min-w-0 flex-col rounded-[22px] bg-[var(--surface)] p-4 shadow-[0_14px_36px_-14px_rgba(15,23,42,0.10)] sm:p-6 dark:bg-[#141519] dark:shadow-[0_18px_44px_-16px_rgba(0,0,0,0.65)]"
    >
      {/* 顶栏：极简标题 + 参考图同款色阶图例 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Ico name="calendar" size={18} className="text-[#3B82F6] dark:text-[#60A5FA]" />
          <h3 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--min-ink)]">
            每日自检监控
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-medium text-[var(--min-ink-3)]">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[4px] bg-[#E8EEF7] dark:bg-[#1E2433]" />
            <span>未交</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[4px] bg-[#3B82F6]" />
            <span>自检</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-[4px] bg-[#1D4ED8]" />
            <span>周清</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
            <span>已确认</span>
          </span>
        </div>
      </div>

      {/* 极简筛选胶囊 */}
      <div className="mt-4 max-w-full overflow-x-auto">
        <div className="inline-flex items-center rounded-[10px] bg-[var(--neutral-1)] p-0.5 dark:bg-white/[0.04]">
          {(
            [
              { key: 'all', label: `全部 ${rows.length}` },
              { key: 'missing_open', label: `今日未交 ${missingOpenCount}` },
              { key: 'done_today', label: `今日已交 ${doneTodayCount}` },
              { key: 'has_close', label: `已交周清 ${hasCloseCount}` }
            ] as const
          ).map((item) => {
            const active = filter === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`shrink-0 cursor-pointer whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--min-ink)] shadow-[0_1px_3px_rgba(15,23,42,0.08)] dark:bg-[#222633] dark:text-white dark:shadow-none'
                    : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink-2)]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* 列头与热力矩阵主体（小屏支持横向轻滑，四周预留呼吸间距避免选中外圈与缩放被裁切） */}
      <div
        ref={listScrollRef}
        className="-mx-1.5 mt-4 max-h-[420px] min-h-0 flex-1 overflow-x-auto overflow-y-auto px-1.5 py-1.5 xl:max-h-none"
      >
        <div className="min-w-[300px] space-y-2">
          <div className="grid grid-cols-[84px_repeat(7,minmax(28px,1fr))] items-center gap-1.5 text-center text-[11px] font-medium text-[var(--min-ink-3)] sm:grid-cols-[114px_repeat(7,minmax(0,1fr))] sm:gap-2">
            <span className="text-left">门店</span>
            {days.map((d) => (
              <span
                key={d.iso}
                className={
                  d.isToday
                    ? 'whitespace-nowrap font-semibold text-[#2563EB] dark:text-[#60A5FA]'
                    : 'whitespace-nowrap font-mono tabular-nums'
                }
              >
                <span className="sm:hidden">{d.shortLabel}</span>
                <span className="hidden sm:inline">{d.label}</span>
              </span>
            ))}
          </div>

          {visibleRows.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-[14px] bg-[var(--neutral-1)]/70 text-[12.5px] text-[var(--min-ink-3)] dark:bg-white/[0.03]">
              {filter === 'missing_open'
                ? '今日全部门店已提交每日自检'
                : filter === 'done_today'
                  ? '今日暂无已提交门店'
                  : filter === 'has_close'
                    ? '近 7 天暂无已交周清门店'
                    : '当前范围暂无在营门店'}
            </div>
          ) : (
            pagedRows.map(({ store, cells }) => (
              <div
                key={store.id}
                className="grid grid-cols-[84px_repeat(7,minmax(28px,1fr))] items-center gap-1.5 sm:grid-cols-[114px_repeat(7,minmax(0,1fr))] sm:gap-2"
            >
              <span
                title={store.name}
                className="truncate pr-1 text-left text-[12px] font-medium text-[var(--min-ink-2)]"
              >
                {store.name}
              </span>
              {cells.map(({ day, cell }) => {
                const noneDone = !cell.hasOpen && !cell.hasClose
                const openConfirmed = Boolean(cell.openReport?.supervisorConfirmedAt)
                const closeConfirmed = Boolean(cell.closeReport?.supervisorConfirmedAt)
                const allConfirmed =
                  !noneDone && (!cell.hasOpen || openConfirmed) && (!cell.hasClose || closeConfirmed)
                const isPinned =
                  pinnedCellKey?.storeId === store.id && pinnedCellKey?.dayIso === day.iso

                return (
                  <button
                    key={day.iso}
                    type="button"
                    aria-label={`${store.name} ${day.iso} ${statusSummaryOf(cell)}`}
                    onClick={() => {
                      setPinnedCellKey({
                        storeId: store.id,
                        storeName: store.name,
                        dayIso: day.iso
                      })
                      setHovered({
                        storeName: store.name,
                        dayIso: day.iso,
                        cell
                      })
                    }}
                    onMouseEnter={() =>
                      setHovered({
                        storeName: store.name,
                        dayIso: day.iso,
                        cell
                      })
                    }
                    onFocus={() =>
                      setHovered({
                        storeName: store.name,
                        dayIso: day.iso,
                        cell
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                    className={`relative h-8 w-full cursor-pointer rounded-[9px] transition-all duration-150 hover:scale-[1.04] hover:brightness-110 active:scale-[0.96] sm:h-[34px] sm:rounded-[10px] ${
                      isPinned ? 'ring-2 ring-[var(--primary)]/50' : ''
                    } ${
                      cell.hasClose
                        ? 'bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                        : cell.hasOpen
                          ? 'bg-gradient-to-b from-[#60A5FA] to-[#3B82F6] shadow-[inset_0_1px_0_rgba(255,255,255,0.32)]'
                          : 'bg-[#EAF0F8] shadow-[inset_0_1px_1px_rgba(15,23,42,0.04)] dark:bg-[#1D2230] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                    }`}
                  >
                    {allConfirmed ? (
                      <span
                        title="督导已确认"
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EF4444] ring-[1.5px] ring-white"
                      />
                    ) : null}
                  </button>
                )
              })}
              </div>
            ))
          )}
        </div>
      </div>

      {/* 底部悬停/点击详情条（支持督导一键确认开档/收档） */}
      {(() => {
        const activeInfo = pinnedCellKey
          ? {
              storeName: pinnedCellKey.storeName,
              dayIso: pinnedCellKey.dayIso,
              cell:
                cellMap.get(`id:${pinnedCellKey.storeId}:${pinnedCellKey.dayIso}`) ??
                cellMap.get(`name:${pinnedCellKey.storeName.trim()}:${pinnedCellKey.dayIso}`) ?? {
                  hasOpen: false,
                  hasClose: false
                }
            }
          : hovered
        const supervisorName = session?.displayName || session?.username || '区域督导'
        return (
          <div className="mt-4 flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-[11px] bg-[var(--neutral-1)]/85 px-3.5 py-2 text-[11.5px] dark:bg-white/[0.04]">
            {activeInfo ? (
              <>
                <div className="min-w-0">
                  <span className="truncate font-semibold text-[var(--min-ink)]">
                    {activeInfo.storeName} · {activeInfo.dayIso}
                  </span>
                  <span className="ml-2 font-medium text-[var(--min-ink-2)]">
                    {statusSummaryOf(activeInfo.cell)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {activeInfo.cell.openReport && !activeInfo.cell.openReport.supervisorConfirmedAt ? (
                    <button
                      type="button"
                      onClick={() => {
                        confirmSelfCheckReport(activeInfo.cell.openReport!.id, supervisorName)
                        toast(`已确认「${activeInfo.storeName}」每日自检`, 'success')
                      }}
                      className="rounded-full bg-[var(--primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary-foreground)] transition active:scale-95"
                    >
                      确认自检
                    </button>
                  ) : null}
                  {activeInfo.cell.closeReport && !activeInfo.cell.closeReport.supervisorConfirmedAt ? (
                    <button
                      type="button"
                      onClick={() => {
                        confirmSelfCheckReport(activeInfo.cell.closeReport!.id, supervisorName)
                        toast(`已确认「${activeInfo.storeName}」周清`, 'success')
                      }}
                      className="rounded-full bg-[var(--primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--primary-foreground)] transition active:scale-95"
                    >
                      确认周清
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <span className="text-[var(--min-ink-3)]">点击色块查看或确认每日自检/周清</span>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                  今日已交 {doneTodayCount}/{rows.length}
                </span>
              </>
            )}
          </div>
        )
      })()}

      {/* 底部紧凑分页栏 */}
      {totalPages > 1 ? (
        <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px] text-[var(--min-ink-3)]">
          <span className="font-mono tabular-nums">
            第 {safePage} / {totalPages} 页 · 共 {visibleRows.length} 店
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-7 cursor-pointer items-center rounded-[8px] bg-[var(--neutral-1)] px-2.5 text-[11.5px] font-semibold text-[var(--min-ink)] transition hover:text-[var(--primary)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35 dark:bg-white/[0.06]"
            >
              上一页
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-7 cursor-pointer items-center rounded-[8px] bg-[var(--neutral-1)] px-2.5 text-[11.5px] font-semibold text-[var(--min-ink)] transition hover:text-[var(--primary)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-35 dark:bg-white/[0.06]"
            >
              下一页
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  )
}

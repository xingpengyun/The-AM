import { useEffect, useMemo, useRef, useState } from 'react'
import { ContextMeter } from '@/components/ContextMeter'
import Ico from '@/components/Ico'
import {
  isSelfCheckReport,
  usePatrolAccessScope,
  usePatrolReports
} from '@/data/patrol-reports'

export type IssueRangeOption = '7d' | '30d' | '90d'

const ISSUE_RANGE_LABELS: Record<IssueRangeOption, string> = {
  '7d': '近 7 天',
  '30d': '近 30 天',
  '90d': '近一季度'
}

const MAX_CHART_ITEMS = 7

interface DropdownOption<T extends string> {
  value: T
  label: string
}

function LocalDropdown<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: Array<DropdownOption<T>>
  onChange: (val: T) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const currentLabel = options.find((o) => o.value === value)?.label ?? value

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-col items-start rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--neutral-3)]/70 active:scale-[0.985]"
      >
        <span className="text-[10.5px] font-medium text-[var(--ink-3)]">{label}</span>
        <span className="mt-0.5 flex w-full items-center justify-between gap-1 text-[12px] font-semibold text-[var(--ink)]">
          <span className="truncate">{currentLabel}</span>
          <Ico
            name="chevron-down"
            size={11}
            className={`shrink-0 text-[var(--ink-3)] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 max-h-[240px] min-w-[168px] overflow-y-auto rounded-xl bg-[var(--neutral-2)] p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.28)] ring-1 ring-[var(--neutral-7)]">
          {options.map((opt) => {
            const active = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                  active
                    ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                    : 'text-[var(--ink)] hover:bg-[var(--neutral-3)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function formatCutoffIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - (days - 1))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function extractProvinceRegion(region?: string): string {
  const clean = (region ?? '').trim()
  if (!clean) return '未分区'
  return clean.split(/[·/]/)[0]?.trim() || clean
}

function extractMajorGroup(group?: string): string {
  const clean = (group ?? '').trim()
  if (!clean) return '未分类'
  return clean.split(/[·/]/)[0]?.trim() || clean
}

function shortRegionName(name: string): string {
  return name.replace(/(省|市|壮族自治区|维吾尔自治区|回族自治区|自治区)$/, '') || name
}

function shortAxisLabel(title: string): string {
  return title.length > 4 ? `${title.slice(0, 4)}…` : title
}

interface AggregatedIssueItem {
  title: string
  group: string
  majorGroup: string
  count: number
  stores: Set<string>
  regionCounts: Map<string, number>
  topRegions: Array<{ name: string; count: number }>
  records: Array<{
    reportId: string
    storeName: string
    region: string
    province: string
    date: string
    inspectorName: string
    note?: string
  }>
}

interface ChartNode {
  key: string
  fullLabel: string
  shortLabel: string
  count: number
  subRegions?: Array<{ name: string; count: number }>
}

export default function ComplianceIssueFrequencyPanel({
  range,
  onRangeChange,
  onSelectStore
}: {
  range: IssueRangeOption
  onRangeChange: (val: IssueRangeOption) => void
  onSelectStore?: (storeName: string, reportId?: string) => void
}) {
  const scope = usePatrolAccessScope()
  const patrolReports = usePatrolReports()
  const [regionFilter, setRegionFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [itemFilter, setItemFilter] = useState<string>('all')
  const [detailRegionFilter, setDetailRegionFilter] = useState<string>('all')

  const rangeDays = range === '7d' ? 7 : range === '90d' ? 90 : 30

  const scopedOfflineReports = useMemo(() => {
    const cutoff = formatCutoffIso(rangeDays)
    return patrolReports.filter((rep) => {
      if (rep.category !== 'offline' || isSelfCheckReport(rep)) return false
      if (!scope.matchesReport(rep)) return false
      const d = (rep.patrolDate || rep.submittedAt.slice(0, 10)).slice(0, 10)
      return d >= cutoff
    })
  }, [patrolReports, scope, rangeDays])

  const {
    regionOptions,
    categoryOptions,
    rankedItems,
    itemOptions,
    totalHits,
    affectedStoreCount,
    topRegionOverall
  } = useMemo(() => {
    const allRegionHits = new Map<string, number>()
    const allCategoryHits = new Map<string, number>()
    const filteredRegionHits = new Map<string, number>()
    const aggMap = new Map<string, AggregatedIssueItem>()
    const allStores = new Set<string>()
    let hits = 0

    for (const rep of scopedOfflineReports) {
      const dateStr = (rep.patrolDate || rep.submittedAt.slice(0, 10)).slice(0, 10)
      const province = extractProvinceRegion(rep.region)

      for (const item of rep.checklist ?? []) {
        const isFailed =
          !item.notApplicable &&
          (!item.passed || (item.selectedScore !== undefined && item.selectedScore < 0))
        if (!isFailed) continue

        const major = extractMajorGroup(item.group)
        allRegionHits.set(province, (allRegionHits.get(province) ?? 0) + 1)
        if (regionFilter !== 'all' && province !== regionFilter) continue

        allCategoryHits.set(major, (allCategoryHits.get(major) ?? 0) + 1)
        if (categoryFilter !== 'all' && major !== categoryFilter) continue

        const title = item.title.trim() || '未命名检查项'
        hits += 1
        allStores.add(rep.storeName)
        filteredRegionHits.set(province, (filteredRegionHits.get(province) ?? 0) + 1)

        const existing = aggMap.get(title) ?? {
          title,
          group: (item.group ?? '').trim() || major,
          majorGroup: major,
          count: 0,
          stores: new Set<string>(),
          regionCounts: new Map<string, number>(),
          topRegions: [],
          records: []
        }
        existing.count += 1
        existing.stores.add(rep.storeName)
        existing.regionCounts.set(province, (existing.regionCounts.get(province) ?? 0) + 1)
        existing.records.push({
          reportId: rep.id,
          storeName: rep.storeName,
          region: rep.region || province,
          province,
          date: dateStr,
          inspectorName: rep.inspectorName,
          note: item.note?.trim() || undefined
        })
        aggMap.set(title, existing)
      }
    }

    const sorted = Array.from(aggMap.values())
      .map((entry) => ({
        ...entry,
        topRegions: Array.from(entry.regionCounts.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
        records: [...entry.records].sort((a, b) => b.date.localeCompare(a.date))
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count
        return b.stores.size - a.stores.size
      })

    const rOpts: Array<DropdownOption<string>> = [
      { value: 'all', label: '全部区域' },
      ...Array.from(allRegionHits.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([prov, cnt]) => ({
          value: prov,
          label: `${shortRegionName(prov)}（${cnt}次）`
        }))
    ]

    const cOpts: Array<DropdownOption<string>> = [
      { value: 'all', label: '全部大类' },
      ...Array.from(allCategoryHits.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([cat, cnt]) => ({
          value: cat,
          label: `${cat}（${cnt}次）`
        }))
    ]

    const iOpts: Array<DropdownOption<string>> = [
      { value: 'all', label: '全部问题项' },
      ...sorted.map((it, idx) => ({
        value: it.title,
        label: `${String(idx + 1).padStart(2, '0')} ${it.title}（${it.count}次）`
      }))
    ]

    const topRegEntry = Array.from(filteredRegionHits.entries()).sort((a, b) => b[1] - a[1])[0]

    return {
      regionOptions: rOpts,
      categoryOptions: cOpts,
      rankedItems: sorted,
      itemOptions: iOpts,
      totalHits: hits,
      affectedStoreCount: allStores.size,
      topRegionOverall: topRegEntry ? { name: topRegEntry[0], count: topRegEntry[1] } : null
    }
  }, [scopedOfflineReports, regionFilter, categoryFilter])

  /* 切换大类/区域/时间后，若当前具体问题项已不存在则回退为全部问题项 */
  const effectiveItemFilter =
    itemFilter === 'all' || rankedItems.some((it) => it.title === itemFilter)
      ? itemFilter
      : 'all'

  useEffect(() => {
    setDetailRegionFilter('all')
  }, [effectiveItemFilter, categoryFilter, regionFilter, range])

  const topItem = rankedItems[0] ?? null
  const activeItem =
    effectiveItemFilter !== 'all'
      ? (rankedItems.find((i) => i.title === effectiveItemFilter) ?? topItem)
      : topItem

  const isSingleItemMode = effectiveItemFilter !== 'all' && Boolean(activeItem)

  const activeRecords = useMemo(() => {
    if (!activeItem) return []
    if (detailRegionFilter === 'all') return activeItem.records
    return activeItem.records.filter((r) => r.province === detailRegionFilter)
  }, [activeItem, detailRegionFilter])

  /* 智能曲线节点：看全部/大类时按具体问题项排行；选定单项时按高发区域排行 */
  const chartNodes = useMemo<ChartNode[]>(() => {
    if (isSingleItemMode && activeItem) {
      return activeItem.topRegions.slice(0, MAX_CHART_ITEMS).map((reg) => ({
        key: reg.name,
        fullLabel: reg.name,
        shortLabel: shortRegionName(reg.name),
        count: reg.count
      }))
    }
    return rankedItems.slice(0, MAX_CHART_ITEMS).map((it) => ({
      key: it.title,
      fullLabel: it.title,
      shortLabel: shortAxisLabel(it.title),
      count: it.count,
      subRegions: it.topRegions
    }))
  }, [isSingleItemMode, activeItem, rankedItems])

  const heroDenominator = isSingleItemMode && activeItem ? activeItem.count : totalHits

  const meterItems = useMemo(
    () =>
      chartNodes.map((node) => ({
        id: node.key,
        name: isSingleItemMode ? shortRegionName(node.fullLabel) : node.shortLabel,
        value: node.count
      })),
    [chartNodes, isSingleItemMode]
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 2×2 筛选条：日期范围 / 区域筛选 + 大类筛选 / 具体问题项 */}
      <div className="divide-y divide-[var(--line-soft)] border-b border-[var(--line-soft)]">
        <div className="grid grid-cols-2 divide-x divide-[var(--line-soft)] px-2 py-1">
          <LocalDropdown
            label="日期范围"
            value={range}
            options={[
              { value: '7d', label: ISSUE_RANGE_LABELS['7d'] },
              { value: '30d', label: ISSUE_RANGE_LABELS['30d'] },
              { value: '90d', label: ISSUE_RANGE_LABELS['90d'] }
            ]}
            onChange={onRangeChange}
          />
          <LocalDropdown
            label="区域筛选"
            value={regionFilter}
            options={regionOptions}
            onChange={setRegionFilter}
          />
        </div>
        <div className="grid grid-cols-2 divide-x divide-[var(--line-soft)] px-2 py-1">
          <LocalDropdown
            label="大类筛选"
            value={categoryFilter}
            options={categoryOptions}
            onChange={(val) => {
              setCategoryFilter(val)
              setItemFilter('all')
            }}
          />
          <LocalDropdown
            label="具体问题项"
            value={effectiveItemFilter}
            options={itemOptions}
            onChange={setItemFilter}
          />
        </div>
      </div>

      {/* ContextMeter 风格：滚轮大数字 + 分段占比条 / 点阵 + 联动标签 */}
      <div className="relative p-3">
        {chartNodes.length === 0 ? (
          <div className="flex min-h-[176px] flex-col items-center justify-center rounded-[20px] bg-[var(--neutral-1)] px-4 py-10 text-center">
            <div className="mb-2 grid h-10 w-10 place-items-center rounded-2xl bg-[var(--neutral-3)] text-[var(--ink-3)]">
              <Ico name="pulse" size={18} />
            </div>
            <p className="text-[13px] font-semibold text-[var(--ink)]">当前筛选暂无异常问题</p>
          </div>
        ) : (
          <ContextMeter
            fluid
            showStyleToggle
            style="Bar"
            title={
              isSingleItemMode && activeItem
                ? `${activeItem.title}`
                : `${regionFilter === 'all' ? ISSUE_RANGE_LABELS[range] : `${shortRegionName(regionFilter)} · ${ISSUE_RANGE_LABELS[range]}`}高频异常`
            }
            items={meterItems}
            total={heroDenominator}
            totalLabel={
              isSingleItemMode && activeItem
                ? `次 · 占比 ${totalHits > 0 ? Math.round((activeItem.count / totalHits) * 100) : 0}%`
                : `次 · 共 ${rankedItems.length} 类`
            }
            formatValue={(v) => `${Math.round(v)}`}
            selectedId={
              isSingleItemMode
                ? (detailRegionFilter === 'all' ? null : detailRegionFilter)
                : null
            }
            onSelect={(id) => {
              if (isSingleItemMode) {
                setDetailRegionFilter((prev) => (prev === id ? 'all' : id))
              } else {
                setItemFilter(id)
              }
            }}
          />
        )}
      </div>

      {/* 选中问题的区域分布 + 门店明细 */}
      {activeItem ? (
        <div className="space-y-2 border-t border-[var(--line-soft)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-[12px] font-bold text-[var(--ink)]">
              「{activeItem.title}」涉及门店
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {isSingleItemMode && detailRegionFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setDetailRegionFilter('all')}
                  className="cursor-pointer rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)] transition hover:text-[var(--ink)]"
                >
                  显示全部
                </button>
              ) : null}
              <span className="text-[11px] tabular-nums text-[var(--ink-3)]">
                {activeRecords.length} 条 / {activeItem.count} 次
              </span>
            </div>
          </div>

          {!isSingleItemMode && activeItem.topRegions.length > 1 ? (
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setDetailRegionFilter('all')}
                className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums transition ${
                  detailRegionFilter === 'all'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--neutral-3)]/80 text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                全部 {activeItem.count}
              </button>
              {activeItem.topRegions.map((reg) => {
                const active = detailRegionFilter === reg.name
                return (
                  <button
                    key={reg.name}
                    type="button"
                    onClick={() => setDetailRegionFilter(reg.name)}
                    className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums transition ${
                      active
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--neutral-3)]/80 text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {shortRegionName(reg.name)} {reg.count}
                  </button>
                )
              })}
            </div>
          ) : null}

          <div className="max-h-[150px] space-y-1.5 overflow-y-auto">
            {activeRecords.map((rec, idx) => (
              <button
                key={`${rec.storeName}-${rec.date}-${idx}`}
                type="button"
                onClick={() => onSelectStore?.(rec.storeName, rec.reportId)}
                className="w-full cursor-pointer rounded-xl bg-[var(--neutral-3)]/70 px-2.5 py-1.5 text-left text-[11.5px] transition hover:bg-[var(--neutral-3)] active:scale-[0.99]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium text-[var(--ink)]">{rec.storeName}</span>
                    <span className="shrink-0 rounded-full bg-[var(--neutral-2)] px-1.5 py-0.2 text-[10px] text-[var(--ink-3)]">
                      {shortRegionName(rec.province)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-mono text-[10.5px] tabular-nums text-[var(--ink-3)]">
                      {rec.date}
                    </span>
                    {onSelectStore ? (
                      <Ico name="chevron-right" size={11} className="text-[var(--ink-3)]" />
                    ) : null}
                  </div>
                </div>
                {rec.note ? (
                  <p className="mt-0.5 line-clamp-1 text-[10.5px] text-[var(--ink-3)]">
                    {rec.note}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 底部 4 列汇总 KPI */}
      <div className="mt-auto grid grid-cols-2 divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">异常总次数</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
            {totalHits}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">最高频次数</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[#F43F5E]">
            {topItem ? `${topItem.count} 次` : '0 次'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">最高发区域</div>
          <div className="mt-0.5 truncate text-[14px] font-bold text-[var(--ink)]">
            {isSingleItemMode && activeItem?.topRegions[0]
              ? shortRegionName(activeItem.topRegions[0].name)
              : topRegionOverall
                ? shortRegionName(topRegionOverall.name)
                : '—'}
          </div>
        </div>
        <div className="px-3 py-2.5">
          <div className="text-[10.5px] text-[var(--ink-3)]">涉及门店</div>
          <div className="mt-0.5 font-mono text-[15px] font-bold tabular-nums text-[var(--ink)]">
            {isSingleItemMode && activeItem ? activeItem.stores.size : affectedStoreCount} 家
          </div>
        </div>
      </div>
    </div>
  )
}

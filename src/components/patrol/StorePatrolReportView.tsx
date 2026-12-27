import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import { BudgetDonut, type BudgetDonutCategory } from '@/components/BudgetDonut'
import type { RadarAxisItem } from '@/components/patrol/PatrolDimensionRadar'
import type { PatrolChecklistItem, PatrolReportRecord } from '@/data/patrol-reports'

export interface StorePatrolReportViewProps {
  reports: PatrolReportRecord[]
  onBack: () => void
}

function calcBucketRatio(items: PatrolChecklistItem[]): {
  earned: number
  max: number
  percent: number
} {
  if (items.length === 0) return { earned: 0, max: 0, percent: 100 }
  let earned = 0
  let max = 0
  for (const item of items) {
    if (item.notApplicable) continue
    const maxPos =
      item.scoreOptions && item.scoreOptions.length > 0
        ? Math.max(0, ...item.scoreOptions.filter((v) => v > 0))
        : 1
    if (maxPos > 0) {
      max += maxPos
      if (item.selectedScore !== undefined) {
        earned += Math.max(0, item.selectedScore)
      } else {
        earned += item.passed ? maxPos : 0
      }
    }
  }
  const percent = max > 0 ? Math.round((earned / max) * 100) : 100
  return { earned, max, percent }
}

function computeReportDimensions(rep: PatrolReportRecord): {
  overallAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]
  qscSubAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]
  failedItems: PatrolChecklistItem[]
} {
  const list = rep.checklist ?? []
  const failedItems = list.filter((c) => !c.passed && !c.notApplicable)

  const qscItems = list.filter((c) => c.group.startsWith('QSC管控'))
  const storageItems = list.filter((c) => c.group.startsWith('储存规范'))
  const foodItems = list.filter((c) => c.group.startsWith('食安管理'))
  const redlineItems = list.filter((c) => c.group.startsWith('企业红线'))

  const fallbackPct = rep.score !== undefined ? Math.max(0, Math.min(100, rep.score)) : 100

  const qscStat =
    qscItems.length > 0
      ? calcBucketRatio(qscItems)
      : { earned: Math.round((fallbackPct / 100) * 46), max: 46, percent: fallbackPct }
  const storageStat =
    storageItems.length > 0
      ? calcBucketRatio(storageItems)
      : { earned: Math.round((fallbackPct / 100) * 18), max: 18, percent: fallbackPct }
  const foodStat =
    foodItems.length > 0
      ? calcBucketRatio(foodItems)
      : { earned: Math.round((fallbackPct / 100) * 36), max: 36, percent: fallbackPct }
  const redlineFailedCount = redlineItems.filter((c) => !c.passed && !c.notApplicable).length
  const redlineViolated = redlineFailedCount > 0 || rep.score === 0

  const overallAxes: [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem] = [
    {
      label: 'QSC管控',
      percent: qscStat.percent,
      valueText: `${qscStat.earned}/${qscStat.max}`
    },
    {
      label: '储存规范',
      percent: storageStat.percent,
      valueText: `${storageStat.earned}/${storageStat.max}`
    },
    {
      label: '食安管理',
      percent: foodStat.percent,
      valueText: `${foodStat.earned}/${foodStat.max}`
    },
    {
      label: '企业红线',
      percent: redlineViolated ? 0 : 100,
      valueText: redlineViolated ? `违规 ${Math.max(1, redlineFailedCount)} 项` : '合规',
      danger: redlineViolated
    }
  ]

  const matchSub = (keywords: string[]) =>
    qscItems.filter((c) => keywords.some((kw) => c.group.includes(kw)))

  const subDefs: Array<{ label: string; keys: string[]; defaultMax: number }> = [
    { label: '品牌形象', keys: ['品牌形象'], defaultMax: 7 },
    { label: '菜品制作标准', keys: ['菜品制作标准', 'Q 品质'], defaultMax: 20 },
    { label: '服务规范', keys: ['服务规范', 'S 服务'], defaultMax: 9 },
    { label: '卫生', keys: ['卫生', 'C 卫生'], defaultMax: 10 }
  ]

  const qscSubAxes = subDefs.map((def) => {
    const subItems = matchSub(def.keys)
    const stat =
      subItems.length > 0
        ? calcBucketRatio(subItems)
        : {
            earned: Math.round((qscStat.percent / 100) * def.defaultMax),
            max: def.defaultMax,
            percent: qscStat.percent
          }
    return {
      label: def.label,
      percent: stat.percent,
      valueText: `${stat.earned}/${stat.max}`
    }
  }) as [RadarAxisItem, RadarAxisItem, RadarAxisItem, RadarAxisItem]

  return { overallAxes, qscSubAxes, failedItems }
}

export function StorePatrolReportView({ reports, onBack }: StorePatrolReportViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null)

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedId) ?? null,
    [reports, selectedId]
  )

  if (selectedReport) {
    const { overallAxes, qscSubAxes, failedItems } = computeReportDimensions(selectedReport)
    const score = selectedReport.score ?? 0

    return (
      <div className="space-y-3.5 pt-1 pb-4">
        {/* 详情顶栏 */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ios-surface)] px-3 text-[12.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
          >
            <Ico name="chevron-left" size={14} />
            <span>返回列表</span>
          </button>
          <span className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">巡检报告详情</span>
          <span className="rounded-full bg-[var(--ios-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-ink-3)]">
            只读
          </span>
        </div>

        {/* 报告总览头卡 */}
        <div className="ios-card rounded-[20px] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[15.5px] font-bold text-[var(--ios-ink)]">
                {selectedReport.storeName}
              </p>
              <p className="mt-1 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                督导：{selectedReport.inspectorName} · {selectedReport.patrolDate}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 font-mono text-[14px] font-bold tabular-nums ${
                score >= 90
                  ? 'bg-emerald-500/14 text-emerald-500'
                  : score >= 80
                    ? 'bg-amber-500/14 text-amber-500'
                    : 'bg-rose-500/14 text-rose-500'
              }`}
            >
              {score} 分
            </span>
          </div>
          {selectedReport.summary ? (
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--ios-ink-2)]">
              {selectedReport.summary}
            </p>
          ) : null}
        </div>

        {/* 整体维度评分 + QSC 管控四分级：手机端保持黄金单卡比例，宽屏双列并排 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <BudgetDonut
            depth={24}
            title="整体维度评分"
            totalText={`${score}分`}
            items={
              [
                {
                  name: overallAxes[0].label,
                  amount: Math.max(4, Number(overallAxes[0].valueText.split('/')[0]) || 44),
                  hue: '#3d7bff',
                  displayValue: overallAxes[0].valueText,
                  badgeText: overallAxes[0].valueText
                },
                {
                  name: overallAxes[1].label,
                  amount: Math.max(4, Number(overallAxes[1].valueText.split('/')[0]) || 17),
                  hue: '#c86ff0',
                  displayValue: overallAxes[1].valueText,
                  badgeText: overallAxes[1].valueText
                },
                {
                  name: overallAxes[2].label,
                  amount: Math.max(4, Number(overallAxes[2].valueText.split('/')[0]) || 34),
                  hue: '#ffb224',
                  displayValue: overallAxes[2].valueText,
                  badgeText: overallAxes[2].valueText
                },
                {
                  name: overallAxes[3].label,
                  amount: overallAxes[3].danger ? 14 : 12,
                  hue: overallAxes[3].danger ? '#e5484d' : '#38bdf8',
                  displayValue: overallAxes[3].valueText,
                  badgeText: overallAxes[3].valueText
                }
              ] satisfies BudgetDonutCategory[]
            }
          />

          <BudgetDonut
            depth={24}
            title="QSC 管控四分级"
            totalText={overallAxes[0].valueText}
            items={
              [
                {
                  name: qscSubAxes[1].label,
                  amount: Math.max(3, Number(qscSubAxes[1].valueText.split('/')[0]) || 19),
                  hue: '#3d7bff',
                  displayValue: qscSubAxes[1].valueText,
                  badgeText: qscSubAxes[1].valueText
                },
                {
                  name: qscSubAxes[3].label,
                  amount: Math.max(3, Number(qscSubAxes[3].valueText.split('/')[0]) || 9),
                  hue: '#c86ff0',
                  displayValue: qscSubAxes[3].valueText,
                  badgeText: qscSubAxes[3].valueText
                },
                {
                  name: qscSubAxes[2].label,
                  amount: Math.max(3, Number(qscSubAxes[2].valueText.split('/')[0]) || 8),
                  hue: '#ffb224',
                  displayValue: qscSubAxes[2].valueText,
                  badgeText: qscSubAxes[2].valueText
                },
                {
                  name: qscSubAxes[0].label,
                  amount: Math.max(3, Number(qscSubAxes[0].valueText.split('/')[0]) || 6),
                  hue: '#38bdf8',
                  displayValue: qscSubAxes[0].valueText,
                  badgeText: qscSubAxes[0].valueText
                }
              ] satisfies BudgetDonutCategory[]
            }
          />
        </div>

        {/* 需要整改的地方 */}
        <div className="ios-card space-y-3 rounded-[20px] p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">待整改事项</h4>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                failedItems.length > 0 || selectedReport.issues
                  ? 'bg-rose-500/14 text-rose-500'
                  : 'bg-emerald-500/14 text-emerald-500'
              }`}
            >
              {failedItems.length > 0 ? `${failedItems.length} 项` : '无扣分项'}
            </span>
          </div>

          {failedItems.length > 0 ? (
            <div className="divide-y divide-[var(--ios-border)]">
              {failedItems.map((item, idx) => (
                <div key={item.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--ios-ink-3)]">
                      {String(idx + 1).padStart(2, '0')} · {item.group}
                    </span>
                    <span className="rounded-full bg-rose-500/14 px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-rose-500">
                      {item.group.includes('企业红线')
                        ? '红线违规'
                        : item.selectedScore !== undefined
                          ? `${item.selectedScore}分`
                          : '异常'}
                    </span>
                  </div>
                  <p className="text-[13.5px] font-semibold text-[var(--ios-ink)]">
                    {item.title}
                  </p>
                  {item.note ? (
                    <p className="text-[12px] leading-relaxed text-rose-500/90 dark:text-rose-300">
                      {item.note}
                    </p>
                  ) : null}
                  {item.photos && item.photos.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.photos.map((src, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => setLightboxPhoto(src)}
                          className="h-14 w-14 overflow-hidden rounded-[10px] bg-[var(--ios-surface-2)]"
                        >
                          <img
                            src={src}
                            alt={`整改照片 ${pIdx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : selectedReport.issues?.trim() ? (
            <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-rose-500/90 dark:text-rose-300">
              {selectedReport.issues}
            </p>
          ) : (
            <p className="py-2 text-[12.5px] text-[var(--ios-ink-3)]">
              本次巡检各项均达标，无需整改。
            </p>
          )}
        </div>

        {/* 现场照片（若有） */}
        {selectedReport.photos.length > 0 ? (
          <div className="ios-card space-y-2.5 rounded-[20px] p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-[13.5px] font-bold text-[var(--ios-ink)]">巡检现场照片</h4>
              <span className="font-mono text-[11px] tabular-nums text-[var(--ios-ink-3)]">
                {selectedReport.photos.length} 张
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {selectedReport.photos.map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightboxPhoto(src)}
                  className="aspect-square overflow-hidden rounded-[12px] bg-[var(--ios-surface-2)]"
                >
                  <img
                    src={src}
                    alt={`现场照片 ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {typeof document !== 'undefined' && lightboxPhoto
          ? createPortal(
              <div
                onClick={() => setLightboxPhoto(null)}
                className="fixed inset-0 z-[160] flex items-center justify-center bg-black/82 p-4 backdrop-blur-xs"
              >
                <img
                  src={lightboxPhoto}
                  alt="现场照片大图"
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
                />
              </div>,
              document.body
            )
          : null}
      </div>
    )
  }

  return (
    <div className="space-y-3.5 pt-1 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ios-surface)] px-3 text-[12.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
        >
          <Ico name="chevron-left" size={14} />
          <span>返回</span>
        </button>
        <span className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">巡检报告</span>
        <span className="font-mono text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
          {reports.length} 份
        </span>
      </div>

      {reports.length === 0 ? (
        <div className="ios-card rounded-[20px] px-5 py-12 text-center text-[13px] text-[var(--ios-ink-3)]">
          暂无督导提交的线下巡检报告
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((rep) => {
            const failedCount = (rep.checklist ?? []).filter(
              (c) => !c.passed && !c.notApplicable
            ).length
            const score = rep.score ?? 0
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedId(rep.id)}
                className="ios-card block w-full space-y-2 rounded-[20px] p-4 text-left transition active:scale-[0.985]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">
                      {rep.storeName}
                    </p>
                    <p className="mt-0.5 text-[11.5px] tabular-nums text-[var(--ios-ink-3)]">
                      督导：{rep.inspectorName} · {rep.patrolDate}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[12.5px] font-bold tabular-nums ${
                      score >= 90
                        ? 'bg-emerald-500/14 text-emerald-500'
                        : score >= 80
                          ? 'bg-amber-500/14 text-amber-500'
                          : 'bg-rose-500/14 text-rose-500'
                    }`}
                  >
                    {score} 分
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11.5px] text-[var(--ios-ink-2)]">
                  <span>
                    {failedCount > 0 ? `待整改 ${failedCount} 项` : '全项达标'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary,#4f46e5)]">
                    <span>查看维度图与详情</span>
                    <Ico name="chevron-right" size={13} />
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

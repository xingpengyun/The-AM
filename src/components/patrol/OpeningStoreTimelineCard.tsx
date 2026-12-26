import { useState } from 'react'
import Ico from '@/components/Ico'
import type {
  OpeningDayKey,
  PatrolCheckInType,
  PatrolReportRecord
} from '@/data/patrol-reports'

export const OPENING_TIMELINE_NODES: Array<{
  key: OpeningDayKey
  index: number
  label: string
}> = [
  { key: 'pre', index: 1, label: '前置' },
  { key: 'day1', index: 2, label: '下店前' },
  { key: 'day2', index: 3, label: '开业' },
  { key: 'day3', index: 4, label: '第二天' },
  { key: 'wrap', index: 5, label: '离店收尾' }
]

export interface OpeningStoreGroup {
  kind: 'opening_group'
  id: string
  storeName: string
  region: string
  inspectorName: string
  patrolDate: string
  latestSubmittedAt: string
  latestCheckInType: PatrolCheckInType
  stages: Partial<Record<OpeningDayKey, PatrolReportRecord>>
  submittedCount: number
}

function shortTimeLabel(submittedAt: string): string {
  // "2026-12-26 14:43:22" -> "12-26 14:43"
  const m = submittedAt.match(/\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/)
  return m ? `${m[1]} ${m[2]}` : submittedAt
}

function checkInBadgeMeta(type: PatrolCheckInType): { label: string; className: string } {
  switch (type) {
    case 'gps':
      return {
        label: '定位打卡',
        className: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
      }
    case 'test_quick':
      return {
        label: '测试打卡',
        className: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
      }
    case 'approved_bypass':
      return {
        label: '上级特批免打卡',
        className: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
      }
    default:
      return {
        label: '线上免打卡',
        className: 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
      }
  }
}

export function OpeningStoreTimelineCard({
  group,
  canDelete,
  onDeleteReport
}: {
  group: OpeningStoreGroup
  canDelete: boolean
  onDeleteReport: (rep: PatrolReportRecord) => void
}) {
  const [selectedDay, setSelectedDay] = useState<OpeningDayKey | null>(null)
  const activeReport = selectedDay ? group.stages[selectedDay] ?? null : null
  const checkBadge = checkInBadgeMeta(group.latestCheckInType)
  const allDone = group.submittedCount >= OPENING_TIMELINE_NODES.length

  // 计算连线点亮进度（以最远已提交节点为准）
  const furthestSubmittedIdx = OPENING_TIMELINE_NODES.reduce(
    (maxIdx, node, idx) => (group.stages[node.key] ? idx : maxIdx),
    -1
  )

  return (
    <article className="rounded-2xl bg-[var(--neutral-2)] p-4 shadow-[var(--shadow-sm)]">
      {/* 顶部门店摘要 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              开店报告
            </span>
            <h3 className="truncate text-[14.5px] font-bold text-[var(--ink)]">
              {group.storeName}
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${checkBadge.className}`}
            >
              {checkBadge.label}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] tabular-nums text-[var(--ink-3)]">
            <span>督导：{group.inspectorName}</span>
            <span>区域：{group.region}</span>
            <span>巡检日期：{group.patrolDate}</span>
            <span>最新提交：{group.latestSubmittedAt}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 font-mono text-[11.5px] font-bold tabular-nums ${
              allDone
                ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                : 'bg-[var(--primary)]/10 text-[var(--primary)]'
            }`}
          >
            {group.submittedCount} / {OPENING_TIMELINE_NODES.length}
          </span>
        </div>
      </div>

      {/* 五节点一条线进度条：已提交节点点亮，点击节点查看提交详情 */}
      <div className="mt-4 pt-1">
        <div className="relative grid grid-cols-5">
          {/* 底层灰色轨道线（连接第 1 个节点中心到第 5 个节点中心） */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-[14px] left-[10%] right-[10%] h-[2px] rounded-full bg-[var(--neutral-4)] dark:bg-white/10"
          />
          {/* 已完成段高亮轨道线 */}
          {furthestSubmittedIdx > 0 ? (
            <div
              aria-hidden
              style={{ width: `${(furthestSubmittedIdx / 4) * 80}%` }}
              className="pointer-events-none absolute top-[14px] left-[10%] h-[2px] rounded-full bg-[var(--primary)] transition-all duration-300"
            />
          ) : null}

          {OPENING_TIMELINE_NODES.map((node) => {
            const rep = group.stages[node.key]
            const submitted = Boolean(rep)
            const isSelected = selectedDay === node.key && submitted

            return (
              <button
                key={node.key}
                type="button"
                disabled={!submitted}
                onClick={() => {
                  if (!submitted) return
                  setSelectedDay((cur) => (cur === node.key ? null : node.key))
                }}
                className={`group relative z-10 flex flex-col items-center px-1 text-center transition ${
                  submitted ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold tabular-nums transition-all ${
                    submitted
                      ? isSelected
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] ring-4 ring-[var(--primary)]/20'
                        : 'bg-[var(--primary)] text-[var(--primary-foreground)] group-hover:scale-105 group-hover:ring-4 group-hover:ring-[var(--primary)]/15'
                      : 'border border-[var(--neutral-7)] bg-[var(--neutral-2)] text-[var(--ink-3)]'
                  }`}
                >
                  {submitted ? <Ico name="check" size={13} /> : node.index}
                </span>

                <span
                  className={`mt-1.5 text-[12px] font-semibold transition-colors ${
                    isSelected
                      ? 'text-[var(--primary)]'
                      : submitted
                        ? 'text-[var(--ink)] group-hover:text-[var(--primary)]'
                        : 'text-[var(--ink-3)]'
                  }`}
                >
                  {node.label}
                </span>

                <span className="mt-0.5 h-3.5 font-mono text-[10.5px] tabular-nums text-[var(--ink-3)]">
                  {rep ? shortTimeLabel(rep.submittedAt) : '未提交'}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 点击已提交节点后，在同底面展开该节点提交的完整资料 */}
      {activeReport ? (
        <div className="mt-4 space-y-3 border-t border-[var(--line-soft)] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-bold text-[var(--primary)]">
                {OPENING_TIMELINE_NODES.find((n) => n.key === selectedDay)?.label ??
                  activeReport.openingData?.dayLabel}
              </span>
              <span className="text-[var(--ink-3)]">·</span>
              <span className="text-[var(--ink-2)]">{activeReport.summary}</span>
            </div>

            <div className="flex items-center gap-1.5">
              {canDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteReport(activeReport)
                    setSelectedDay(null)
                  }}
                  aria-label="删除该节点提交记录"
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-[var(--ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Ico name="trash" size={12} />
                  <span>删除</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11.5px] font-semibold text-[var(--ink-2)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)]"
              >
                <span>收起</span>
                <Ico name="chevron-down" size={12} className="rotate-180" />
              </button>
            </div>
          </div>

          {activeReport.checkInType !== 'none_required' ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[var(--ink-3)]">
              <span>提交时间：{activeReport.submittedAt}</span>
              {activeReport.checkInAt ? <span>打卡时间：{activeReport.checkInAt}</span> : null}
              {activeReport.checkInAddress ? (
                <span>定位：{activeReport.checkInAddress}</span>
              ) : null}
              {activeReport.bypassReason ? (
                <span>特批原因：{activeReport.bypassReason}</span>
              ) : null}
              {activeReport.bypassApprovedBy ? (
                <span>批准人：{activeReport.bypassApprovedBy}</span>
              ) : null}
            </div>
          ) : null}

          {activeReport.openingData ? (
            <div className="space-y-3">
              {activeReport.openingData.day === 'pre' ? (
                <>
                  {(
                    [
                      { title: '基础事项核对', items: activeReport.openingData.basicItems },
                      { title: '物料核对', items: activeReport.openingData.materialItems },
                      { title: '提前告知事项', items: activeReport.openingData.noticeItems }
                    ] as const
                  ).map((sec) =>
                    sec.items.length > 0 ? (
                      <div key={sec.title} className="space-y-1.5">
                        <h4 className="text-[12px] font-bold text-[var(--ink)]">{sec.title}</h4>
                        <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                          {sec.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start justify-between gap-3 py-2 text-[12px]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-[var(--ink)]">{item.title}</div>
                                {item.text && item.text !== item.title ? (
                                  <div className="mt-0.5 whitespace-pre-line text-[11.5px] leading-relaxed text-[var(--ink-3)]">
                                    {item.text}
                                  </div>
                                ) : null}
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                  item.checked
                                    ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                    : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                }`}
                              >
                                {item.checked ? '已完成' : '未完成'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null
                  )}

                  {activeReport.openingData.planText ? (
                    <div className="space-y-1 border-t border-[var(--line-soft)] pt-2.5">
                      <h4 className="text-[12px] font-bold text-[var(--ink)]">明日下店安排</h4>
                      <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[var(--ink-2)]">
                        {activeReport.openingData.planText}
                      </pre>
                    </div>
                  ) : null}
                </>
              ) : activeReport.openingData.daySummary ? (
                <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[var(--ink-2)]">
                  {activeReport.openingData.daySummary}
                </pre>
              ) : null}
            </div>
          ) : null}

          {activeReport.photos.length > 0 ? (
            <div className="space-y-1.5 border-t border-[var(--line-soft)] pt-2.5">
              <h4 className="text-[12px] font-bold text-[var(--ink)]">
                现场照片 / 截图（{activeReport.photos.length}）
              </h4>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {activeReport.photos.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`巡检附件 ${idx + 1}`}
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

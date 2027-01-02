import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { openGlobalImageLightbox } from '@/components/GlobalImageLightbox'
import Ico from '@/components/Ico'
import { SupervisorRatingBadge } from '@/components/patrol/SupervisorRatingModal'
import type {
  OpeningDayKey,
  PatrolCheckInType,
  PatrolReportRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'

const MOSAIC_CHECK = new Set(['0,4', '1,3', '2,2', '3,1', '2,0'])
const MOSAIC_RING_ORDER = [
  '0,0', '0,1', '0,2', '0,3', '0,4',
  '1,4', '2,4', '3,4', '4,4',
  '4,3', '4,2', '4,1', '4,0',
  '3,0', '2,0', '1,0'
]
const MOSAIC_CELLS: Array<{ r: number; c: number; key: string }> = (() => {
  const list: Array<{ r: number; c: number; key: string }> = []
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      list.push({ r, c, key: `${r},${c}` })
    }
  }
  return list
})()

function MosaicCheckIndicator({
  done,
  spinning = false,
  size = 18
}: {
  done: boolean
  spinning?: boolean
  size?: number
}) {
  const gap = 1.2
  const cell = (24 - gap * 4) / 5
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="relative shrink-0 text-[var(--ink-3)]"
      aria-hidden="true"
    >
      {MOSAIC_CELLS.map(({ r, c, key }) => {
        const x = c * (cell + gap)
        const y = r * (cell + gap)
        const ringIdx = MOSAIC_RING_ORDER.indexOf(key)

        if (spinning) {
          const isEdge = ringIdx >= 0
          return (
            <rect
              key={key}
              x={x}
              y={y}
              width={cell}
              height={cell}
              rx={0.9}
              fill={isEdge ? '#2563eb' : 'currentColor'}
              fillOpacity={isEdge ? 0.16 : 0.08}
            >
              {isEdge ? (
                <animate
                  attributeName="fill-opacity"
                  values="1;0.55;0.14;0.14;0.14;1"
                  dur="0.64s"
                  begin={`${(-ringIdx * (0.64 / MOSAIC_RING_ORDER.length)).toFixed(3)}s`}
                  repeatCount="indefinite"
                />
              ) : null}
            </rect>
          )
        }

        const isCheck = done && MOSAIC_CHECK.has(key)
        return (
          <rect
            key={key}
            x={x}
            y={y}
            width={cell}
            height={cell}
            rx={0.9}
            fill={isCheck ? '#16a34a' : 'currentColor'}
            fillOpacity={isCheck ? 1 : done ? 0.14 : 0.18}
            style={{
              transition: 'fill 160ms ease, fill-opacity 160ms ease',
              transitionDelay: isCheck ? `${(4 - c) * 28}ms` : '0ms'
            }}
          />
        )
      })}
    </svg>
  )
}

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
  const m = submittedAt.match(/\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/)
  return m ? `${m[1]} ${m[2]}` : submittedAt
}

function checkInLabel(type: PatrolCheckInType): string {
  switch (type) {
    case 'gps':
      return '定位打卡'
    case 'test_quick':
      return '测试打卡'
    case 'approved_bypass':
      return '特批免打卡'
    default:
      return '线上免打卡'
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
  const [modalDay, setModalDay] = useState<OpeningDayKey | null>(null)
  const [spinningDay, setSpinningDay] = useState<OpeningDayKey | null>(null)
  const spinTimerRef = useRef<number | null>(null)
  const activeReport = modalDay ? group.stages[modalDay] ?? null : null
  const allDone = group.submittedCount >= OPENING_TIMELINE_NODES.length
  const hasSignature = Boolean(group.stages.wrap?.storeSignatureDataUrl)
  const isClosed = allDone && hasSignature

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current)
      }
    }
  }, [])

  const handleOpenNode = (day: OpeningDayKey) => {
    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current)
    }
    setSpinningDay(day)
    spinTimerRef.current = window.setTimeout(() => {
      spinTimerRef.current = null
      setSpinningDay(null)
      setModalDay(day)
    }, 340)
  }

  useEffect(() => {
    if (!modalDay) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalDay(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalDay])

  // 若当前查看的节点被删除，自动切到另一个已提交节点或关闭弹窗
  useEffect(() => {
    if (modalDay && !group.stages[modalDay]) {
      const next = OPENING_TIMELINE_NODES.find((n) => group.stages[n.key])
      setModalDay(next ? next.key : null)
    }
  }, [group.stages, modalDay])

  const modalContent = (
    <AnimatePresence>
      {activeReport ? (
        <motion.div
          key="opening-detail-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={() => setModalDay(null)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            key="opening-detail-panel"
            variants={MODAL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${group.storeName}开店报告详情`}
            className="flex max-h-[84vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[22px] bg-[var(--surface)] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] dark:bg-[#1a1a1d] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.75)]"
          >
            {/* 弹窗头部 */}
            <header className="flex shrink-0 items-start justify-between gap-3 px-6 pt-5 pb-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[16px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                    {group.storeName}
                  </h3>
                  <SupervisorRatingBadge
                    rating={group.stages.wrap?.supervisorRating}
                    comment={group.stages.wrap?.supervisorRatingComment}
                    ratedBy={group.stages.wrap?.supervisorRatedBy}
                    ratedAt={group.stages.wrap?.supervisorRatedAt}
                    inspectorName={group.inspectorName}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] tabular-nums text-[var(--ink-3)]">
                  <span>{activeReport.inspectorName}</span>
                  <span>·</span>
                  <span>{activeReport.region}</span>
                  <span>·</span>
                  <span>{activeReport.submittedAt}</span>
                  <span>·</span>
                  <span>{checkInLabel(activeReport.checkInType)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalDay(null)}
                aria-label="关闭"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)] active:scale-95"
              >
                <Ico name="plus" size={16} className="rotate-45" />
              </button>
            </header>

            {/* 弹窗内 5 节点快捷切换栏 */}
            <nav className="flex shrink-0 items-center gap-5 overflow-x-auto border-b border-[var(--line-soft)] px-6 pt-1">
              {OPENING_TIMELINE_NODES.map((node) => {
                const submitted = Boolean(group.stages[node.key])
                const active = modalDay === node.key
                return (
                  <button
                    key={node.key}
                    type="button"
                    disabled={!submitted}
                    onClick={() => {
                      if (submitted) setModalDay(node.key)
                    }}
                    className={`relative shrink-0 py-2.5 text-[12.5px] font-semibold leading-none transition-colors ${
                      active
                        ? 'text-[var(--primary)]'
                        : submitted
                          ? 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                          : 'cursor-not-allowed text-[var(--ink-3)]/45'
                    }`}
                  >
                    <span>{node.label}</span>
                    {active ? (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--primary)]" />
                    ) : null}
                  </button>
                )
              })}
            </nav>

            {/* 弹窗滚动主体：同底面极细分割线 */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <span className="font-semibold text-[var(--ink)]">{activeReport.summary}</span>
                {activeReport.checkInAddress ? (
                  <span className="text-[11.5px] text-[var(--ink-3)]">
                    {activeReport.checkInAddress}
                  </span>
                ) : null}
              </div>

              {activeReport.bypassReason || activeReport.bypassApprovedBy ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--line-soft)] pt-3 text-[12px] text-[var(--ink-2)]">
                  {activeReport.bypassReason ? (
                    <span>特批原因：{activeReport.bypassReason}</span>
                  ) : null}
                  {activeReport.bypassApprovedBy ? (
                    <span>批准人：{activeReport.bypassApprovedBy}</span>
                  ) : null}
                </div>
              ) : null}

              {activeReport.openingData ? (
                <div className="space-y-4">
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
                            <h4 className="text-[12px] font-bold text-[var(--ink-2)]">
                              {sec.title}
                            </h4>
                            <div className="divide-y divide-[var(--line-soft)] border-t border-[var(--line-soft)]">
                              {sec.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-start justify-between gap-3 py-2.5 text-[12.5px]"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="font-medium text-[var(--ink)]">
                                      {item.title}
                                    </div>
                                    {item.text && item.text !== item.title ? (
                                      <div className="mt-0.5 whitespace-pre-line text-[12px] leading-relaxed text-[var(--ink-3)]">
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
                        <div className="space-y-1.5 border-t border-[var(--line-soft)] pt-3">
                          <h4 className="text-[12px] font-bold text-[var(--ink-2)]">
                            下店安排
                          </h4>
                          <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-[var(--ink)]">
                            {activeReport.openingData.planText}
                          </pre>
                        </div>
                      ) : null}
                    </>
                  ) : activeReport.openingData.daySummary ? (
                    <div className="border-t border-[var(--line-soft)] pt-3">
                      <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-[var(--ink)]">
                        {activeReport.openingData.daySummary}
                      </pre>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {activeReport.photos.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--line-soft)] pt-3">
                  <h4 className="text-[12px] font-bold text-[var(--ink-2)]">
                    现场照片 / 截图（{activeReport.photos.length}）
                  </h4>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {activeReport.photos.map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          openGlobalImageLightbox(
                            activeReport.photos.map((p, i) => ({
                              src: p,
                              alt: `巡检附件 ${i + 1}`
                            })),
                            idx
                          )
                        }
                        className="group aspect-square w-full cursor-zoom-in overflow-hidden rounded-xl"
                      >
                        <img
                          src={src}
                          alt={`巡检附件 ${idx + 1}`}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {activeReport.storeSignatureDataUrl ? (
                <div className="space-y-2 border-t border-[var(--line-soft)] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[12px] font-bold text-[var(--ink-2)]">
                      门店{activeReport.storeSignerRole ?? '店长'}签字确认
                    </h4>
                    {activeReport.storeSignedAt ? (
                      <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                        {activeReport.storeSignedAt}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openGlobalImageLightbox(
                        [
                          {
                            src: activeReport.storeSignatureDataUrl!,
                            alt: `门店${activeReport.storeSignerRole ?? '店长'}签字确认`
                          }
                        ],
                        0
                      )
                    }
                    className="flex w-full cursor-zoom-in items-center justify-center rounded-2xl bg-[var(--neutral-3)]/70 p-3 transition hover:bg-[var(--neutral-3)]"
                  >
                    <img
                      src={activeReport.storeSignatureDataUrl}
                      alt="门店签字凭证"
                      className="h-[96px] max-w-full object-contain dark:invert"
                    />
                  </button>
                </div>
              ) : null}
            </div>

            {/* 弹窗底栏 */}
            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-6 py-3">
              <div>
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => onDeleteReport(activeReport)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold text-[var(--ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Ico name="trash" size={13} />
                    <span>删除该节点记录</span>
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setModalDay(null)}
                className="inline-flex h-8 items-center rounded-full bg-[var(--neutral-3)] px-4 text-[12px] font-semibold text-[var(--ink)] transition hover:opacity-90 active:scale-[0.985]"
              >
                关闭
              </button>
            </footer>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  const progressStatus = (
    <>
      <span
        className={`shrink-0 font-mono text-[11.5px] font-bold tabular-nums ${
          isClosed
            ? 'text-[var(--min-mint-ink)]'
            : allDone
              ? 'text-[var(--min-amber-ink)]'
              : 'text-[var(--primary)]'
        }`}
      >
        {group.submittedCount}/{OPENING_TIMELINE_NODES.length}
      </span>
      {isClosed ? (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-mint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-mint-ink)]">
          已闭环
        </span>
      ) : allDone ? (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-amber-ink)]">
          待签字
        </span>
      ) : null}
    </>
  )

  return (
    <>
      <article className="@container overflow-hidden rounded-2xl bg-[var(--neutral-2)] px-4 py-3.5 shadow-[var(--shadow-sm)]">
        <div className="flex flex-col gap-3 @[880px]:flex-row @[880px]:items-center @[880px]:justify-between @[880px]:gap-5">
          {/* 左侧：干净紧凑的门店信息 */}
          <div className="flex min-w-0 items-start justify-between gap-3 @[880px]:max-w-[260px] @[880px]:shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-[14px] font-bold text-[var(--ink)]">
                  {group.storeName}
                </h3>
                <SupervisorRatingBadge
                  rating={group.stages.wrap?.supervisorRating}
                  comment={group.stages.wrap?.supervisorRatingComment}
                  ratedBy={group.stages.wrap?.supervisorRatedBy}
                  ratedAt={group.stages.wrap?.supervisorRatedAt}
                  inspectorName={group.inspectorName}
                  compact
                />
                <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-3)]">
                  {group.patrolDate}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--ink-3)]">
                <span>{group.inspectorName}</span>
                <span>·</span>
                <span className="truncate">{group.region}</span>
                <span>·</span>
                <span>{checkInLabel(group.latestCheckInType)}</span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 @[880px]:hidden">
              {progressStatus}
            </div>
          </div>

          {/* 右侧：纤细紧凑的一条线 5 节点进度，点击已亮节点弹窗查看 */}
          <div className="flex min-w-0 flex-1 items-center gap-3 @[880px]:justify-end">
            <div className="min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden @[880px]:w-full @[880px]:max-w-[500px]">
              <div className="flex min-w-max items-center @[880px]:min-w-0">
                {OPENING_TIMELINE_NODES.map((node, idx) => {
                  const rep = group.stages[node.key]
                  const submitted = Boolean(rep)
                  const nextNode = OPENING_TIMELINE_NODES[idx + 1]
                  const nextSubmitted = nextNode ? Boolean(group.stages[nextNode.key]) : false

                  return (
                    <div
                      key={node.key}
                      className={`flex items-center ${idx < OPENING_TIMELINE_NODES.length - 1 ? 'flex-1' : 'shrink-0'}`}
                    >
                      <button
                        type="button"
                        disabled={!submitted}
                        title={
                          rep
                            ? `${node.label} · ${shortTimeLabel(rep.submittedAt)}（点击查看）`
                            : `${node.label} · 未提交`
                        }
                        onClick={() => {
                          if (submitted) handleOpenNode(node.key)
                        }}
                        className={`group flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 transition ${
                          submitted
                            ? 'cursor-pointer hover:bg-[var(--neutral-3)]/70 active:scale-[0.97]'
                            : 'cursor-default'
                        }`}
                      >
                        <span
                          className={`grid h-6 w-6 place-items-center rounded-[7px] transition-colors ${
                            spinningDay === node.key
                              ? 'bg-blue-500/10'
                              : submitted
                                ? 'bg-emerald-500/[0.09] group-hover:bg-emerald-500/[0.15]'
                                : ''
                          }`}
                        >
                          <MosaicCheckIndicator
                            done={submitted}
                            spinning={spinningDay === node.key}
                            size={16}
                          />
                        </span>
                        <span
                          className={`whitespace-nowrap text-[12px] font-semibold transition-colors ${
                            submitted ? 'text-[var(--ink)]' : 'text-[var(--ink-3)]/70'
                          }`}
                        >
                          {node.label}
                        </span>
                      </button>

                      {idx < OPENING_TIMELINE_NODES.length - 1 ? (
                        <div
                          aria-hidden
                          className={`mx-0.5 h-[1.5px] min-w-[8px] flex-1 rounded-full transition-colors ${
                            submitted && nextSubmitted
                              ? 'bg-[#16a34a]'
                              : submitted
                                ? 'bg-[#16a34a]/35'
                                : 'bg-[var(--neutral-4)] dark:bg-white/10'
                          }`}
                        />
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="hidden shrink-0 items-center gap-1.5 @[880px]:flex">
              {progressStatus}
            </div>
          </div>
        </div>
      </article>

      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null}
    </>
  )
}

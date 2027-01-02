import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { openGlobalImageLightbox } from '@/components/GlobalImageLightbox'
import Ico from '@/components/Ico'
import { SupervisorRatingBadge } from '@/components/patrol/SupervisorRatingModal'
import { GroupedChecklistViewer } from '@/components/patrol/GroupedChecklistViewer'
import {
  approveRectifyTask,
  formatDeadlineCountdown,
  formatRectifyHoursSummary,
  getEffectiveRectifyStatus,
  rejectRectifyTask,
  resolveTaskItemRectifications,
  reviewItemRectify,
  type EffectiveRectifyStatus,
  type PatrolRectifyTask
} from '@/data/patrol-rectify'
import {
  PATROL_CATEGORY_BY_KEY,
  type PatrolCategory,
  type PatrolCheckInType,
  type PatrolReportRecord
} from '@/data/patrol-reports'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import { toast } from '@/lib/toast'
import { getSession } from '@/utils/auth'

function splitLines(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function categoryBadgeClass(cat: PatrolCategory): string {
  if (cat === 'opening') return 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
  if (cat === 'offline') return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
  return 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
}

function checkInBadgeMeta(type: PatrolCheckInType): { label: string; className: string } {
  switch (type) {
    case 'gps':
      return {
        label: '定位打卡',
        className: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
      }
    case 'approved_bypass':
      return {
        label: '特批免打卡',
        className: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
      }
    case 'none_required':
      return {
        label: '线上免打卡',
        className: 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
      }
    default:
      return {
        label: '测试打卡',
        className: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
      }
  }
}

function rectifyStatusBadgeMeta(status: EffectiveRectifyStatus): {
  label: string
  className: string
} {
  switch (status) {
    case 'pending':
      return {
        label: '待门店整改',
        className: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
      }
    case 'submitted':
      return {
        label: '待督导确认',
        className: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
      }
    case 'overdue_pending_audit':
      return {
        label: '超期未整改',
        className: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
      }
    case 'escalated_special':
      return {
        label: '已转专项整改',
        className: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
      }
    case 'approved':
      return {
        label: '已整改闭环',
        className: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
      }
    case 'audit_dismissed':
      return {
        label: '稽核已核销',
        className: 'bg-[var(--neutral-3)] text-[var(--ink-2)]'
      }
  }
}

export interface PatrolReportDetailDrawerProps {
  report: PatrolReportRecord | null
  rectifyTask?: PatrolRectifyTask
  canDelete: boolean
  hasPrev?: boolean
  hasNext?: boolean
  onPrev?: () => void
  onNext?: () => void
  onDelete: (rep: PatrolReportRecord) => void
  onClose: () => void
}

export function PatrolReportDetailDrawer({
  report,
  rectifyTask,
  canDelete,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  onDelete,
  onClose
}: PatrolReportDetailDrawerProps) {
  const session = getSession()
  const openPhoto = (src: string, alt = '现场照片') =>
    openGlobalImageLightbox([{ src, alt }], 0)

  useEffect(() => {
    if (!report) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [report, onClose])

  const content = (
    <AnimatePresence>
      {report ? (
        <motion.div
          key="patrol-drawer-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[125] flex justify-end bg-black/35 backdrop-blur-[2px]"
        >
          <motion.aside
            key="patrol-drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${report.storeName}巡检报告详情`}
            className="flex h-[100dvh] w-full flex-col bg-[var(--surface)] shadow-[-16px_0_48px_-16px_rgba(15,23,42,0.28)] sm:w-[680px] sm:max-w-[92vw] dark:bg-[#1a1a1d]"
          >
            {(() => {
              const cat = PATROL_CATEGORY_BY_KEY[report.category]
              const checkBadge = checkInBadgeMeta(report.checkInType)
              const failedItems = (report.checklist ?? []).filter(
                (c) =>
                  !c.notApplicable &&
                  (!c.passed || (c.selectedScore !== undefined && c.selectedScore < 0))
              )
              const isRedline =
                report.score === 0 ||
                failedItems.some(
                  (c) => c.majorCategory === 'redline' || c.group.includes('红线')
                )
              const rectifyStatus = rectifyTask ? getEffectiveRectifyStatus(rectifyTask) : null
              const rectifyBadge = rectifyStatus ? rectifyStatusBadgeMeta(rectifyStatus) : null
              const hasIssueTone =
                isRedline ||
                (report.score !== undefined && report.score < 80) ||
                failedItems.length > 0
              const operatorName = session?.displayName || session?.username || '合规稽核'
              const checklistPhotoSet = new Set(
                (report.checklist ?? []).flatMap((c) => c.photos ?? [])
              )
              const extraPhotos = report.photos.filter((src) => !checklistPhotoSet.has(src))

              return (
                <>
                  {/* 固定顶栏 */}
                  <header className="shrink-0 space-y-2 border-b border-[var(--line-soft)] px-4 pt-4 pb-3.5 sm:px-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[16.5px] font-bold text-[var(--ink)]">
                            {report.storeName}
                          </h3>
                          <SupervisorRatingBadge
                            rating={report.supervisorRating}
                            comment={report.supervisorRatingComment}
                            ratedBy={report.supervisorRatedBy}
                            ratedAt={report.supervisorRatedAt}
                            inspectorName={report.inspectorName}
                          />
                          {report.score !== undefined ? (
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${
                                hasIssueTone
                                  ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                  : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                              }`}
                            >
                              {report.score} 分
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${categoryBadgeClass(report.category)}`}
                          >
                            {cat.stageName}
                          </span>
                          {report.openingData?.dayLabel ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-2)]">
                              {report.openingData.dayLabel}
                            </span>
                          ) : null}
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${checkBadge.className}`}
                          >
                            {checkBadge.label}
                          </span>
                          {isRedline ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-coral-ink)]">
                              触发企业红线
                            </span>
                          ) : failedItems.length > 0 ? (
                            <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                              不合规 {failedItems.length} 项
                            </span>
                          ) : null}
                          {rectifyBadge ? (
                            <span
                              className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${rectifyBadge.className}`}
                            >
                              {rectifyBadge.label}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--ink-3)]">
                          <span>督导：{report.inspectorName}</span>
                          <span>区域：{report.region}</span>
                          <span>巡检：{report.patrolDate}</span>
                          <span>提交：{report.submittedAt}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {hasPrev || hasNext ? (
                          <>
                            <button
                              type="button"
                              disabled={!hasPrev}
                              onClick={onPrev}
                              aria-label="上一份报告"
                              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--neutral-3)]/80 text-[var(--ink)] transition hover:bg-[var(--neutral-3)] disabled:opacity-35"
                            >
                              <Ico name="chevron-left" size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={!hasNext}
                              onClick={onNext}
                              aria-label="下一份报告"
                              className="grid h-8 w-8 place-items-center rounded-full bg-[var(--neutral-3)]/80 text-[var(--ink)] transition hover:bg-[var(--neutral-3)] disabled:opacity-35"
                            >
                              <Ico name="chevron-right" size={14} />
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          onClick={onClose}
                          aria-label="关闭"
                          className="ml-1 grid h-8 w-8 place-items-center rounded-full text-[var(--ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--ink)]"
                        >
                          <Ico name="plus" size={16} className="rotate-45" />
                        </button>
                      </div>
                    </div>
                  </header>

                  {/* 独立滚动内容区 */}
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
                    {report.summary ? (
                      <p className="text-[13px] leading-relaxed text-[var(--ink-2)]">
                        {report.summary}
                      </p>
                    ) : null}

                    {report.checkInType !== 'none_required' ? (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[var(--neutral-3)]/80 px-3.5 py-2.5 text-[11.5px] text-[var(--ink-2)]">
                        {report.checkInAt ? <span>打卡时间：{report.checkInAt}</span> : null}
                        {report.checkInAddress ? <span>定位：{report.checkInAddress}</span> : null}
                        {report.bypassReason ? <span>特批原因：{report.bypassReason}</span> : null}
                        {report.bypassApprovedBy ? (
                          <span>批准人：{report.bypassApprovedBy}</span>
                        ) : null}
                      </div>
                    ) : null}

                    {report.openingData ? (
                      <div className="space-y-3">
                        {report.openingData.day === 'pre' ? (
                          <>
                            {(
                              [
                                { title: '基础事项核对', items: report.openingData.basicItems },
                                { title: '物料核对', items: report.openingData.materialItems },
                                { title: '提前告知事项', items: report.openingData.noticeItems }
                              ] as const
                            ).map((group) =>
                              group.items.length > 0 ? (
                                <div key={group.title} className="space-y-1.5">
                                  <h4 className="text-[12px] font-bold text-[var(--ink)]">
                                    {group.title}
                                  </h4>
                                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                    {group.items.map((item) => (
                                      <div
                                        key={item.id}
                                        className="flex items-start justify-between gap-2 rounded-xl bg-[var(--neutral-3)] px-3 py-2 text-[12px]"
                                      >
                                        <span className="text-[var(--ink)]">{item.title}</span>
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

                            {report.openingData.planText ? (
                              <div className="space-y-1">
                                <h4 className="text-[12px] font-bold text-[var(--ink)]">
                                  明日下店安排
                                </h4>
                                <pre className="whitespace-pre-wrap rounded-xl bg-[var(--neutral-3)] p-3 font-sans text-[12px] leading-relaxed text-[var(--ink-2)]">
                                  {report.openingData.planText}
                                </pre>
                              </div>
                            ) : null}
                          </>
                        ) : report.openingData.daySummary ? (
                          <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px] leading-relaxed text-[var(--ink-2)]">
                            {report.openingData.daySummary}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {report.checklist && report.checklist.length > 0 ? (
                      <GroupedChecklistViewer checklist={report.checklist} />
                    ) : null}

                    {report.opportunities || report.issues ? (
                      <div
                        className={`grid grid-cols-1 gap-2 ${
                          report.opportunities && report.issues ? 'sm:grid-cols-2' : ''
                        }`}
                      >
                        {report.opportunities ? (
                          <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px]">
                            <div className="font-bold text-[var(--ink)]">经营机会点</div>
                            <div className="mt-2 space-y-1.5">
                              {splitLines(report.opportunities).map((line, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2 leading-relaxed text-[var(--ink-2)]"
                                >
                                  <span className="mt-[1px] shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-3)]">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="min-w-0 flex-1 whitespace-pre-line">{line}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                        {report.issues ? (
                          <div className="rounded-xl bg-[var(--neutral-3)] p-3 text-[12px]">
                            <div className="font-bold text-[var(--ink)]">问题清单</div>
                            <div className="mt-2 space-y-1.5">
                              {splitLines(report.issues).map((line, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2 leading-relaxed text-[var(--ink-2)]"
                                >
                                  <span className="mt-[1px] shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-coral-ink)]">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <span className="min-w-0 flex-1 whitespace-pre-line">{line}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {extraPhotos.length > 0 ? (
                      <div className="space-y-1.5">
                        <h4 className="text-[12px] font-bold text-[var(--ink)]">
                          其他现场附件（{extraPhotos.length}）
                        </h4>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {extraPhotos.map((src, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() =>
                                openGlobalImageLightbox(
                                  extraPhotos.map((p, i) => ({
                                    src: p,
                                    alt: `巡检附件 ${i + 1}`
                                  })),
                                  idx
                                )
                              }
                              className="group aspect-square cursor-zoom-in overflow-hidden rounded-xl"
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

                    {rectifyTask && rectifyStatus && rectifyBadge ? (() => {
                      const displayItems = resolveTaskItemRectifications(rectifyTask, report)
                      const hoursSummary = formatRectifyHoursSummary(
                        displayItems.length > 0
                          ? displayItems.map((i) => i.rectifyHours)
                          : [rectifyTask.rectifyHours]
                      )
                      return (
                        <div className="space-y-2.5 rounded-xl bg-[var(--neutral-3)]/80 p-3.5 text-[12px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[var(--ink)]">整改跟踪</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${rectifyBadge.className}`}
                              >
                                {rectifyBadge.label}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                              {hoursSummary} · {formatDeadlineCountdown(rectifyTask.deadlineAt).label}
                            </span>
                          </div>

                          {displayItems.length > 0 ? (
                            <div className="space-y-2">
                              {displayItems.map((entry, idx) => {
                                const cd = formatDeadlineCountdown(entry.deadlineAt)
                                const hourLabel =
                                  entry.rectifyHours <= 0 ? '立即整改' : `限 ${entry.rectifyHours}h`
                                const itemBadge =
                                  entry.status === 'approved'
                                    ? {
                                        label: '已通过',
                                        cls: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                      }
                                    : entry.status === 'submitted'
                                      ? {
                                          label: '待核验',
                                          cls: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                                        }
                                      : entry.status === 'rejected'
                                        ? {
                                            label: '已退回',
                                            cls: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                          }
                                        : {
                                            label: `${hourLabel} · ${cd.label}`,
                                            cls: cd.overdue
                                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                              : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                                          }
                                return (
                                  <div
                                    key={entry.itemId}
                                    className="space-y-2 rounded-xl bg-[var(--neutral-2)] p-2.5"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex min-w-0 flex-1 items-center gap-2">
                                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-3)]">
                                          {String(idx + 1).padStart(2, '0')}
                                        </span>
                                        <span className="truncate font-semibold text-[var(--ink)]">
                                          {entry.title}
                                        </span>
                                      </div>
                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${itemBadge.cls}`}
                                      >
                                        {itemBadge.label}
                                      </span>
                                    </div>
                                    {entry.storeNote ? (
                                      <p className="whitespace-pre-wrap leading-relaxed text-[var(--ink-2)]">
                                        {entry.storeNote}
                                      </p>
                                    ) : null}
                                    {entry.storePhotos && entry.storePhotos.length > 0 ? (
                                      <div className="flex flex-wrap gap-2">
                                        {entry.storePhotos.map((src, pIdx) => (
                                          <button
                                            key={pIdx}
                                            type="button"
                                            onClick={() => openPhoto(src, `整改照片 ${pIdx + 1}`)}
                                            className="h-14 w-14 cursor-zoom-in overflow-hidden rounded-lg"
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
                                    {entry.status === 'submitted' ? (
                                      <div className="flex flex-wrap items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            reviewItemRectify(
                                              report.id,
                                              entry.itemId,
                                              'rejected',
                                              operatorName,
                                              '整改未达标，请重新整改上传'
                                            )
                                            toast(`已退回「${entry.title}」`, 'info')
                                          }}
                                          className="rounded-xl bg-[var(--neutral-3)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ink)] transition-transform active:scale-[0.985]"
                                        >
                                          退回重改
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            reviewItemRectify(
                                              report.id,
                                              entry.itemId,
                                              'approved',
                                              operatorName
                                            )
                                            toast(`已通过「${entry.title}」`, 'success')
                                          }}
                                          className="rounded-xl bg-[var(--primary)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--primary-foreground)] transition-transform active:scale-[0.985]"
                                        >
                                          确认通过
                                        </button>
                                      </div>
                                    ) : null}
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <>
                              {rectifyTask.storeNote ? (
                                <p className="whitespace-pre-wrap leading-relaxed text-[var(--ink-2)]">
                                  门店说明：{rectifyTask.storeNote}
                                </p>
                              ) : null}
                              {rectifyTask.storePhotos && rectifyTask.storePhotos.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                  {rectifyTask.storePhotos.map((src, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => openPhoto(src, `整改照片 ${idx + 1}`)}
                                      className="h-16 w-16 cursor-zoom-in overflow-hidden rounded-lg"
                                    >
                                      <img
                                        src={src}
                                        alt={`整改照片 ${idx + 1}`}
                                        className="h-full w-full object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </>
                          )}

                          {rectifyStatus === 'submitted' ? (
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  rejectRectifyTask(
                                    report.id,
                                    operatorName,
                                    '整改未达标，请重新整改上传'
                                  )
                                  toast('已退回门店重新整改', 'info')
                                }}
                                className="rounded-xl bg-[var(--neutral-2)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition-transform active:scale-[0.985]"
                              >
                                全部退回
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  approveRectifyTask(report.id, operatorName)
                                  toast('已确认整改完成', 'success')
                                }}
                                className="rounded-xl bg-[var(--primary)] px-3 py-1.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition-transform active:scale-[0.985]"
                              >
                                全部确认通过
                              </button>
                            </div>
                          ) : null}
                        </div>
                      )
                    })() : null}

                    {report.storeSignatureDataUrl ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[12px] font-bold text-[var(--ink)]">
                            门店{report.storeSignerRole ?? '店长'}签字确认
                          </h4>
                          {report.storeSignedAt ? (
                            <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                              {report.storeSignedAt}
                            </span>
                          ) : null}
                        </div>
                        <div className="inline-flex items-center justify-center rounded-2xl bg-[var(--neutral-3)]/70 px-4 py-2.5">
                          <img
                            src={report.storeSignatureDataUrl}
                            alt="门店签字凭证"
                            className="h-[88px] max-w-[260px] object-contain dark:invert"
                          />
                        </div>
                      </div>
                    ) : null}

                    {typeof report.supervisorRating === 'number' && report.supervisorRating > 0 ? (
                      <div className="space-y-1.5 rounded-2xl bg-[var(--neutral-3)]/55 px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-bold text-[var(--ink)]">
                              老板评定督导服务
                            </span>
                            <SupervisorRatingBadge
                              rating={report.supervisorRating}
                              comment={report.supervisorRatingComment}
                              ratedBy={report.supervisorRatedBy}
                              ratedAt={report.supervisorRatedAt}
                              inspectorName={report.inspectorName}
                            />
                          </div>
                          {report.supervisorRatedAt ? (
                            <span className="font-mono text-[11px] tabular-nums text-[var(--ink-3)]">
                              {report.supervisorRatedBy ? `${report.supervisorRatedBy} · ` : ''}
                              {report.supervisorRatedAt}
                            </span>
                          ) : null}
                        </div>
                        {report.supervisorRatingComment ? (
                          <p className="text-[12.5px] leading-relaxed text-[var(--ink-2)]">
                            {report.supervisorRatingComment}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {/* 固定底栏 */}
                  <footer
                    className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--line-soft)] px-4 pt-3 sm:px-6"
                    style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
                  >
                    <div>
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => onDelete(report)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[var(--ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Ico name="trash" size={13} />
                          <span>删除记录</span>
                        </button>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      className="h-9 rounded-full bg-[var(--neutral-3)] px-5 text-[12.5px] font-semibold text-[var(--ink)] transition hover:opacity-90"
                    >
                      关闭
                    </button>
                  </footer>
                </>
              )
            })()}
          </motion.aside>
        </motion.div>
      ) : null}

    </AnimatePresence>
  )

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null
}

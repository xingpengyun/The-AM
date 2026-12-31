import Ico from '@/components/Ico'
import {
  isPatrolUnlocked,
  type OpeningDayKey,
  type PatrolCheckInRecord,
  type PatrolReportRecord
} from '@/data/patrol-reports'

const OPENING_STEPS: ReadonlyArray<{
  key: OpeningDayKey
  indexLabel: string
  label: string
  needsCheckIn: boolean
}> = [
  { key: 'pre', indexLabel: '01', label: '前置', needsCheckIn: false },
  { key: 'day1', indexLabel: '02', label: '下店前', needsCheckIn: false },
  { key: 'day2', indexLabel: '03', label: '开业', needsCheckIn: true },
  { key: 'day3', indexLabel: '04', label: '第二天', needsCheckIn: true },
  { key: 'wrap', indexLabel: '05', label: '离店收尾', needsCheckIn: true }
]

export interface OpeningStepStoreInfo {
  id: string
  name: string
  region: string
  address: string
  scheduleId?: string
  scheduleRange?: string
  supervisorName?: string
}

export interface OpeningStoreStepCardProps {
  store: OpeningStepStoreInfo
  showSupervisor?: boolean
  submittedReportsByDay: Partial<Record<OpeningDayKey, PatrolReportRecord>>
  getStageCheckIn: (stageKey: OpeningDayKey) => PatrolCheckInRecord | undefined
  onQuickCheckIn: (stageKey: OpeningDayKey) => void
  onOpenGpsCheckIn: (stageKey: OpeningDayKey) => void
  onOpenBypassCheckIn: (stageKey: OpeningDayKey) => void
  onApproveBypass: (checkInKey: string) => void
  onCheckOut: (stageKey: OpeningDayKey) => void
  onOpenStageForm: (stageKey: OpeningDayKey) => void
}

export default function OpeningStoreStepCard({
  store,
  showSupervisor = false,
  submittedReportsByDay,
  getStageCheckIn,
  onQuickCheckIn,
  onOpenGpsCheckIn,
  onOpenBypassCheckIn,
  onApproveBypass,
  onCheckOut,
  onOpenStageForm
}: OpeningStoreStepCardProps) {
  const doneCount = OPENING_STEPS.filter((s) => Boolean(submittedReportsByDay[s.key])).length
  const allDone = doneCount === OPENING_STEPS.length
  const firstPendingIdx = OPENING_STEPS.findIndex((s) => !submittedReportsByDay[s.key])
  const visibleLimitIdx = firstPendingIdx === -1 ? OPENING_STEPS.length - 1 : firstPendingIdx
  const visibleSteps = OPENING_STEPS.slice(0, visibleLimitIdx + 1)

  return (
    <div className="ios-card space-y-3 rounded-[22px] p-3.5">
      {/* 头部：门店信息 + 总进度 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Ico name="store" size={14} className="shrink-0 text-[var(--ios-orange)]" />
            <h3 className="truncate text-[14.5px] font-bold text-[var(--ios-ink)]">
              {store.name}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
            {store.region}
            {store.address && store.address !== store.region ? ` · ${store.address}` : ''}
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
            allDone
              ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300'
              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
          }`}
        >
          {allDone ? '已完成 5/5' : `${doneCount}/5`}
        </span>
      </div>

      {/* 排期与督导元数据 */}
      {(store.scheduleRange || (store.supervisorName && showSupervisor)) ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--ios-ink-3)]">
          {store.scheduleRange ? (
            <span className="inline-flex items-center gap-1">
              <Ico name="calendar" size={11} />
              {store.scheduleRange}
            </span>
          ) : null}
          {store.supervisorName && showSupervisor ? (
            <span>督导：{store.supervisorName}</span>
          ) : null}
        </div>
      ) : null}

      {/* 递进 5 步任务列表：完成上一个才显示下一个 */}
      <div className="space-y-2 pt-0.5">
        {visibleSteps.map((step) => {
          const submitted = submittedReportsByDay[step.key]
          const checkIn = step.needsCheckIn ? getStageCheckIn(step.key) : undefined
          const unlocked = !step.needsCheckIn || isPatrolUnlocked(checkIn)
          const isPendingApproval = checkIn?.status === 'pending_approval'
          const isRejected = checkIn?.status === 'rejected'

          /* 已提交阶段：紧凑单行，若该阶段仍在店中则提供补签离按钮 */
          if (submitted) {
            const submittedDate = (submitted.patrolDate || submitted.submittedAt || '').slice(5, 10)
            const needsCheckOutBtn = step.needsCheckIn && isPatrolUnlocked(checkIn)
            return (
              <div
                key={step.key}
                className="flex items-center justify-between gap-2 rounded-[14px] bg-[var(--ios-surface-2)]/65 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-emerald-500/16 text-emerald-700 dark:text-emerald-300">
                    <Ico name="check" size={12} />
                  </span>
                  <span className="truncate text-[13px] font-semibold text-[var(--ios-ink-2)]">
                    {step.label}
                  </span>
                  {submittedDate ? (
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--ios-ink-3)]">
                      {submittedDate}
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {needsCheckOutBtn ? (
                    <button
                      type="button"
                      onClick={() => onCheckOut(step.key)}
                      className="inline-flex h-7 items-center justify-center rounded-[9px] bg-[var(--ios-surface)] px-2.5 text-[11.5px] font-semibold text-[var(--ios-ink)] transition active:scale-95"
                    >
                      签离
                    </button>
                  ) : null}
                  <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                    已提交
                  </span>
                </div>
              </div>
            )
          }

          /* 当前待办阶段：完整操作卡片 */
          return (
            <div
              key={step.key}
              className="space-y-2.5 rounded-[16px] bg-[var(--ios-surface-2)] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="rounded-md bg-[var(--ios-surface)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[var(--ios-ink-2)]">
                    {step.indexLabel}
                  </span>
                  <span className="truncate text-[13.5px] font-bold text-[var(--ios-ink)]">
                    {step.label}
                  </span>
                </div>

                {!step.needsCheckIn ? (
                  <span className="shrink-0 rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ios-ink-2)]">
                    免打卡
                  </span>
                ) : checkIn?.status === 'checked_in' ? (
                  <span className="shrink-0 rounded-full bg-[var(--ios-lime-soft)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--ios-orange)]">
                    在店中 {checkIn.checkedInAt?.slice(11, 16) ?? ''}
                  </span>
                ) : checkIn?.status === 'approved' ? (
                  <span className="shrink-0 rounded-full bg-[var(--ios-lime-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ios-orange)]">
                    已特批
                  </span>
                ) : isPendingApproval ? (
                  <span className="shrink-0 rounded-full bg-amber-500/14 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                    审批中
                  </span>
                ) : isRejected ? (
                  <span className="shrink-0 rounded-full bg-rose-500/14 px-2 py-0.5 text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">
                    已驳回
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-[var(--ios-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ios-ink-3)]">
                    待签到
                  </span>
                )}
              </div>

              {isPendingApproval && checkIn ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/12 px-2.5 py-2 text-[11.5px]">
                  <span className="min-w-0 truncate text-amber-700 dark:text-amber-300">
                    原因：{checkIn.applyReason}
                  </span>
                  <button
                    type="button"
                    onClick={() => onApproveBypass(checkIn.key)}
                    className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-[10.5px] font-bold text-white active:scale-95"
                  >
                    批准
                  </button>
                </div>
              ) : null}

              {!step.needsCheckIn ? (
                <button
                  type="button"
                  onClick={() => onOpenStageForm(step.key)}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--ios-lime)] text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)] transition-transform active:scale-[0.985]"
                >
                  <Ico name="clipboard" size={13} />
                  <span>进入「{step.label}」填写</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  {!unlocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onQuickCheckIn(step.key)}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--ios-lime)] px-3.5 text-[12.5px] font-bold text-[var(--ios-lime-ink,#ffffff)] transition-transform active:scale-[0.985]"
                      >
                        签到
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenGpsCheckIn(step.key)}
                        aria-label="定位水印签到"
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--ios-surface)] px-2.5 text-[var(--ios-ink)] transition-transform active:scale-[0.985]"
                      >
                        <Ico name="pin" size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBypassCheckIn(step.key)}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[12px] bg-amber-500/15 px-3 text-[12px] font-semibold text-amber-600 transition-transform active:scale-[0.985] dark:text-amber-400"
                      >
                        申请
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onCheckOut(step.key)}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--ios-surface)] px-3.5 text-[12.5px] font-semibold text-[var(--ios-ink)] transition-transform active:scale-[0.985]"
                    >
                      签离
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onOpenStageForm(step.key)}
                    className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[12px] text-[12.5px] font-bold transition-all active:scale-[0.985] ${
                      unlocked
                        ? 'bg-[var(--ios-lime)] text-[var(--ios-lime-ink,#ffffff)]'
                        : 'cursor-not-allowed bg-[var(--ios-surface)] text-[var(--ios-ink-3)] opacity-65'
                    }`}
                  >
                    <Ico name={unlocked ? 'clipboard' : 'lock'} size={13} />
                    <span>{unlocked ? `进入「${step.label}」填写` : '签到后填写'}</span>
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

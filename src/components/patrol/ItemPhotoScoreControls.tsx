import { useRef } from 'react'
import Ico from '@/components/Ico'
import { toast } from '@/lib/toast'

export type ScoreDisplayMode = 'score' | 'pass_fail'

export interface PhotoScoreFields {
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: ScoreDisplayMode
  allowNotApplicable?: boolean
  /** 整改时效（小时），默认 48 小时 */
  rectifyHours?: number
}

export const RECTIFY_HOUR_PRESETS: Array<{ hours: number; label: string }> = [
  { hours: 0, label: '立即整改' },
  { hours: 24, label: '24小时' },
  { hours: 48, label: '48小时' }
]

export function formatRectifyHours(hours?: number): string {
  if (hours === 0) return '立即整改'
  const h = typeof hours === 'number' && Number.isFinite(hours) && hours > 0 ? Math.round(hours) : 48
  if (h >= 24 && h % 24 === 0) {
    const days = h / 24
    return days >= 7 ? `${days}天内` : `${h}小时内`
  }
  return `${h}小时内`
}

/** 表格「整改时效」列展示徽章 */
export function RectifyDeadlineBadge({ hours }: { hours?: number }) {
  const immediate = hours === 0
  const h = immediate
    ? 0
    : typeof hours === 'number' && Number.isFinite(hours) && hours > 0
      ? Math.round(hours)
      : 48
  const urgent = !immediate && h <= 12
  return (
    <span
      className={`inline-flex h-[26px] items-center rounded-[8px] px-2 font-mono text-[11px] font-semibold tabular-nums ${
        immediate
          ? 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/18 dark:text-rose-400'
          : urgent
            ? 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/18 dark:text-amber-300'
            : 'bg-[var(--neutral-1)] text-[var(--min-ink-2)] dark:bg-white/[0.06]'
      }`}
    >
      {formatRectifyHours(h)}
    </span>
  )
}

export function formatScoreChip(v: number): string {
  return v > 0 ? `+${v}` : String(v)
}

export function scoreChipClass(v: number): string {
  if (v < 0) return 'bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
  if (v > 0) return 'bg-[var(--primary)]/10 text-[var(--primary)]'
  return 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] dark:bg-[#242428]'
}

function parseScoreInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/分$/u, '')
  if (!cleaned) return null
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < -100 || num > 100) return null
  return Math.round(num * 10) / 10
}

/** 表格「拍照要求」列展示：克制单色质感徽章 + 品牌色相机图标 */
export function PhotoRequirementBadge({
  requirePhoto,
  photoCount = 1
}: {
  requirePhoto?: boolean
  photoCount?: number
}) {
  if (!requirePhoto) {
    return <span className="text-[11.5px] font-medium text-[var(--min-ink-3)]">免拍照</span>
  }
  return (
    <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[8px] bg-[var(--neutral-1)] px-2.5 font-mono text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)] dark:bg-white/[0.06]">
      <Ico name="camera" size={11} className="text-[var(--primary)]" />
      <span>{photoCount > 1 ? `1~${photoCount} 张` : '1 张'}</span>
    </span>
  )
}

export interface ScoreButtonBadgesProps {
  scoreOptions?: number[]
  scoreMode?: ScoreDisplayMode
  allowNotApplicable?: boolean
}

/** 表格「打分按钮」列展示：一体化分段质感胶囊（品牌靛蓝「对」+ 玫瑰红「错」） */
export function ScoreButtonBadges({ scoreOptions, allowNotApplicable }: ScoreButtonBadgesProps) {
  const scores = scoreOptions ?? []
  const isPurePassFail = scores.length > 0 && scores.every((v) => v === 0)
  const hasScores = !isPurePassFail && scores.length >= 2
  const passVal = hasScores ? scores[0] : null
  const failVal = hasScores ? scores[scores.length - 1] : null

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="inline-flex h-[26px] items-center rounded-[8px] bg-[var(--neutral-1)] p-[2px] font-mono text-[11px] font-semibold tabular-nums dark:bg-[#121215]">
        <span className="inline-flex h-full items-center rounded-[6px] bg-[var(--surface)] px-2 text-[var(--primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-[#25252c] dark:text-[#93A4FF] dark:shadow-none">
          {passVal !== null ? `对 ${formatScoreChip(passVal)}` : '对'}
        </span>
        <span className="inline-flex h-full items-center px-2 text-rose-600/90 dark:text-rose-400">
          {failVal !== null ? `错 ${formatScoreChip(failVal)}` : '错'}
        </span>
      </div>
      {allowNotApplicable ? (
        <span className="inline-flex h-[26px] items-center rounded-[8px] bg-[var(--neutral-1)] px-2 text-[11px] font-medium text-[var(--min-ink-3)] dark:bg-white/[0.05]">
          不适用
        </span>
      ) : null}
    </div>
  )
}

export interface ItemPhotoScoreBadgesProps {
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: ScoreDisplayMode
  allowNotApplicable?: boolean
}

/** 列表行展示用的拍照与打分徽章 */
export function ItemPhotoScoreBadges({
  requirePhoto,
  photoCount = 1,
  scoreOptions,
  allowNotApplicable
}: ItemPhotoScoreBadgesProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PhotoRequirementBadge requirePhoto={requirePhoto} photoCount={photoCount} />
      <ScoreButtonBadges scoreOptions={scoreOptions} allowNotApplicable={allowNotApplicable} />
    </div>
  )
}

export interface ItemPhotoScoreControlsProps {
  value: PhotoScoreFields
  onChange: (patch: PhotoScoreFields) => void
  onCopyPrevious?: () => void
  /** 仅保留纯对/错判定（隐藏分值输入与套用上一项） */
  hideScoreInputs?: boolean
  /** 隐藏整改时效设置（门店自检/周清无整改时效） */
  hideRectifyHours?: boolean
}

/** 极简统一的「需拍照 + 对/错按钮设分值 + 不适用」编辑条 */
export function ItemPhotoScoreControls({
  value,
  onChange,
  onCopyPrevious,
  hideScoreInputs = false,
  hideRectifyHours = false
}: ItemPhotoScoreControlsProps) {
  const needPhoto = Boolean(value.requirePhoto)
  const count = value.photoCount ?? 1
  const scores = value.scoreOptions ?? []
  const allowNA = Boolean(value.allowNotApplicable)

  const isPurePassFail = scores.length === 0 || scores.every((v) => v === 0)
  const hasScoreValues = !isPurePassFail && !hideScoreInputs
  const passVal = isPurePassFail ? 0 : scores.length >= 1 ? scores[0] : 1
  const failVal = isPurePassFail ? 0 : scores.length >= 2 ? scores[scores.length - 1] : 0

  const lastScoresRef = useRef<[number, number]>([1, 0])
  if (!isPurePassFail) {
    lastScoresRef.current = [passVal, failVal]
  }

  const toggleScoreEnabled = () => {
    if (isPurePassFail) {
      const [prevPass, prevFail] = lastScoresRef.current
      const next: [number, number] =
        prevPass === 0 && prevFail === 0 ? [1, 0] : [prevPass, prevFail]
      onChange({
        ...value,
        scoreMode: 'pass_fail',
        scoreOptions: next
      })
    } else {
      onChange({
        ...value,
        scoreMode: 'pass_fail',
        scoreOptions: [0, 0]
      })
    }
  }

  const updateScore = (which: 'pass' | 'fail', raw: string) => {
    const num = parseScoreInput(raw)
    if (num === null) return
    const nextPass = which === 'pass' ? num : passVal
    const nextFail = which === 'fail' ? num : failVal
    if (nextPass === nextFail && nextPass !== 0) {
      toast('「对」和「错」的非零分值不能相同', 'warning')
      return
    }
    const sorted: [number, number] =
      nextPass === 0 && nextFail === 0
        ? [0, 0]
        : ([nextPass, nextFail].sort((a, b) => b - a) as [number, number])
    onChange({
      ...value,
      scoreMode: 'pass_fail',
      scoreOptions: sorted
    })
  }

  const stepScore = (which: 'pass' | 'fail', delta: number) => {
    const curr = which === 'pass' ? passVal : failVal
    const other = which === 'pass' ? failVal : passVal
    let next = Math.round((curr + delta) * 10) / 10
    if (next === other && next !== 0) {
      next = Math.round((next + delta) * 10) / 10
    }
    const clamped = Math.max(-100, Math.min(100, next))
    updateScore(which, String(clamped))
  }

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
      {/* 拍照设置 */}
      <div className="flex items-center gap-2">
        <span className="text-[12px] font-medium text-[var(--min-ink-2)]">需拍照</span>
        <button
          type="button"
          role="switch"
          aria-checked={needPhoto}
          onClick={() =>
            onChange({
              ...value,
              requirePhoto: !needPhoto,
              photoCount: !needPhoto ? count : value.photoCount
            })
          }
          className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
            needPhoto ? 'bg-[var(--primary)]' : 'bg-[var(--neutral-5)]'
          }`}
        >
          <span
            className={`h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
              needPhoto ? 'translate-x-[18px]' : 'translate-x-0'
            }`}
          />
        </button>

        {needPhoto ? (
          <div className="inline-flex h-7 items-center gap-0.5 rounded-[8px] bg-[var(--surface)] px-1 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:bg-[#1f1f24] dark:shadow-none">
            <button
              type="button"
              onClick={() => onChange({ ...value, photoCount: Math.max(1, count - 1) })}
              className="grid h-5.5 w-5.5 cursor-pointer place-items-center rounded-[5px] text-[13px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)]"
            >
              −
            </button>
            <span className="min-w-[44px] text-center font-mono text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)]">
              {count > 1 ? `1~${count} 张` : '1 张'}
            </span>
            <button
              type="button"
              onClick={() => onChange({ ...value, photoCount: Math.min(9, count + 1) })}
              className="grid h-5.5 w-5.5 cursor-pointer place-items-center rounded-[5px] text-[13px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)]"
            >
              +
            </button>
          </div>
        ) : null}
      </div>

      {/* 设分值开关 + 对 / 错 按钮设置 */}
      <div className="flex flex-wrap items-center gap-2">
        {!hideScoreInputs ? (
          <>
            <span className="text-[12px] font-medium text-[var(--min-ink-2)]">设分值</span>
            <button
              type="button"
              role="switch"
              aria-checked={hasScoreValues}
              onClick={toggleScoreEnabled}
              className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                hasScoreValues ? 'bg-[var(--primary)]' : 'bg-[var(--neutral-5)]'
              }`}
            >
              <span
                className={`h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  hasScoreValues ? 'translate-x-[18px]' : 'translate-x-0'
                }`}
              />
            </button>
          </>
        ) : (
          <span className="text-[12px] font-medium text-[var(--min-ink-2)]">判定方式</span>
        )}

        {!hasScoreValues ? (
          <div className="inline-flex h-7 items-center rounded-[8px] bg-[var(--neutral-3)]/70 p-[2px] text-[11.5px] font-semibold dark:bg-[#121215]">
            <span className="inline-flex h-full items-center rounded-[6px] bg-[var(--surface)] px-2.5 text-[var(--primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-[#25252c] dark:text-[#93A4FF] dark:shadow-none">
              对
            </span>
            <span className="inline-flex h-full items-center px-2.5 text-rose-600/90 dark:text-rose-400">
              错
            </span>
          </div>
        ) : (
          <>
            <div className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-[var(--primary)]/10 pl-2.5 pr-2 text-[12px] font-semibold text-[var(--primary)]">
              <span>对</span>
              <div className="inline-flex h-5.5 items-center rounded-[6px] bg-[var(--surface)] px-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:bg-[#141416] dark:shadow-none">
                <button
                  type="button"
                  aria-label="减少对得分"
                  onClick={() => stepScore('pass', -0.5)}
                  className="grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-[4px] text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)] active:scale-90"
                >
                  −
                </button>
                <input
                  type="number"
                  step="0.5"
                  value={passVal}
                  aria-label="对得分"
                  onChange={(e) => updateScore('pass', e.target.value)}
                  className="h-full w-[42px] bg-transparent px-0.5 text-center font-mono text-[11.5px] font-bold tabular-nums text-[var(--min-ink)] [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label="增加对得分"
                  onClick={() => stepScore('pass', 0.5)}
                  className="grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-[4px] text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)] active:scale-90"
                >
                  +
                </button>
              </div>
              <span className="text-[11px] opacity-80">分</span>
            </div>

            <div className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-rose-500/10 pl-2.5 pr-2 text-[12px] font-semibold text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <span>错</span>
              <div className="inline-flex h-5.5 items-center rounded-[6px] bg-[var(--surface)] px-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:bg-[#141416] dark:shadow-none">
                <button
                  type="button"
                  aria-label="减少错得分"
                  onClick={() => stepScore('fail', -0.5)}
                  className="grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-[4px] text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)] active:scale-90"
                >
                  −
                </button>
                <input
                  type="number"
                  step="0.5"
                  value={failVal}
                  aria-label="错得分"
                  onChange={(e) => updateScore('fail', e.target.value)}
                  className="h-full w-[42px] bg-transparent px-0.5 text-center font-mono text-[11.5px] font-bold tabular-nums text-[var(--min-ink)] [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label="增加错得分"
                  onClick={() => stepScore('fail', 0.5)}
                  className="grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-[4px] text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--neutral-3)] active:scale-90"
                >
                  +
                </button>
              </div>
              <span className="text-[11px] opacity-80">分</span>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => onChange({ ...value, allowNotApplicable: !allowNA })}
          className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-[8px] px-2.5 text-[11.5px] font-semibold transition active:scale-[0.98] ${
            allowNA
              ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:bg-[#24242a]'
              : 'bg-[var(--neutral-3)]/70 text-[var(--min-ink-3)] hover:text-[var(--min-ink)] dark:bg-[#242428]'
          }`}
        >
          {allowNA ? <Ico name="check" size={11} /> : null}
          <span>不适用</span>
        </button>

        {!hideScoreInputs && onCopyPrevious ? (
          <button
            type="button"
            onClick={onCopyPrevious}
            className="inline-flex h-7 cursor-pointer items-center rounded-[8px] px-2 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--primary)] active:scale-[0.98]"
          >
            套用上一项
          </button>
        ) : null}
      </div>

      {/* 整改时效设置 */}
      {!hideRectifyHours ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[12px] font-medium text-[var(--min-ink-2)]">整改时效</span>
          {RECTIFY_HOUR_PRESETS.map((preset) => {
            const currentHours = value.rectifyHours ?? 48
            const active = currentHours === preset.hours
            return (
              <button
                key={preset.hours}
                type="button"
                onClick={() => onChange({ ...value, rectifyHours: preset.hours })}
                className={`inline-flex h-7 cursor-pointer items-center rounded-[8px] px-2 text-[11.5px] font-semibold tabular-nums transition active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--neutral-3)]/70 text-[var(--min-ink-2)] hover:text-[var(--min-ink)] dark:bg-[#242428]'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

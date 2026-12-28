import Ico from '@/components/Ico'
import { toast } from '@/lib/toast'

export type ScoreDisplayMode = 'score' | 'pass_fail'

export interface PhotoScoreFields {
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: ScoreDisplayMode
  allowNotApplicable?: boolean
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
      <span>{photoCount} 张</span>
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
  const hasScores = scores.length >= 2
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
}

/** 极简统一的「需拍照 + 对/错按钮设分值 + 不适用」编辑条 */
export function ItemPhotoScoreControls({
  value,
  onChange,
  onCopyPrevious
}: ItemPhotoScoreControlsProps) {
  const needPhoto = Boolean(value.requirePhoto)
  const count = value.photoCount ?? 1
  const scores = value.scoreOptions ?? []
  const allowNA = Boolean(value.allowNotApplicable)

  const passVal = scores.length >= 1 ? scores[0] : 1
  const failVal = scores.length >= 2 ? scores[scores.length - 1] : 0

  const updateScore = (which: 'pass' | 'fail', raw: string) => {
    const num = parseScoreInput(raw)
    if (num === null) return
    const nextPass = which === 'pass' ? num : passVal
    const nextFail = which === 'fail' ? num : failVal
    if (nextPass === nextFail) {
      toast('「对」和「错」的分值不能相同', 'warning')
      return
    }
    const sorted = [nextPass, nextFail].sort((a, b) => b - a) as [number, number]
    onChange({
      ...value,
      scoreMode: 'pass_fail',
      scoreOptions: sorted
    })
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
            <span className="min-w-[34px] text-center font-mono text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)]">
              {count} 张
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

      {/* 对 / 错 按钮分值设置 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-medium text-[var(--min-ink-2)]">打分按钮</span>

        <label className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-[var(--primary)]/10 pl-2.5 pr-2 text-[12px] font-semibold text-[var(--primary)]">
          <span>对</span>
          <input
            type="number"
            step="0.5"
            value={passVal}
            aria-label="对得分"
            onChange={(e) => updateScore('pass', e.target.value)}
            className="h-5 w-[46px] rounded-[5px] bg-[var(--surface)] px-1 text-center font-mono text-[11.5px] font-bold tabular-nums text-[var(--min-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.06)] focus:outline-none dark:bg-[#141416] dark:shadow-none"
          />
          <span className="text-[11px] opacity-80">分</span>
        </label>

        <label className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-rose-500/10 pl-2.5 pr-2 text-[12px] font-semibold text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <span>错</span>
          <input
            type="number"
            step="0.5"
            value={failVal}
            aria-label="错得分"
            onChange={(e) => updateScore('fail', e.target.value)}
            className="h-5 w-[46px] rounded-[5px] bg-[var(--surface)] px-1 text-center font-mono text-[11.5px] font-bold tabular-nums text-[var(--min-ink)] shadow-[0_1px_2px_rgba(15,23,42,0.06)] focus:outline-none dark:bg-[#141416] dark:shadow-none"
          />
          <span className="text-[11px] opacity-80">分</span>
        </label>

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

        {onCopyPrevious ? (
          <button
            type="button"
            onClick={onCopyPrevious}
            className="inline-flex h-7 cursor-pointer items-center rounded-[8px] px-2 text-[11.5px] font-medium text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--primary)] active:scale-[0.98]"
          >
            套用上一项
          </button>
        ) : null}
      </div>
    </div>
  )
}

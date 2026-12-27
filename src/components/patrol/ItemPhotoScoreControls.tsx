import { useState } from 'react'
import Ico from '@/components/Ico'
import { toast } from '@/lib/toast'

export interface PhotoScoreFields {
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  allowNotApplicable?: boolean
}

export function formatScoreChip(v: number): string {
  return v > 0 ? `+${v}` : String(v)
}

export function scoreChipClass(v: number): string {
  if (v < 0) return 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
  if (v >= 3) return 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
  if (v >= 2) return 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
  if (v > 0) return 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
  return 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] dark:bg-[#242428]'
}

function parseScoreInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/分$/u, '')
  if (!cleaned) return null
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num < -100 || num > 100) return null
  return Math.round(num * 10) / 10
}

function isNotApplicableKeyword(raw: string): boolean {
  const s = raw.trim()
  return s === '不适用' || s === '不合适' || s === '不适合' || s.toUpperCase() === 'N/A'
}

export interface ItemPhotoScoreBadgesProps {
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  allowNotApplicable?: boolean
}

/** 列表行展示用的拍照与打分徽章 */
export function ItemPhotoScoreBadges({
  requirePhoto,
  photoCount = 1,
  scoreOptions,
  allowNotApplicable
}: ItemPhotoScoreBadgesProps) {
  const scores = scoreOptions ?? []
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {requirePhoto ? (
        <span className="inline-flex items-center rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[var(--min-blue-ink)]">
          拍照 {photoCount} 张
        </span>
      ) : (
        <span className="text-[11px] text-[var(--min-ink-3)]">免拍照</span>
      )}
      {scores.map((s) => (
        <span
          key={s}
          className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${scoreChipClass(s)}`}
        >
          {formatScoreChip(s)}
        </span>
      ))}
      {allowNotApplicable ? (
        <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
          不适用
        </span>
      ) : null}
    </div>
  )
}

export interface ItemPhotoScoreControlsProps {
  value: PhotoScoreFields
  onChange: (patch: PhotoScoreFields) => void
  onCopyPrevious?: () => void
}

/** 通用「需拍照 + 张数 + 打分按钮（正/0/负/不适用）+ 一键套用上一个打分」编辑条 */
export function ItemPhotoScoreControls({
  value,
  onChange,
  onCopyPrevious
}: ItemPhotoScoreControlsProps) {
  const [draft, setDraft] = useState('')
  const needPhoto = Boolean(value.requirePhoto)
  const count = value.photoCount ?? 1
  const scores = value.scoreOptions ?? []
  const allowNA = Boolean(value.allowNotApplicable)

  const handleAddScore = () => {
    if (isNotApplicableKeyword(draft)) {
      onChange({ ...value, allowNotApplicable: true })
      setDraft('')
      return
    }
    const num = parseScoreInput(draft)
    if (num === null) {
      toast('请输入有效分值（如 -2、0、2）或「不适用」', 'warning')
      return
    }
    if (scores.includes(num)) {
      toast('该分值按钮已存在', 'warning')
      return
    }
    onChange({
      ...value,
      scoreOptions: [...scores, num].sort((a, b) => b - a)
    })
    setDraft('')
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {/* 拍照开关与张数 */}
      <div className="flex items-center gap-2">
        <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">需拍照</span>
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
          className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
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
          <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--neutral-7)] bg-[var(--surface)] px-1 py-0.5 dark:bg-[#1f1f23]">
            <button
              type="button"
              onClick={() => onChange({ ...value, photoCount: Math.max(1, count - 1) })}
              className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
            >
              −
            </button>
            <span className="min-w-[38px] text-center font-mono text-[12px] font-semibold tabular-nums text-[var(--min-ink)]">
              {count} 张
            </span>
            <button
              type="button"
              onClick={() => onChange({ ...value, photoCount: Math.min(9, count + 1) })}
              className="grid h-6 w-6 place-items-center rounded-[6px] text-[13px] font-bold text-[var(--min-ink-2)] hover:bg-[var(--neutral-3)]"
            >
              +
            </button>
          </div>
        ) : null}
      </div>

      {/* 打分按钮设置 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] font-semibold text-[var(--min-ink-2)]">打分按钮</span>
        {scores.map((s) => (
          <span
            key={s}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-bold tabular-nums ${scoreChipClass(s)}`}
          >
            <span>{formatScoreChip(s)}</span>
            <button
              type="button"
              aria-label={`移除 ${s} 分`}
              onClick={() =>
                onChange({
                  ...value,
                  scoreOptions: scores.filter((x) => x !== s)
                })
              }
              className="opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </span>
        ))}
        {allowNA ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--min-ink-2)] dark:bg-[#242428]">
            <span>不适用</span>
            <button
              type="button"
              aria-label="移除不适用"
              onClick={() => onChange({ ...value, allowNotApplicable: false })}
              className="opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onChange({ ...value, allowNotApplicable: true })}
            className="inline-flex h-6 items-center gap-0.5 rounded-full border border-dashed border-[var(--neutral-7)] px-2 text-[11px] font-semibold text-[var(--min-ink-3)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
          >
            + 不适用
          </button>
        )}

        <div className="inline-flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleAddScore()
              }
            }}
            placeholder="如 -2"
            className="h-7 w-[64px] rounded-[7px] border border-[var(--neutral-8)] bg-[var(--surface)] px-2 font-mono text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
          />
          <button
            type="button"
            onClick={handleAddScore}
            className="inline-flex h-7 items-center gap-0.5 rounded-[7px] bg-[var(--neutral-3)] px-2 text-[11.5px] font-semibold text-[var(--min-ink)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] dark:bg-[#242428]"
          >
            <Ico name="plus" size={11} />
            <span>打分</span>
          </button>
          {onCopyPrevious ? (
            <button
              type="button"
              onClick={onCopyPrevious}
              className="inline-flex h-7 items-center rounded-[7px] bg-[var(--primary)]/10 px-2.5 text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] active:scale-[0.98]"
            >
              一键套用上一个打分
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

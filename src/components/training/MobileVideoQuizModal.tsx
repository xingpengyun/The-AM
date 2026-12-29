import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  getVideoQuizQuestions,
  markVideoQuizPassed,
  recordWrongQuestions
} from '@/data/training-exam'
import { toast } from '@/lib/toast'

interface MobileVideoQuizModalProps {
  itemId: string
  videoTitle: string
  mode: 'phone' | 'responsive'
  onPassed: () => void
  onRewatchVideo: () => void
  onClose: () => void
}

export default function MobileVideoQuizModal({
  itemId,
  videoTitle,
  mode,
  onPassed,
  onRewatchVideo,
  onClose
}: MobileVideoQuizModalProps) {
  const questions = getVideoQuizQuestions(itemId, videoTitle)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState(false)

  const correctCount = questions.reduce(
    (sum, q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),
    0
  )
  const passThreshold = Math.min(4, questions.length)
  const passed = submitted && correctCount >= passThreshold

  function handleSubmit(): void {
    if (Object.keys(answers).length < questions.length) {
      toast(`请先完成全部 ${questions.length} 道随堂测验题`, 'error')
      return
    }
    setSubmitted(true)

    const wrongEntries = questions
      .filter((q) => answers[q.id] !== q.correctIndex)
      .map((q) => ({
        source: 'video' as const,
        sourceTitle: videoTitle,
        question: q,
        pickedIndex: answers[q.id] ?? -1
      }))

    if (wrongEntries.length > 0) {
      recordWrongQuestions(wrongEntries)
    }

    if (correctCount >= passThreshold) {
      markVideoQuizPassed(itemId)
      toast(
        wrongEntries.length > 0
          ? `随堂测验通过（${correctCount}/${questions.length}），${wrongEntries.length} 道错题已记入错题本`
          : `随堂测验全对通过（${correctCount}/${questions.length}）`,
        'success'
      )
      onPassed()
    } else {
      toast(
        `答对 ${correctCount}/${questions.length} 题未达标（需 ≥ ${passThreshold} 题），错题已记入错题本，请重新观看视频学习`,
        'error'
      )
    }
  }

  const content = (
    <div
      className={`${
        mode === 'responsive'
          ? 'fixed inset-0 z-[9999] h-[100dvh] w-screen'
          : 'absolute inset-0 z-50'
      } flex flex-col bg-[#F5F4FA] dark:bg-[#0D0D10]`}
    >
      <div
        style={
          mode === 'responsive'
            ? { paddingTop: 'max(14px, calc(10px + env(safe-area-inset-top, 0px)))' }
            : undefined
        }
        className="flex shrink-0 items-center justify-between gap-2 bg-white px-4 pb-3 pt-3 shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:bg-[#16161A]"
      >
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-bold text-[#24252C] dark:text-white">
            随堂 5 题测验
          </p>
          <p className="truncate text-[11px] text-[#6E6A7C] dark:text-white/55">{videoTitle}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#EDE8FF] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
          {Object.keys(answers).length} / {questions.length}
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {questions.map((q, idx) => {
          const picked = answers[q.id]
          return (
            <div
              key={q.id}
              className="space-y-2.5 rounded-[18px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
            >
              <p className="text-[13px] font-semibold leading-snug text-[#24252C] dark:text-white">
                {idx + 1}. {q.prompt}
              </p>
              <div className={q.type === 'judge' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
                {q.options.map((opt, optIdx) => {
                  const isPicked = picked === optIdx
                  const isRight = q.correctIndex === optIdx
                  let cls =
                    'bg-[#F5F4FA] text-[#24252C] dark:bg-white/[0.06] dark:text-white/90'
                  if (submitted) {
                    if (isRight) {
                      cls = 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                    } else if (isPicked && !isRight) {
                      cls = 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                    }
                  } else if (isPicked) {
                    cls = 'bg-[#5F33E1] text-white'
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={submitted}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                      className={`w-full rounded-[12px] px-3 py-2 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                        q.type === 'judge' ? 'text-center' : 'text-left'
                      } ${cls}`}
                    >
                      {q.type === 'single' ? `${String.fromCharCode(65 + optIdx)}. ` : ''}
                      {opt}
                    </button>
                  )
                })}
              </div>
              {submitted && q.explanation ? (
                <p className="rounded-xl bg-[#F4F4F5] px-3 py-1.5 text-[11px] text-[#6E6A7C] dark:bg-white/[0.05] dark:text-white/60">
                  解析：{q.explanation}
                </p>
              ) : null}
            </div>
          )
        })}
      </div>

      <div
        style={
          mode === 'responsive'
            ? { paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }
            : undefined
        }
        className="flex shrink-0 items-center gap-2 bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] dark:bg-[#16161A]"
      >
        {!submitted ? (
          <button
            type="button"
            onClick={handleSubmit}
            className="w-full rounded-[14px] bg-[#5F33E1] py-2.5 text-[13.5px] font-bold text-white active:scale-[0.985]"
          >
            提交 5 道随堂题
          </button>
        ) : passed ? (
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-[14px] bg-[#059669] py-2.5 text-[13.5px] font-bold text-white active:scale-[0.985]"
          >
            已通关，继续学习
          </button>
        ) : (
          <button
            type="button"
            onClick={onRewatchVideo}
            className="w-full rounded-[14px] bg-[#E11D48] py-2.5 text-[13.5px] font-bold text-white active:scale-[0.985]"
          >
            未达标（{correctCount}/{questions.length}），重新看视频学习
          </button>
        )}
      </div>
    </div>
  )

  return mode === 'responsive' && typeof document !== 'undefined'
    ? createPortal(content, document.body)
    : content
}

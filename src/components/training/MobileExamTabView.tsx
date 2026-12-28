import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import {
  submitExamAttempt,
  useTrainingExamStore,
  type ExamAssignment,
  type ExamQuestion
} from '@/data/training-exam'
import { toast } from '@/lib/toast'

interface MobileExamTabViewProps {
  storeName?: string
  learnerName: string
}

export default function MobileExamTabView({
  storeName,
  learnerName
}: MobileExamTabViewProps) {
  const examState = useTrainingExamStore()
  const [segment, setSegment] = useState<'todo' | 'passed' | 'wrong'>('todo')
  const [activeExamId, setActiveExamId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [lastResult, setLastResult] = useState<{
    score: number
    passed: boolean
    wrongIds: string[]
  } | null>(null)

  const questionMap = useMemo(
    () => new Map(examState.questions.map((q) => [q.id, q])),
    [examState.questions]
  )

  /* 筛选面向当前门店的考试（targetStores 为空表示全部门店） */
  const myAssignments = useMemo(() => {
    return examState.assignments.filter((a) => {
      if (a.targetStores.length === 0) return true
      if (!storeName) return true
      return a.targetStores.includes(storeName)
    })
  }, [examState.assignments, storeName])

  const latestSubByAssignment = useMemo(() => {
    const map = new Map<string, (typeof examState.submissions)[number]>()
    for (const sub of examState.submissions) {
      if (!map.has(sub.assignmentId)) {
        map.set(sub.assignmentId, sub)
      }
    }
    return map
  }, [examState.submissions])

  const todoList = useMemo(
    () => myAssignments.filter((a) => !latestSubByAssignment.get(a.id)?.passed),
    [myAssignments, latestSubByAssignment]
  )

  const passedList = useMemo(
    () => myAssignments.filter((a) => latestSubByAssignment.get(a.id)?.passed),
    [myAssignments, latestSubByAssignment]
  )

  const wrongQuestions = useMemo<ExamQuestion[]>(() => {
    const wrongIdSet = new Set<string>()
    for (const sub of examState.submissions) {
      for (const qid of sub.wrongQuestionIds) {
        wrongIdSet.add(qid)
      }
    }
    return Array.from(wrongIdSet)
      .map((id) => questionMap.get(id))
      .filter((q): q is ExamQuestion => Boolean(q))
  }, [examState.submissions, questionMap])

  const activeExam: ExamAssignment | null = useMemo(
    () => myAssignments.find((a) => a.id === activeExamId) ?? null,
    [myAssignments, activeExamId]
  )

  const activeQuestions: ExamQuestion[] = useMemo(() => {
    if (!activeExam) return []
    return activeExam.questionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is ExamQuestion => Boolean(q))
  }, [activeExam, questionMap])

  function startExam(assignmentId: string): void {
    setActiveExamId(assignmentId)
    setAnswers({})
    setLastResult(null)
  }

  function handleSubmitExam(): void {
    if (!activeExam) return
    if (Object.keys(answers).length < activeQuestions.length) {
      toast(`还有 ${activeQuestions.length - Object.keys(answers).length} 题未作答`, 'error')
      return
    }
    const sub = submitExamAttempt({
      assignmentId: activeExam.id,
      storeName: storeName || '直营示范店',
      learnerName,
      answers
    })
    setLastResult({
      score: sub.score,
      passed: sub.passed,
      wrongIds: sub.wrongQuestionIds
    })
    toast(
      sub.passed ? `考核通过！得分 ${sub.score} 分` : `本次得分 ${sub.score} 分，未达及格线请重考`,
      sub.passed ? 'success' : 'error'
    )
  }

  /* ==================== 沉浸式答题页 ==================== */
  if (activeExam) {
    return (
      <div className="space-y-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveExamId(null)
              setLastResult(null)
            }}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
            aria-label="返回考核认证"
          >
            <Ico name="chevron-left" size={16} />
          </button>
          <h2 className="truncate text-[15.5px] font-bold text-[#24252C] dark:text-white">
            {activeExam.title}
          </h2>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-[#6E6A7C] dark:text-white/55">
            {Object.keys(answers).length}/{activeQuestions.length}
          </span>
        </div>

        {lastResult ? (
          <div className="rounded-[22px] bg-white p-5 text-center shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]">
            <p className="text-[12px] font-semibold text-[#6E6A7C] dark:text-white/55">本次成绩</p>
            <p
              className={`mt-1 text-[34px] font-extrabold tabular-nums ${
                lastResult.passed ? 'text-[#059669]' : 'text-[#E11D48]'
              }`}
            >
              {lastResult.score} 分
            </p>
            <p className="mt-1 text-[12.5px] font-semibold text-[#24252C] dark:text-white">
              {lastResult.passed
                ? '恭喜通过本次考核认证！'
                : `需达到 ${activeExam.passScore} 分及格，请查看下方解析后重考`}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {!lastResult.passed ? (
                <button
                  type="button"
                  onClick={() => startExam(activeExam.id)}
                  className="rounded-full bg-[#5F33E1] px-4 py-2 text-[12px] font-semibold text-white active:scale-95"
                >
                  重新作答
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setActiveExamId(null)
                  setLastResult(null)
                }}
                className="rounded-full bg-[#F4F4F5] px-4 py-2 text-[12px] font-semibold text-[#24252C] active:scale-95 dark:bg-white/10 dark:text-white"
              >
                返回列表
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-3">
          {activeQuestions.map((q, qIdx) => {
            const picked = answers[q.id]
            const showReview = lastResult !== null
            return (
              <div
                key={q.id}
                className="space-y-2.5 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 rounded-md bg-[#EDE8FF] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
                    {qIdx + 1}
                  </span>
                  <p className="text-[13.5px] font-semibold leading-snug text-[#24252C] dark:text-white">
                    {q.prompt}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = picked === optIdx
                    const isRight = q.correctIndex === optIdx
                    let cls =
                      'bg-[#F5F4FA] text-[#24252C] dark:bg-white/[0.06] dark:text-white/90'
                    if (showReview) {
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
                        disabled={showReview}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`flex w-full items-center gap-2.5 rounded-[13px] px-3.5 py-2.5 text-left text-[12.5px] font-medium transition active:scale-[0.99] ${cls}`}
                      >
                        <span className="text-[11px] font-bold opacity-80">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    )
                  })}
                </div>

                {showReview && q.explanation ? (
                  <p className="rounded-xl bg-[#F4F4F5] px-3 py-2 text-[11.5px] leading-relaxed text-[#6E6A7C] dark:bg-white/[0.05] dark:text-white/65">
                    解析：{q.explanation}
                  </p>
                ) : null}
              </div>
            )
          })}
        </div>

        {!lastResult ? (
          <button
            type="button"
            onClick={handleSubmitExam}
            className="w-full rounded-[16px] bg-[#5F33E1] py-3 text-[13.5px] font-bold text-white shadow-[0_12px_24px_-8px_rgba(95,51,225,0.55)] transition active:scale-[0.985]"
          >
            提交试卷
          </button>
        ) : null}
      </div>
    )
  }

  /* ==================== 考核认证主列表 ==================== */
  return (
    <div className="space-y-4 pt-1 pb-4">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[19px] font-bold tracking-tight text-[var(--ios-ink)]">考核认证</h2>
        <span className="text-[11.5px] font-medium tabular-nums text-[var(--ios-ink-3)]">
          已通过 {passedList.length} / {myAssignments.length}
        </span>
      </div>

      <div className="ios-segment grid grid-cols-3 rounded-full p-1 text-[11.5px] font-semibold">
        {(
          [
            { key: 'todo', label: `待考核 (${todoList.length})` },
            { key: 'passed', label: `已认证 (${passedList.length})` },
            { key: 'wrong', label: `错题本 (${wrongQuestions.length})` }
          ] as const
        ).map((seg) => (
          <button
            key={seg.key}
            type="button"
            onClick={() => setSegment(seg.key)}
            className={`rounded-full py-1.5 transition-all ${
              segment === seg.key
                ? 'bg-[var(--primary,#5F33E1)] text-white shadow-xs'
                : 'text-[var(--ios-ink-3)]'
            }`}
          >
            {seg.label}
          </button>
        ))}
      </div>

      {segment === 'todo' ? (
        todoList.length === 0 ? (
          <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
            当前暂无待考核试卷
          </div>
        ) : (
          <div className="space-y-3">
            {todoList.map((exam) => {
              const prevSub = latestSubByAssignment.get(exam.id)
              return (
                <div
                  key={exam.id}
                  className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-bold text-[#24252C] dark:text-white">
                        {exam.title}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#6E6A7C] dark:text-white/55">
                        {exam.questionIds.length} 题 · {exam.passScore} 分及格 · 截止 {exam.deadline}
                      </p>
                    </div>
                    {prevSub ? (
                      <span className="shrink-0 rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#E11D48]">
                        上次 {prevSub.score}分
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => startExam(exam.id)}
                    className="w-full rounded-[13px] bg-[#5F33E1] py-2 text-[12.5px] font-bold text-white transition active:scale-[0.985]"
                  >
                    {prevSub ? '重新考核' : '开始考核'}
                  </button>
                </div>
              )
            })}
          </div>
        )
      ) : segment === 'passed' ? (
        passedList.length === 0 ? (
          <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
            暂无已认证记录
          </div>
        ) : (
          <div className="space-y-3">
            {passedList.map((exam) => {
              const sub = latestSubByAssignment.get(exam.id)
              return (
                <div
                  key={exam.id}
                  className="flex items-center justify-between gap-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-[#24252C] dark:text-white">
                      {exam.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6E6A7C] dark:text-white/50">
                      通过时间 {sub?.submittedAt ?? '-'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#E5F7F0] px-3 py-1 text-[12px] font-bold tabular-nums text-[#059669]">
                    {sub?.score ?? 100} 分
                  </span>
                </div>
              )
            })}
          </div>
        )
      ) : wrongQuestions.length === 0 ? (
        <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
          暂无错题，保持优秀！
        </div>
      ) : (
        <div className="space-y-3">
          {wrongQuestions.map((q, idx) => (
            <div
              key={q.id}
              className="space-y-2 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
            >
              <p className="text-[13px] font-semibold text-[#24252C] dark:text-white">
                {idx + 1}. {q.prompt}
              </p>
              <p className="text-[12px] font-semibold text-[#059669]">
                正确答案：{q.options[q.correctIndex]}
              </p>
              {q.explanation ? (
                <p className="text-[11.5px] text-[#6E6A7C] dark:text-white/60">{q.explanation}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

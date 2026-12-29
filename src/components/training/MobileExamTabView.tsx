import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Ico from '@/components/Ico'
import {
  recordWrongQuestions,
  removeWrongQuestion,
  submitExamAttempt,
  useTrainingExamStore,
  type ExamAssignment,
  type ExamQuestion,
  type ExamSubmission
} from '@/data/training-exam'
import { toast } from '@/lib/toast'

interface MobileExamTabViewProps {
  mode?: 'phone' | 'responsive'
  storeName?: string
  learnerName: string
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function sourceLabel(source: 'video' | 'exam' | 'daily', title: string): string {
  if (source === 'video') return `随堂测验 · ${title}`
  if (source === 'exam') return `正式考试 · ${title}`
  return '日常刷题'
}

export default function MobileExamTabView({
  mode = 'responsive',
  storeName,
  learnerName
}: MobileExamTabViewProps) {
  const examState = useTrainingExamStore()
  const [segment, setSegment] = useState<'todo' | 'wrong'>('todo')

  /* ---------- 正式考试（全屏锁屏 + 限时 + 防切屏） ---------- */
  const [activeExamId, setActiveExamId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [examResult, setExamResult] = useState<ExamSubmission | null>(null)

  /* ---------- 日常刷题（自由练习，不限时、不防切屏） ---------- */
  const [dailyPracticeOpen, setDailyPracticeOpen] = useState(false)
  const [dailyIndex, setDailyIndex] = useState(0)
  const [dailyPickedMap, setDailyPickedMap] = useState<Record<string, number>>({})

  const answersRef = useRef<Record<string, number>>({})
  answersRef.current = answers
  const remainingRef = useRef(0)
  remainingRef.current = remainingSeconds
  const examFinishedRef = useRef(false)
  const totalSecondsRef = useRef(0)

  const questionMap = useMemo(
    () => new Map(examState.questions.map((q) => [q.id, q])),
    [examState.questions]
  )

  /* 筛选面向当前门店的正式考试（targetStores 为空表示全部门店） */
  const myAssignments = useMemo(() => {
    return examState.assignments.filter((a) => {
      if (a.targetStores.length === 0) return true
      if (!storeName) return true
      return a.targetStores.includes(storeName)
    })
  }, [examState.assignments, storeName])

  const latestSubByAssignment = useMemo(() => {
    const map = new Map<string, ExamSubmission>()
    for (const sub of examState.submissions) {
      if (!map.has(sub.assignmentId)) {
        map.set(sub.assignmentId, sub)
      }
    }
    return map
  }, [examState.submissions])

  const pendingExamCount = useMemo(
    () => myAssignments.filter((a) => !latestSubByAssignment.has(a.id)).length,
    [myAssignments, latestSubByAssignment]
  )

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

  const finalizeExam = useCallback(
    (opts: { cheated?: boolean; failReason?: string; forceTimeout?: boolean }) => {
      if (!activeExam || examFinishedRef.current) return
      examFinishedRef.current = true
      const usedSeconds = Math.max(0, totalSecondsRef.current - remainingRef.current)
      const sub = submitExamAttempt({
        assignmentId: activeExam.id,
        storeName: storeName || '直营示范店',
        learnerName,
        answers: answersRef.current,
        cheated: opts.cheated,
        failReason: opts.failReason,
        usedSeconds
      })
      setExamResult(sub)
      if (sub.status === 'cheated') {
        toast('检测到切屏/离开考试页面，已直接判定考试失败', 'error')
      } else if (opts.forceTimeout) {
        toast(
          sub.passed
            ? `考试时间到自动交卷，得分 ${sub.score} 分（通过）`
            : `考试时间到自动交卷，得分 ${sub.score} 分（未及格）`,
          sub.passed ? 'success' : 'error'
        )
      } else {
        toast(
          sub.passed ? `考核通过，得分 ${sub.score} 分` : `本次得分 ${sub.score} 分，未达及格线`,
          sub.passed ? 'success' : 'error'
        )
      }
    },
    [activeExam, learnerName, storeName]
  )

  function startFormalExam(assignment: ExamAssignment): void {
    if (latestSubByAssignment.has(assignment.id)) {
      toast('该场考试已完成，不允许重复作答', 'warning')
      return
    }
    const totalSec = Math.max(60, (assignment.durationMinutes || 30) * 60)
    totalSecondsRef.current = totalSec
    examFinishedRef.current = false
    setAnswers({})
    setExamResult(null)
    setRemainingSeconds(totalSec)
    setActiveExamId(assignment.id)
  }

  function handleManualSubmit(): void {
    if (!activeExam || examFinishedRef.current) return
    if (Object.keys(answers).length < activeQuestions.length) {
      toast(`还有 ${activeQuestions.length - Object.keys(answers).length} 题未作答，全部完成后才可交卷`, 'error')
      return
    }
    finalizeExam({})
  }

  /* 倒计时 */
  useEffect(() => {
    if (!activeExam || examResult) return
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          finalizeExam({ forceTimeout: true, failReason: '考试时间到自动交卷' })
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [activeExam, examResult, finalizeExam])

  /* 防切屏（visibilitychange + window blur）与禁止浏览器返回（popstate） */
  useEffect(() => {
    if (!activeExam || examResult) return

    const handleVisibilityChange = () => {
      if (document.hidden) {
        finalizeExam({
          cheated: true,
          failReason: '考试期间切屏或切换至后台，判定考试失败'
        })
      }
    }

    const handleWindowBlur = () => {
      finalizeExam({
        cheated: true,
        failReason: '考试期间离开当前考试窗口，判定考试失败'
      })
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }

    const lockHistory = () => {
      try {
        window.history.pushState({ examLock: true }, '', window.location.href)
      } catch {
        /* ignore */
      }
    }
    lockHistory()

    const handlePopState = () => {
      if (!examFinishedRef.current) {
        lockHistory()
        toast('考试期间不可返回，请完成答题后交卷', 'error')
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('popstate', handlePopState)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleWindowBlur)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [activeExam, examResult, finalizeExam])

  /* ---------- 日常刷题选答案 ---------- */
  function handlePickDailyOption(q: ExamQuestion, optIdx: number): void {
    if (dailyPickedMap[q.id] !== undefined) return
    setDailyPickedMap((prev) => ({ ...prev, [q.id]: optIdx }))
    if (optIdx !== q.correctIndex) {
      recordWrongQuestions([
        {
          source: 'daily',
          sourceTitle: '日常刷题',
          question: q,
          pickedIndex: optIdx
        }
      ])
    }
  }

  /* ==================== 正式考试全屏锁屏浮层 ==================== */
  if (activeExam) {
    const answeredCount = Object.keys(answers).length
    const isUrgent = remainingSeconds <= 60 && !examResult

    const examOverlay = (
      <div
        className={`${
          mode === 'responsive'
            ? 'fixed inset-0 z-[9999] h-[100dvh] w-screen'
            : 'fixed inset-0 z-[9999] h-screen w-screen'
        } flex flex-col bg-[#F5F4FA] dark:bg-[#0D0D10]`}
      >
        {/* 顶栏：仅考试标题、防切屏锁定状态与实时倒计时，禁止返回 */}
        <div
          style={{ paddingTop: 'max(14px, calc(10px + env(safe-area-inset-top, 0px)))' }}
          className="flex shrink-0 items-center justify-between gap-3 bg-white px-4 pb-3 shadow-[0_1px_6px_rgba(15,23,42,0.06)] dark:bg-[#16161A]"
        >
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-bold text-[#24252C] dark:text-white">
              {activeExam.title}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-[#E11D48] dark:text-[#FDA4AF]">
              {examResult ? '考试已结束' : '防切屏已开启 · 切屏直接判失败'}
            </p>
          </div>
          {!examResult ? (
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-extrabold tabular-nums ${
                isUrgent
                  ? 'bg-[#FFE4E6] text-[#E11D48]'
                  : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/25 dark:text-[#C4B5FD]'
              }`}
            >
              {formatCountdown(remainingSeconds)}
            </span>
          ) : null}
        </div>

        {/* 答题区 / 结果区 */}
        <div className="mx-auto flex-1 w-full max-w-[560px] space-y-3 overflow-y-auto px-4 py-4">
          {examResult ? (
            <div className="rounded-[22px] bg-white p-6 text-center shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]">
              <p className="text-[12px] font-semibold text-[#6E6A7C] dark:text-white/55">
                {examResult.status === 'cheated'
                  ? '违纪判定'
                  : examResult.passed
                    ? '考核通过'
                    : '未达及格线'}
              </p>
              <p
                className={`mt-1.5 text-[34px] font-extrabold tabular-nums ${
                  examResult.status === 'passed' ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {examResult.status === 'cheated' ? '考试失败' : `${examResult.score} 分`}
              </p>
              {examResult.failReason ? (
                <p className="mt-2 rounded-xl bg-[#FFE4E6]/80 px-3 py-2 text-[12px] font-semibold text-[#E11D48] dark:bg-[#E11D48]/18 dark:text-[#FDA4AF]">
                  {examResult.failReason}
                </p>
              ) : null}
              <p className="mt-2 text-[11.5px] text-[#6E6A7C] dark:text-white/55">
                及格线 {activeExam.passScore} 分 · 答错 {examResult.wrongQuestionIds.length} 题（已同步至错题本）
              </p>
            </div>
          ) : null}

          {examResult?.status !== 'cheated' ? (
            <div className="space-y-3">
              {activeQuestions.map((q, idx) => {
                const picked = answers[q.id]
                const showReview = Boolean(examResult)
                return (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded-md bg-[#EDE8FF] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
                        {idx + 1}/{activeQuestions.length}
                      </span>
                      <p className="text-[13.5px] font-semibold leading-snug text-[#24252C] dark:text-white">
                        {q.prompt}
                      </p>
                    </div>
                    <div className={q.type === 'judge' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx
                        const isRight = q.correctIndex === optIdx
                        let cls =
                          'bg-[#F5F4FA] text-[#24252C] dark:bg-white/[0.06] dark:text-white/90'
                        if (showReview) {
                          if (isRight) {
                            cls =
                              'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                          } else if (isPicked && !isRight) {
                            cls =
                              'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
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
                            className={`w-full rounded-[13px] px-3.5 py-2.5 text-[12.5px] font-medium transition active:scale-[0.985] ${
                              q.type === 'judge' ? 'text-center font-semibold' : 'text-left'
                            } ${cls}`}
                          >
                            {q.type === 'single' ? `${String.fromCharCode(65 + optIdx)}. ` : ''}
                            {opt}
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
          ) : null}
        </div>

        {/* 底部操作栏：未交卷时仅允许交卷，交卷后方可退出 */}
        <div
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
          className="shrink-0 bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] dark:bg-[#16161A]"
        >
          <div className="mx-auto w-full max-w-[560px]">
            {!examResult ? (
              <button
                type="button"
                onClick={handleManualSubmit}
                className="w-full rounded-[15px] bg-[#5F33E1] py-3 text-[13.5px] font-bold text-white shadow-[0_12px_24px_-8px_rgba(95,51,225,0.45)] transition active:scale-[0.985]"
              >
                提交试卷（已答 {answeredCount}/{activeQuestions.length}）
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveExamId(null)
                  setExamResult(null)
                }}
                className="w-full rounded-[15px] bg-[#24252C] py-3 text-[13.5px] font-bold text-white transition active:scale-[0.985] dark:bg-white dark:text-[#111]"
              >
                返回待考核
              </button>
            )}
          </div>
        </div>
      </div>
    )

    return typeof document !== 'undefined' ? createPortal(examOverlay, document.body) : examOverlay
  }

  /* ==================== 日常刷题练习页（自由退出、不限切屏） ==================== */
  if (dailyPracticeOpen) {
    const qList = examState.questions
    const currentQ = qList[dailyIndex] ?? qList[0]
    const picked = currentQ ? dailyPickedMap[currentQ.id] : undefined
    const answered = picked !== undefined

    return (
      <div className="space-y-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDailyPracticeOpen(false)}
            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-[#24252C] shadow-[0_4px_12px_rgba(15,23,42,0.06)] dark:bg-[#1A1A1D] dark:text-white"
          >
            <Ico name="chevron-left" size={14} />
            返回
          </button>
          <span className="text-[12px] font-semibold tabular-nums text-[var(--ios-ink-3)]">
            日常刷题 {qList.length > 0 ? `${dailyIndex + 1} / ${qList.length}` : '0 / 0'}
          </span>
        </div>

        {currentQ ? (
          <div className="space-y-3 rounded-[22px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md bg-[#EDE8FF] px-2 py-0.5 text-[10.5px] font-bold text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
                {currentQ.type === 'judge' ? '判断题' : '单选题'}
              </span>
              {currentQ.category ? (
                <span className="text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">
                  {currentQ.category}
                </span>
              ) : null}
            </div>

            <p className="text-[14px] font-semibold leading-relaxed text-[#24252C] dark:text-white">
              {currentQ.prompt}
            </p>

            <div className={currentQ.type === 'judge' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
              {currentQ.options.map((opt, optIdx) => {
                const isPicked = picked === optIdx
                const isRight = currentQ.correctIndex === optIdx
                let cls = 'bg-[#F5F4FA] text-[#24252C] dark:bg-white/[0.06] dark:text-white/90'
                if (answered) {
                  if (isRight) {
                    cls = 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                  } else if (isPicked && !isRight) {
                    cls = 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                  }
                }
                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={answered}
                    onClick={() => handlePickDailyOption(currentQ, optIdx)}
                    className={`w-full rounded-[13px] px-3.5 py-2.5 text-[13px] font-medium transition active:scale-[0.985] ${
                      currentQ.type === 'judge' ? 'text-center font-semibold' : 'text-left'
                    } ${cls}`}
                  >
                    {currentQ.type === 'single' ? `${String.fromCharCode(65 + optIdx)}. ` : ''}
                    {opt}
                  </button>
                )
              })}
            </div>

            {answered ? (
              <div className="space-y-1.5 rounded-2xl bg-[#F5F4FA] p-3 text-[12px] dark:bg-white/[0.05]">
                <p
                  className={`font-bold ${
                    picked === currentQ.correctIndex ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}
                >
                  {picked === currentQ.correctIndex
                    ? '回答正确'
                    : `回答错误，已记入错题本（正确答案：${currentQ.options[currentQ.correctIndex]}）`}
                </p>
                {currentQ.explanation ? (
                  <p className="leading-relaxed text-[#6E6A7C] dark:text-white/65">
                    解析：{currentQ.explanation}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={dailyIndex === 0}
                onClick={() => setDailyIndex((i) => Math.max(0, i - 1))}
                className="flex-1 rounded-[13px] bg-[#F5F4FA] py-2.5 text-[12.5px] font-semibold text-[#24252C] disabled:opacity-40 dark:bg-white/[0.07] dark:text-white"
              >
                上一题
              </button>
              <button
                type="button"
                onClick={() => {
                  if (dailyIndex + 1 < qList.length) {
                    setDailyIndex((i) => i + 1)
                  } else {
                    setDailyPickedMap({})
                    setDailyIndex(0)
                    toast('已完成本轮日常刷题，已重新开始', 'success')
                  }
                }}
                className="flex-1 rounded-[13px] bg-[#5F33E1] py-2.5 text-[12.5px] font-bold text-white active:scale-[0.985]"
              >
                {dailyIndex + 1 < qList.length ? '下一题' : '再来一轮'}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] dark:bg-[#1A1A1D] dark:text-white/55">
            题库暂无日常练习题
          </div>
        )}
      </div>
    )
  }

  /* ==================== 主视图：待考核 / 错题本（已移除「已认证」） ==================== */
  return (
    <div className="space-y-4 pt-1 pb-4">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-[19px] font-bold tracking-tight text-[var(--ios-ink)]">考核与刷题</h2>
        {pendingExamCount > 0 ? (
          <span className="rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]">
            {pendingExamCount} 场考试待完成
          </span>
        ) : null}
      </div>

      <div className="ios-segment grid grid-cols-2 rounded-full p-1 text-[12px] font-semibold">
        {(
          [
            { key: 'todo', label: `待考核${pendingExamCount > 0 ? ` (${pendingExamCount})` : ''}` },
            { key: 'wrong', label: `错题本 (${examState.wrongBook.length})` }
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
        <div className="space-y-4">
          {/* ① 推送的正式考试栏（置顶） */}
          {myAssignments.length > 0 ? (
            <div className="space-y-2.5">
              <p className="px-0.5 text-[12px] font-bold text-[var(--ios-ink-2)]">总部推送考试</p>
              {myAssignments.map((exam) => {
                const sub = latestSubByAssignment.get(exam.id)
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
                          {exam.questionIds.length} 题 · 限时 {exam.durationMinutes} 分钟 ·{' '}
                          {exam.passScore} 分及格
                        </p>
                      </div>
                      {sub ? (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            sub.status === 'passed'
                              ? 'bg-[#E5F7F0] text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]'
                              : 'bg-[#FFE4E6] text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]'
                          }`}
                        >
                          {sub.status === 'cheated'
                            ? '切屏判定失败'
                            : sub.passed
                              ? `已通过 · ${sub.score}分`
                              : `未及格 · ${sub.score}分`}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[10.5px] font-bold text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]">
                          禁切屏 · 禁返回
                        </span>
                      )}
                    </div>

                    {!sub ? (
                      <button
                        type="button"
                        onClick={() => startFormalExam(exam)}
                        className="w-full rounded-[14px] bg-[#5F33E1] py-2.5 text-[13px] font-bold text-white transition active:scale-[0.985]"
                      >
                        开始考试（限时 {exam.durationMinutes} 分钟）
                      </button>
                    ) : sub.failReason ? (
                      <p className="rounded-xl bg-[#FFE4E6]/65 px-3 py-1.5 text-[11px] font-medium text-[#E11D48] dark:bg-[#E11D48]/15 dark:text-[#FDA4AF]">
                        {sub.failReason}
                      </p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          ) : null}

          {/* ② 日常刷题（默认常驻） */}
          <div className="space-y-2.5">
            <p className="px-0.5 text-[12px] font-bold text-[var(--ios-ink-2)]">日常刷题</p>
            <div className="space-y-3 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[14.5px] font-bold text-[#24252C] dark:text-white">
                    SOP 公共题库日常练习
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6E6A7C] dark:text-white/55">
                    共 {examState.questions.length} 道题 · 随时作答 · 错题自动入错题本
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#EDE8FF] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
                  {Object.keys(dailyPickedMap).length}/{examState.questions.length}
                </span>
              </div>
              <button
                type="button"
                disabled={examState.questions.length === 0}
                onClick={() => setDailyPracticeOpen(true)}
                className="w-full rounded-[14px] bg-[#24252C] py-2.5 text-[13px] font-bold text-white transition active:scale-[0.985] disabled:opacity-40 dark:bg-white dark:text-[#111]"
              >
                开始日常刷题
              </button>
            </div>
          </div>
        </div>
      ) : examState.wrongBook.length === 0 ? (
        <div className="rounded-[20px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
          暂无错题记录
        </div>
      ) : (
        <div className="space-y-3">
          {examState.wrongBook.map((entry) => (
            <div
              key={entry.id}
              className="space-y-2 rounded-[20px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate rounded-full bg-[#EDE8FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#C4B5FD]">
                  {sourceLabel(entry.source, entry.sourceTitle)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    removeWrongQuestion(entry.id)
                    toast('已移出错题本', 'info')
                  }}
                  className="shrink-0 text-[11px] font-semibold text-[#6E6A7C] hover:text-[#24252C] dark:text-white/55 dark:hover:text-white"
                >
                  已掌握
                </button>
              </div>
              <p className="text-[13.5px] font-semibold leading-snug text-[#24252C] dark:text-white">
                {entry.question.prompt}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
                {entry.pickedIndex >= 0 && entry.question.options[entry.pickedIndex] ? (
                  <span className="rounded-lg bg-[#FFE4E6] px-2 py-0.5 text-[#E11D48] dark:bg-[#E11D48]/20 dark:text-[#FDA4AF]">
                    曾选：{entry.question.options[entry.pickedIndex]}
                  </span>
                ) : null}
                <span className="rounded-lg bg-[#E5F7F0] px-2 py-0.5 text-[#059669] dark:bg-[#10B981]/20 dark:text-[#6EE7B7]">
                  正确：{entry.question.options[entry.question.correctIndex]}
                </span>
              </div>
              {entry.question.explanation ? (
                <p className="rounded-xl bg-[#F4F4F5] px-3 py-1.5 text-[11.5px] text-[#6E6A7C] dark:bg-white/[0.05] dark:text-white/65">
                  解析：{entry.question.explanation}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

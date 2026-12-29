import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import {
  buildDefaultVideoQuiz,
  getVideoQuizQuestions,
  saveVideoQuiz,
  type ExamQuestion
} from '@/data/training-exam'
import { BACKDROP_TRANSITION, BACKDROP_VARIANTS, SPRING_PANEL, SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'

interface VideoQuizEditorModalProps {
  open: boolean
  itemId: string
  videoTitle: string
  onClose: () => void
}

export default function VideoQuizEditorModal({
  open,
  itemId,
  videoTitle,
  onClose
}: VideoQuizEditorModalProps) {
  const [questions, setQuestions] = useState<ExamQuestion[]>(() =>
    getVideoQuizQuestions(itemId, videoTitle).map((q, idx) => ({
      ...q,
      id: `${itemId}-vq-${idx + 1}`,
      options: q.type === 'judge' ? ['正确', '错误'] : [...q.options]
    }))
  )
  const [activeIdx, setActiveIdx] = useState(0)

  const current = questions[activeIdx] ?? questions[0]

  function updateItem(idx: number, patch: Partial<ExamQuestion>): void {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)))
  }

  function handleSwitchType(idx: number, nextType: 'judge' | 'single'): void {
    const target = questions[idx]
    if (!target || target.type === nextType) return
    if (nextType === 'judge') {
      updateItem(idx, {
        type: 'judge',
        options: ['正确', '错误'],
        correctIndex: 0
      })
    } else {
      updateItem(idx, {
        type: 'single',
        options: target.options.length >= 4 ? target.options : ['', '', '', ''],
        correctIndex: 0
      })
    }
  }

  function handleOptionChange(idx: number, optIdx: number, val: string): void {
    const target = questions[idx]
    if (!target) return
    const nextOpts = target.options.map((o, i) => (i === optIdx ? val : o))
    updateItem(idx, { options: nextOpts })
  }

  function handleResetTemplate(): void {
    setQuestions(
      buildDefaultVideoQuiz(videoTitle).map((q, idx) => ({
        ...q,
        id: `${itemId}-vq-${idx + 1}`
      }))
    )
    toast('已恢复默认 5 道题', 'info')
  }

  function handleSave(): void {
    const normalized: ExamQuestion[] = []
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i]
      if (!q.prompt.trim()) {
        toast(`请填写第 ${i + 1} 题的题干内容`, 'error')
        setActiveIdx(i)
        return
      }
      if (q.type === 'single') {
        const cleaned = q.options.map((o) => o.trim()).filter(Boolean)
        if (cleaned.length < 2) {
          toast(`第 ${i + 1} 题为单选题，至少填写 2 个选项`, 'error')
          setActiveIdx(i)
          return
        }
        const safeCorrect =
          q.options[q.correctIndex]?.trim()
            ? cleaned.indexOf(q.options[q.correctIndex].trim())
            : 0
        normalized.push({
          ...q,
          prompt: q.prompt.trim(),
          options: cleaned,
          correctIndex: safeCorrect >= 0 ? safeCorrect : 0,
          explanation: q.explanation?.trim() || undefined
        })
      } else {
        normalized.push({
          ...q,
          type: 'judge',
          prompt: q.prompt.trim(),
          options: ['正确', '错误'],
          correctIndex: q.correctIndex === 1 ? 1 : 0,
          explanation: q.explanation?.trim() || undefined
        })
      }
    }
    if (normalized.length < 5) {
      toast('请将 5 道随堂测验题干填写完整', 'error')
      return
    }
    saveVideoQuiz(itemId, normalized.slice(0, 5))
    toast('随堂 5 题已保存', 'success')
    onClose()
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/22 backdrop-blur-[2px]"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-[540px] flex-col bg-[var(--paper)] shadow-[-16px_0_48px_-16px_rgba(15,23,42,0.18)]"
          >
            {/* 顶部栏 */}
            <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--min-ink-3)]">随堂 5 题配置</p>
                <h3 className="mt-0.5 truncate text-[16px] font-bold tracking-tight text-[var(--min-ink)]">
                  {videoTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--surface)] text-[16px] leading-none text-[var(--min-ink-2)] shadow-[0_2px_8px_rgba(15,23,42,0.06)] transition hover:text-[var(--min-ink)] active:scale-95"
                aria-label="关闭"
              >
                ×
              </button>
            </div>

            {/* 5 题步进切换条 */}
            <div className="px-6 pb-3">
              <div className="grid grid-cols-5 gap-1 rounded-2xl bg-[var(--neutral-3)]/70 p-1">
                {questions.map((q, idx) => {
                  const active = idx === activeIdx
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`relative rounded-xl py-2 text-center text-[12px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="video-quiz-step-pill"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-xl bg-[var(--primary)] shadow-xs"
                        />
                      ) : null}
                      <span className="relative z-10">第 {idx + 1} 题</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 主编辑内容区 */}
            <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-6">
              {current ? (
                <div className="space-y-4 rounded-[22px] bg-[var(--surface)] p-5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] font-bold text-[var(--min-ink)]">
                      第 {activeIdx + 1} 题 · {current.type === 'judge' ? '判断题' : '单选题'}
                    </span>
                    <div className="inline-flex rounded-full bg-[var(--neutral-3)]/75 p-0.5">
                      {(
                        [
                          { key: 'judge', label: '判断题' },
                          { key: 'single', label: '单选题' }
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => handleSwitchType(activeIdx, t.key)}
                          className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                            current.type === t.key
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-[11.5px] font-medium text-[var(--min-ink-3)]">
                      题干内容
                    </span>
                    <textarea
                      rows={3}
                      value={current.prompt}
                      onChange={(e) => updateItem(activeIdx, { prompt: e.target.value })}
                      placeholder={`请输入第 ${activeIdx + 1} 道${current.type === 'judge' ? '判断' : '单选'}题题干...`}
                      className="w-full resize-none rounded-2xl bg-[var(--neutral-3)]/55 px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--min-ink)] outline-none transition focus:bg-[var(--surface)] focus:ring-2 focus:ring-[var(--primary)]/25"
                    />
                  </label>

                  {current.type === 'judge' ? (
                    <div className="flex items-center justify-between rounded-2xl bg-[var(--neutral-3)]/45 px-3.5 py-2.5">
                      <span className="text-[12px] font-medium text-[var(--min-ink-2)]">
                        正确答案
                      </span>
                      <div className="inline-flex rounded-full bg-[var(--neutral-3)] p-0.5">
                        {(['正确', '错误'] as const).map((label, optIdx) => {
                          const selected = current.correctIndex === optIdx
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() =>
                                updateItem(activeIdx, {
                                  type: 'judge',
                                  options: ['正确', '错误'],
                                  correctIndex: optIdx
                                })
                              }
                              className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                                selected
                                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                              }`}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <span className="text-[11.5px] font-medium text-[var(--min-ink-3)]">
                        选项内容（点击字母设为正确答案）
                      </span>
                      {(current.options.length >= 4
                        ? current.options
                        : [...current.options, '', '', '', ''].slice(0, 4)
                      ).map((opt, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx)
                        const isRight = current.correctIndex === optIdx
                        return (
                          <div key={optIdx} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateItem(activeIdx, { correctIndex: optIdx })}
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[12px] font-bold transition ${
                                isRight
                                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                  : 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                              }`}
                            >
                              {letter}
                            </button>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => handleOptionChange(activeIdx, optIdx, e.target.value)}
                              placeholder={`选项 ${letter}`}
                              className="flex-1 rounded-xl bg-[var(--neutral-3)]/55 px-3 py-2 text-[12.5px] text-[var(--min-ink)] outline-none transition focus:bg-[var(--surface)] focus:ring-2 focus:ring-[var(--primary)]/25"
                            />
                          </div>
                        )
                      })}
                    </div>
                  )}

                  <label className="block space-y-1.5">
                    <span className="text-[11.5px] font-medium text-[var(--min-ink-3)]">
                      答题解析（选填）
                    </span>
                    <textarea
                      rows={2}
                      value={current.explanation ?? ''}
                      onChange={(e) => updateItem(activeIdx, { explanation: e.target.value })}
                      placeholder="答错时展示给学员的知识点说明"
                      className="w-full resize-none rounded-2xl bg-[var(--neutral-3)]/55 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[var(--min-ink-2)] outline-none transition focus:bg-[var(--surface)] focus:ring-2 focus:ring-[var(--primary)]/25"
                    />
                  </label>
                </div>
              ) : null}

              {/* 5 题速览目录 */}
              <div className="space-y-1.5">
                <p className="px-1 text-[11.5px] font-semibold text-[var(--min-ink-3)]">
                  全部 5 题速览
                </p>
                <div className="space-y-1.5">
                  {questions.map((q, idx) => {
                    const active = idx === activeIdx
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveIdx(idx)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                          active
                            ? 'bg-[var(--surface)] shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)]'
                            : 'bg-[var(--surface)]/65 hover:bg-[var(--surface)]'
                        }`}
                      >
                        <span className="min-w-0 truncate text-[12px] font-medium text-[var(--min-ink)]">
                          <span className="mr-1.5 font-bold tabular-nums text-[var(--min-ink-3)]">
                            {idx + 1}.
                          </span>
                          {q.prompt || '待填写题干'}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            q.type === 'single'
                              ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                              : q.correctIndex === 0
                                ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                          }`}
                        >
                          {q.type === 'single'
                            ? `单选 · ${String.fromCharCode(65 + q.correctIndex)}`
                            : q.correctIndex === 0
                              ? '判断 · 正确'
                              : '判断 · 错误'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* 底部操作栏 */}
            <div className="flex items-center justify-between gap-2 bg-[var(--surface)] px-6 py-4 shadow-[0_-4px_16px_-8px_rgba(15,23,42,0.06)]">
              <button
                type="button"
                onClick={handleResetTemplate}
                className="text-[12px] font-semibold text-[var(--min-ink-3)] transition hover:text-[var(--min-ink)]"
              >
                恢复默认 5 题
              </button>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={onClose}>
                  取消
                </Button>
                <Button type="button" size="sm" onClick={handleSave}>
                  保存 5 道题
                </Button>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

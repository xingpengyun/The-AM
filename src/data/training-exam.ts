import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'

export type ExamQuestionType = 'judge' | 'single'
export type WrongQuestionSource = 'video' | 'exam' | 'daily'

export interface ExamQuestion {
  id: string
  type: ExamQuestionType
  prompt: string
  options: string[]
  correctIndex: number
  explanation?: string
  category?: string
}

export interface WrongQuestionEntry {
  id: string
  source: WrongQuestionSource
  sourceTitle: string
  question: ExamQuestion
  pickedIndex: number
  recordedAt: string
}

export interface ExamAssignment {
  id: string
  title: string
  /** 空数组表示面向全部门店，否则为指定门店名称列表 */
  targetStores: string[]
  questionIds: string[]
  passScore: number
  /** 考试限时（分钟） */
  durationMinutes: number
  /** 防切屏/禁止返回（正式下发考试默认开启） */
  strictAntiCheat: boolean
  /** 是否允许重考（默认 false：不允许重考） */
  allowRetake: boolean
  deadline: string
  createdAt: string
  createdBy: string
}

export interface ExamSubmission {
  id: string
  assignmentId: string
  storeName: string
  learnerName: string
  score: number
  passed: boolean
  status: 'passed' | 'failed' | 'cheated'
  cheated?: boolean
  failReason?: string
  usedSeconds?: number
  wrongQuestionIds: string[]
  answers: Record<string, number>
  submittedAt: string
}

export interface TrainingExamState {
  questions: ExamQuestion[]
  assignments: ExamAssignment[]
  /** 按视频/附件 itemId 存储的 5 道随堂测验题 */
  videoQuizMap: Record<string, ExamQuestion[]>
  submissions: ExamSubmission[]
  /** 已通过随堂 5 题的视频 itemId 集合 */
  passedVideoQuizIds: string[]
  /** 统一错题本（汇聚视频随堂测验、正式考试、日常刷题的错题） */
  wrongBook: WrongQuestionEntry[]
}

export const TRAINING_EXAM_STORAGE_KEY = 'bonbon:training-exam:v1'

function formatNow(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function defaultDeadline(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function defaultState(): TrainingExamState {
  return {
    questions: [],
    assignments: [],
    videoQuizMap: {},
    submissions: [],
    passedVideoQuizIds: [],
    wrongBook: []
  }
}

export function buildDefaultVideoQuiz(videoTitle: string): ExamQuestion[] {
  const clean = videoTitle.trim() || '本节实操视频'
  return [
    {
      id: `vq-tpl-1`,
      type: 'judge',
      prompt: `「${clean}」操作前必须先检查食材效期、器具清洁度与标准工位摆放。`,
      options: ['正确', '错误'],
      correctIndex: 0,
      explanation: '任何岗位出品操作前均需完成效期与卫生自检。'
    },
    {
      id: `vq-tpl-2`,
      type: 'judge',
      prompt: `在高峰期出餐紧张时，可以凭经验省略「${clean}」中的称重或定量步骤。`,
      options: ['正确', '错误'],
      correctIndex: 1,
      explanation: '称重与定量是保障门店出品稳定与毛利一致的核心红线。'
    },
    {
      id: `vq-tpl-3`,
      type: 'judge',
      prompt: `完成「${clean}」标准流程后，须对照出品标准确认外观、温度与份量达标再出餐。`,
      options: ['正确', '错误'],
      correctIndex: 0,
      explanation: '出餐前自检可大幅降低客诉与返工率。'
    },
    {
      id: `vq-tpl-4`,
      type: 'judge',
      prompt: `若操作中发现原料异常或设备温度不达标，应立即停止出品并上报值班经理。`,
      options: ['正确', '错误'],
      correctIndex: 0,
      explanation: '异常原料与设备问题须第一时间隔离上报，严禁带病出餐。'
    },
    {
      id: `vq-tpl-5`,
      type: 'judge',
      prompt: `操作结束后无需及时清理台面与归位工具，等营业结束统一打扫即可。`,
      options: ['正确', '错误'],
      correctIndex: 1,
      explanation: '坚持随手清洁、工位归位，保持后厨与吧台时刻整洁。'
    }
  ]
}

function normalizeAssignment(raw: Partial<ExamAssignment>): ExamAssignment {
  return {
    id: raw.id ?? `exam-${Date.now()}`,
    title: raw.title ?? '门店结业考核',
    targetStores: Array.isArray(raw.targetStores) ? raw.targetStores : [],
    questionIds: Array.isArray(raw.questionIds) ? raw.questionIds : [],
    passScore: typeof raw.passScore === 'number' && raw.passScore > 0 ? raw.passScore : 80,
    durationMinutes:
      typeof raw.durationMinutes === 'number' && raw.durationMinutes > 0 ? raw.durationMinutes : 30,
    strictAntiCheat: raw.strictAntiCheat ?? true,
    allowRetake: raw.allowRetake ?? false,
    deadline: raw.deadline ?? defaultDeadline(),
    createdAt: raw.createdAt ?? formatNow(),
    createdBy: raw.createdBy ?? '总部培训部'
  }
}

function normalizeSubmission(raw: Partial<ExamSubmission>): ExamSubmission {
  const cheated = Boolean(raw.cheated)
  const passed = cheated ? false : Boolean(raw.passed)
  const status: ExamSubmission['status'] =
    raw.status ?? (cheated ? 'cheated' : passed ? 'passed' : 'failed')
  return {
    id: raw.id ?? `sub-${Date.now()}`,
    assignmentId: raw.assignmentId ?? '',
    storeName: raw.storeName ?? '',
    learnerName: raw.learnerName ?? '',
    score: typeof raw.score === 'number' ? raw.score : 0,
    passed,
    status,
    cheated,
    failReason: raw.failReason,
    usedSeconds: raw.usedSeconds,
    wrongQuestionIds: Array.isArray(raw.wrongQuestionIds) ? raw.wrongQuestionIds : [],
    answers: raw.answers && typeof raw.answers === 'object' ? raw.answers : {},
    submittedAt: raw.submittedAt ?? formatNow()
  }
}

function loadState(): TrainingExamState {
  try {
    const raw = window.localStorage.getItem(TRAINING_EXAM_STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<TrainingExamState>
    const questions = Array.isArray(parsed.questions) ? parsed.questions : []
    const assignments = Array.isArray(parsed.assignments)
      ? parsed.assignments.map((a) => normalizeAssignment(a))
      : []
    const submissions = Array.isArray(parsed.submissions)
      ? parsed.submissions.map((s) => normalizeSubmission(s))
      : []
    const wrongBook = Array.isArray(parsed.wrongBook) ? parsed.wrongBook : []
    return {
      questions,
      assignments,
      videoQuizMap:
        parsed.videoQuizMap && typeof parsed.videoQuizMap === 'object' ? parsed.videoQuizMap : {},
      submissions,
      passedVideoQuizIds: Array.isArray(parsed.passedVideoQuizIds)
        ? parsed.passedVideoQuizIds
        : [],
      wrongBook
    }
  } catch {
    return defaultState()
  }
}

let cachedState: TrainingExamState = loadState()
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

function commitState(next: TrainingExamState): void {
  cachedState = next
  try {
    window.localStorage.setItem(TRAINING_EXAM_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  emitChange()
}

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedState = loadState()
    emitChange()
  })
}

export function useTrainingExamStore(): TrainingExamState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => cachedState,
    () => cachedState
  )
}

export function upsertExamQuestion(question: ExamQuestion): void {
  const exists = cachedState.questions.some((q) => q.id === question.id)
  const questions = exists
    ? cachedState.questions.map((q) => (q.id === question.id ? question : q))
    : [question, ...cachedState.questions]
  commitState({ ...cachedState, questions })
}

export function deleteExamQuestion(questionId: string): void {
  commitState({
    ...cachedState,
    questions: cachedState.questions.filter((q) => q.id !== questionId),
    assignments: cachedState.assignments.map((a) => ({
      ...a,
      questionIds: a.questionIds.filter((id) => id !== questionId)
    }))
  })
}

export function createExamAssignment(input: {
  title: string
  targetStores: string[]
  questionIds: string[]
  passScore: number
  durationMinutes?: number
  deadline: string
  createdBy: string
}): ExamAssignment {
  const created: ExamAssignment = {
    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    targetStores: input.targetStores,
    questionIds: input.questionIds,
    passScore: input.passScore,
    durationMinutes: input.durationMinutes && input.durationMinutes > 0 ? input.durationMinutes : 30,
    strictAntiCheat: true,
    allowRetake: false,
    deadline: input.deadline,
    createdAt: formatNow(),
    createdBy: input.createdBy
  }
  commitState({
    ...cachedState,
    assignments: [created, ...cachedState.assignments]
  })
  return created
}

export function deleteExamAssignment(assignmentId: string): void {
  commitState({
    ...cachedState,
    assignments: cachedState.assignments.filter((a) => a.id !== assignmentId)
  })
}

export function saveVideoQuiz(itemId: string, questions: ExamQuestion[]): void {
  commitState({
    ...cachedState,
    videoQuizMap: {
      ...cachedState.videoQuizMap,
      [itemId]: questions.slice(0, 5)
    }
  })
}

export function getVideoQuizQuestions(itemId: string, videoTitle: string): ExamQuestion[] {
  const custom = cachedState.videoQuizMap[itemId]
  if (custom && custom.length > 0) return custom
  return buildDefaultVideoQuiz(videoTitle)
}

export function markVideoQuizPassed(itemId: string): void {
  if (cachedState.passedVideoQuizIds.includes(itemId)) return
  commitState({
    ...cachedState,
    passedVideoQuizIds: [...cachedState.passedVideoQuizIds, itemId]
  })
}

export function recordWrongQuestions(
  entries: Array<{
    source: WrongQuestionSource
    sourceTitle: string
    question: ExamQuestion
    pickedIndex: number
  }>
): void {
  if (entries.length === 0) return
  const now = formatNow()
  const next = [...cachedState.wrongBook]
  for (const item of entries) {
    const entryId = `${item.source}:${item.question.id}`
    const idx = next.findIndex((e) => e.id === entryId)
    const record: WrongQuestionEntry = {
      id: entryId,
      source: item.source,
      sourceTitle: item.sourceTitle,
      question: item.question,
      pickedIndex: item.pickedIndex,
      recordedAt: now
    }
    if (idx >= 0) {
      next.splice(idx, 1)
    }
    next.unshift(record)
  }
  commitState({
    ...cachedState,
    wrongBook: next
  })
}

export function removeWrongQuestion(entryId: string): void {
  commitState({
    ...cachedState,
    wrongBook: cachedState.wrongBook.filter((e) => e.id !== entryId)
  })
}

export function submitExamAttempt(input: {
  assignmentId: string
  storeName: string
  learnerName: string
  answers: Record<string, number>
  cheated?: boolean
  failReason?: string
  usedSeconds?: number
}): ExamSubmission {
  const assignment = cachedState.assignments.find((a) => a.id === input.assignmentId)
  const qMap = new Map(cachedState.questions.map((q) => [q.id, q]))
  const qList = (assignment?.questionIds ?? [])
    .map((id) => qMap.get(id))
    .filter((q): q is ExamQuestion => Boolean(q))

  let correct = 0
  const wrongQuestionIds: string[] = []
  const wrongEntries: Array<{
    source: WrongQuestionSource
    sourceTitle: string
    question: ExamQuestion
    pickedIndex: number
  }> = []

  for (const q of qList) {
    const picked = input.answers[q.id]
    if (picked === q.correctIndex) {
      correct += 1
    } else {
      wrongQuestionIds.push(q.id)
      if (picked !== undefined) {
        wrongEntries.push({
          source: 'exam',
          sourceTitle: assignment?.title ?? '正式考试',
          question: q,
          pickedIndex: picked
        })
      }
    }
  }

  const cheated = Boolean(input.cheated)
  const rawScore = qList.length > 0 ? Math.round((correct / qList.length) * 100) : 100
  const score = cheated ? 0 : rawScore
  const passScore = assignment?.passScore ?? 80
  const passed = cheated ? false : score >= passScore
  const status: ExamSubmission['status'] = cheated ? 'cheated' : passed ? 'passed' : 'failed'

  const submission: ExamSubmission = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assignmentId: input.assignmentId,
    storeName: input.storeName,
    learnerName: input.learnerName,
    score,
    passed,
    status,
    cheated,
    failReason: cheated
      ? input.failReason ?? '考试期间检测到切屏或离开页面，判定考试失败'
      : input.failReason,
    usedSeconds: input.usedSeconds,
    wrongQuestionIds,
    answers: input.answers,
    submittedAt: formatNow()
  }

  const nextWrongBook = [...cachedState.wrongBook]
  const now = formatNow()
  for (const item of wrongEntries) {
    const entryId = `${item.source}:${item.question.id}`
    const idx = nextWrongBook.findIndex((e) => e.id === entryId)
    const record: WrongQuestionEntry = {
      id: entryId,
      source: item.source,
      sourceTitle: item.sourceTitle,
      question: item.question,
      pickedIndex: item.pickedIndex,
      recordedAt: now
    }
    if (idx >= 0) nextWrongBook.splice(idx, 1)
    nextWrongBook.unshift(record)
  }

  commitState({
    ...cachedState,
    submissions: [submission, ...cachedState.submissions],
    wrongBook: nextWrongBook
  })
  return submission
}

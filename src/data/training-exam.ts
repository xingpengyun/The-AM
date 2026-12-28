import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'

export type ExamQuestionType = 'judge' | 'single'

export interface ExamQuestion {
  id: string
  type: ExamQuestionType
  prompt: string
  options: string[]
  correctIndex: number
  explanation?: string
  category?: string
}

export interface ExamAssignment {
  id: string
  title: string
  /** 空数组表示面向全部门店，否则为指定门店名称列表 */
  targetStores: string[]
  questionIds: string[]
  passScore: number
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
}

export const TRAINING_EXAM_STORAGE_KEY = 'bonbon:training-exam:v1'

const SEED_QUESTIONS: ExamQuestion[] = [
  {
    id: 'q-seed-1',
    type: 'judge',
    prompt: '冷冻牛肉片解冻后必须在效期标签上清晰标注解冻开始时间与废弃截止时间。',
    options: ['正确', '错误'],
    correctIndex: 0,
    explanation: '所有半成品解冻后均须双时间标注，确保先进先出与食品安全。',
    category: '食品安全'
  },
  {
    id: 'q-seed-2',
    type: 'judge',
    prompt: '午市高峰期出餐繁忙时，可以先把抹布统一混用，收档后再分类消毒。',
    options: ['正确', '错误'],
    correctIndex: 1,
    explanation: '不同色标抹布必须严格分区使用，禁止跨区域混用。',
    category: '前厅标准'
  },
  {
    id: 'q-seed-3',
    type: 'single',
    prompt: '门店收档清洁记录表完成后，必须由谁进行复核签字确认？',
    options: ['当班值班经理或店长', '任意一名收银员', '次日早班兼职', '无需签字'],
    correctIndex: 0,
    explanation: '收档清洁须由值班经理或店长逐项检查并签字闭环。',
    category: '门店管理'
  },
  {
    id: 'q-seed-4',
    type: 'single',
    prompt: '顾客进店后，前厅迎宾标准响应时间应控制在多少秒内？',
    options: ['3 秒内微笑问候', '15 秒内', '30 秒内', '等顾客落座后再问候'],
    correctIndex: 0,
    explanation: '3 秒响应、微笑问候并主动引导落座是前厅基础礼仪标准。',
    category: '前厅标准'
  },
  {
    id: 'q-seed-5',
    type: 'judge',
    prompt: '外卖打包时，热食主餐与冷饮/凉菜必须分袋包装并贴好食安封签。',
    options: ['正确', '错误'],
    correctIndex: 0,
    explanation: '冷热分装保证出品温度与口感，食安封签防止配送途中污染。',
    category: '外卖打包'
  },
  {
    id: 'q-seed-6',
    type: 'single',
    prompt: '门店发现即将临期（距废弃不足 2 小时）的备料时，正确处理方式是？',
    options: ['优先提醒厨师核查并到点即报废', '撕掉旧标签重贴新效期', '留到次日早班继续使用', '直接降价售卖'],
    correctIndex: 0,
    explanation: '严禁篡改效期标签，到点必须按报废流程处理并登记。',
    category: '食品安全'
  }
]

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
    questions: SEED_QUESTIONS,
    assignments: [
      {
        id: 'exam-seed-1',
        title: '门店 QSC 与出品基础认证考核',
        targetStores: [],
        questionIds: SEED_QUESTIONS.map((q) => q.id),
        passScore: 80,
        deadline: defaultDeadline(),
        createdAt: formatNow(),
        createdBy: '总部培训部'
      }
    ],
    videoQuizMap: {},
    submissions: [],
    passedVideoQuizIds: []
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

function loadState(): TrainingExamState {
  try {
    const raw = window.localStorage.getItem(TRAINING_EXAM_STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<TrainingExamState>
    return {
      questions:
        Array.isArray(parsed.questions) && parsed.questions.length > 0
          ? parsed.questions
          : SEED_QUESTIONS,
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : defaultState().assignments,
      videoQuizMap:
        parsed.videoQuizMap && typeof parsed.videoQuizMap === 'object' ? parsed.videoQuizMap : {},
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      passedVideoQuizIds: Array.isArray(parsed.passedVideoQuizIds)
        ? parsed.passedVideoQuizIds
        : []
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
  deadline: string
  createdBy: string
}): ExamAssignment {
  const created: ExamAssignment = {
    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    targetStores: input.targetStores,
    questionIds: input.questionIds,
    passScore: input.passScore,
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

export function submitExamAttempt(input: {
  assignmentId: string
  storeName: string
  learnerName: string
  answers: Record<string, number>
}): ExamSubmission {
  const assignment = cachedState.assignments.find((a) => a.id === input.assignmentId)
  const qMap = new Map(cachedState.questions.map((q) => [q.id, q]))
  const qList = (assignment?.questionIds ?? [])
    .map((id) => qMap.get(id))
    .filter((q): q is ExamQuestion => Boolean(q))

  let correct = 0
  const wrongQuestionIds: string[] = []
  for (const q of qList) {
    if (input.answers[q.id] === q.correctIndex) {
      correct += 1
    } else {
      wrongQuestionIds.push(q.id)
    }
  }
  const score = qList.length > 0 ? Math.round((correct / qList.length) * 100) : 100
  const passScore = assignment?.passScore ?? 80

  const submission: ExamSubmission = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assignmentId: input.assignmentId,
    storeName: input.storeName,
    learnerName: input.learnerName,
    score,
    passed: score >= passScore,
    wrongQuestionIds,
    answers: input.answers,
    submittedAt: formatNow()
  }

  commitState({
    ...cachedState,
    submissions: [submission, ...cachedState.submissions]
  })
  return submission
}

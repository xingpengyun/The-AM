/*
 * 任务执行档案（本地演示存储）
 * ------------------------------------------------------------------
 * 源 HTML 的抽屉表单提交后写入任务档案；本项目暂无后端，
 * 用 localStorage 保存提交结果，刷新后仍能看到任务状态与执行信息。
 * 正式接入接口时，只需替换本文件的读写实现。
 */
import type { TaskResult, TaskStatus } from '@/types/domain'

export interface TaskCommunication {
  id: string
  channel: 'phone' | 'wechat'
  at: string
  /* 本次沟通的内容摘要 */
  summary?: string
}

export interface TaskRecord {
  /* 对应 StandardTask.id */
  id: string
  result: TaskResult
  status: TaskStatus
  executor: string
  /* 完成日期（yyyy-mm-dd） */
  completedAt: string
  /* 协同方确认（无协同方时为空） */
  partnerConfirm: string
  note: string
  /* 交付物核对勾选 */
  checked: boolean
  /* 附件文件名（仅演示，不保存文件本体） */
  attachments: string[]
  /* 线索表单等结构化摘要 */
  summary?: string
  /* L2 等任务的多次沟通记录（每次提交追加一条） */
  communications?: TaskCommunication[]
  /* L1 线索登记结构化表单字段（用于弹窗回显） */
  leadData?: {
    channel: string
    customer: string
    phone: string
    city: string
    format: string
    level: string
    assignee: string
    brief: string
    leadCardNo: string
  }
  /* L2a 意向位置登记结构化字段 */
  locationData?: {
    city: string
    district: string
    address: string
    area: string
    rent: string
    contact: string
  }
  /* L2c 三方商圈基础评估结构化字段 */
  surveyData?: {
    businessType: string
    footfall: string
    competitors: string
    consumption: string
    visibility: string
  }
  submittedAt: string
}

const STORAGE_KEY = 'bonbon:task-records'

function readAll(): Record<string, TaskRecord> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, TaskRecord>) : {}
  } catch {
    return {}
  }
}

export function getTaskRecord(id: string): TaskRecord | undefined {
  return readAll()[id]
}

export function getAllTaskRecords(): Record<string, TaskRecord> {
  return readAll()
}

export function saveTaskRecord(record: TaskRecord): void {
  try {
    const all = readAll()
    all[record.id] = record
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    /* 本地存储不可用时忽略；本次提交仍在当前会话内生效 */
  }
}

/* 追加一条沟通记录：每次提交都保留一条，归入该任务的记录列表 */
export function appendCommunication(
  taskId: string,
  channel: TaskCommunication['channel'],
  executor = '',
  summary = ''
): TaskRecord {
  const all = readAll()
  const now = new Date().toISOString()
  const base: TaskRecord = all[taskId] ?? {
    id: taskId,
    result: 'pass',
    status: 'todo',
    executor,
    completedAt: '',
    partnerConfirm: '',
    note: '',
    checked: false,
    attachments: [],
    submittedAt: now
  }
  const next: TaskRecord = {
    ...base,
    executor: base.executor || executor,
    status: base.status === 'done' ? 'done' : 'doing',
    communications: [
      ...(base.communications ?? []),
      {
        id: `${taskId}:comm:${Date.now()}`,
        channel,
        at: now,
        summary: summary.trim() || undefined
      }
    ],
    submittedAt: now
  }
  try {
    all[taskId] = next
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    /* 忽略本地存储失败 */
  }
  return next
}

export function clearTaskRecords(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 忽略 */
  }
}

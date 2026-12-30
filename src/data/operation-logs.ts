import { useSyncExternalStore } from 'react'
import { apiUrl } from '@/api/client'

export type OperationLogModule =
  | 'patrol'
  | 'selfcheck'
  | 'rectify'
  | 'patrol_config'
  | 'schedule'
  | 'store'
  | 'account'

export type OperationLogLevel = 'info' | 'warning' | 'danger'

export interface OperationLogEntry {
  id: string
  createdAt: string
  operatorName: string
  operatorUsername: string
  operatorRole: string
  department?: string
  module: OperationLogModule
  action: string
  target: string
  detail?: string
  level: OperationLogLevel
}

export interface RecordOperationLogInput {
  module: OperationLogModule
  action: string
  target: string
  detail?: string
  level?: OperationLogLevel
  operatorName?: string
  operatorUsername?: string
  operatorRole?: string
  department?: string
}

export const OPERATION_LOG_MODULE_LABELS: Record<OperationLogModule, string> = {
  patrol: '巡检报告',
  selfcheck: '门店自检',
  rectify: '整改追踪',
  patrol_config: '巡检配置',
  schedule: '排班调度',
  store: '门店档案',
  account: '人员权限'
}

export const OPERATION_LOG_ROLE_LABELS: Record<string, string> = {
  admin: '总管理员',
  dept_admin: '部门管理',
  region_admin: '区域管理',
  supervisor: '区域督导',
  staff: '部门成员',
  external: '门店端'
}

const SESSION_STORAGE_KEY = 'bonbon.session.v1'
const MAX_LOCAL_LOGS = 800

let logsCache: OperationLogEntry[] = []
let loadingState = false
let loadedOnce = false
let fetchInFlight: Promise<OperationLogEntry[]> | null = null
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

interface StoredSessionLite {
  username?: string
  displayName?: string
  role?: string
  department?: string
  quyuRole?: string
  isExternal?: boolean
}

function readCurrentOperator(): {
  operatorName: string
  operatorUsername: string
  operatorRole: string
  department?: string
} {
  if (typeof window === 'undefined') {
    return {
      operatorName: '系统',
      operatorUsername: '',
      operatorRole: 'staff'
    }
  }
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) {
      return {
        operatorName: '未登录操作',
        operatorUsername: '',
        operatorRole: 'staff'
      }
    }
    const parsed = JSON.parse(raw) as StoredSessionLite | null
    if (!parsed) {
      return {
        operatorName: '未登录操作',
        operatorUsername: '',
        operatorRole: 'staff'
      }
    }
    if (parsed.isExternal) {
      return {
        operatorName: parsed.displayName?.trim() || parsed.username?.trim() || '门店端',
        operatorUsername: parsed.username?.trim() || '',
        operatorRole: 'external'
      }
    }
    const roleKey =
      parsed.role === 'staff' && parsed.department === 'quyu' && parsed.quyuRole === 'supervisor'
        ? 'supervisor'
        : parsed.role || 'staff'
    return {
      operatorName: parsed.displayName?.trim() || parsed.username?.trim() || '未知用户',
      operatorUsername: parsed.username?.trim() || '',
      operatorRole: roleKey,
      department: parsed.department
    }
  } catch {
    return {
      operatorName: '未知用户',
      operatorUsername: '',
      operatorRole: 'staff'
    }
  }
}

export function formatOperationLogRole(role: string): string {
  return OPERATION_LOG_ROLE_LABELS[role] ?? '部门成员'
}

export function recordOperationLog(input: RecordOperationLogInput): void {
  const operator = readCurrentOperator()
  const randomSuffix = Math.random().toString(36).slice(2, 8)
  const entry: OperationLogEntry = {
    id: `oplog_${Date.now()}_${randomSuffix}`,
    createdAt: new Date().toISOString(),
    operatorName: (input.operatorName?.trim() || operator.operatorName).slice(0, 80),
    operatorUsername: (input.operatorUsername?.trim() || operator.operatorUsername).slice(0, 80),
    operatorRole: (input.operatorRole?.trim() || operator.operatorRole).slice(0, 40),
    ...(input.department || operator.department
      ? { department: (input.department ?? operator.department)?.slice(0, 40) }
      : {}),
    module: input.module,
    action: input.action.trim().slice(0, 80),
    target: (input.target.trim() || '未命名对象').slice(0, 160),
    ...(input.detail?.trim() ? { detail: input.detail.trim().slice(0, 400) } : {}),
    level: input.level ?? 'info'
  }

  logsCache = [entry, ...logsCache].slice(0, MAX_LOCAL_LOGS)
  emitChange()

  if (typeof fetch !== 'function') return
  void fetch(apiUrl('/api/operation-logs'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
    keepalive: true
  }).catch(() => {
    // 审计日志上报失败不阻断任何业务操作
  })
}

export async function refreshOperationLogs(limit = 500): Promise<OperationLogEntry[]> {
  if (typeof fetch !== 'function') return logsCache
  if (fetchInFlight) return fetchInFlight

  loadingState = true
  emitChange()

  const task = fetch(apiUrl(`/api/operation-logs?limit=${Math.min(Math.max(1, limit), MAX_LOCAL_LOGS)}`), {
    method: 'GET'
  })
    .then(async (res) => {
      if (!res.ok) return logsCache
      const data = (await res.json()) as { ok?: boolean; items?: unknown }
      if (data.ok && Array.isArray(data.items)) {
        logsCache = (data.items as OperationLogEntry[]).slice(0, MAX_LOCAL_LOGS)
        loadedOnce = true
      }
      return logsCache
    })
    .catch(() => logsCache)
    .finally(() => {
      loadingState = false
      fetchInFlight = null
      emitChange()
    })

  fetchInFlight = task
  return task
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOperationLogs(): {
  items: OperationLogEntry[]
  loading: boolean
  loaded: boolean
} {
  const items = useSyncExternalStore(subscribe, () => logsCache, () => logsCache)
  const loading = useSyncExternalStore(subscribe, () => loadingState, () => false)
  const loaded = useSyncExternalStore(subscribe, () => loadedOnce, () => false)
  return { items, loading, loaded }
}

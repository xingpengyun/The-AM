import { useSyncExternalStore } from 'react'

export interface ApiTraceEntry {
  id: string
  method: string
  path: string
  ok: boolean
  status: number
  durationMs: number
  sourceLabel: string
  targetLabel: string
  detail?: string
  responsePreview?: string
  at: string
}

const ENABLED_STORAGE_KEY = 'bonbon:api-trace-enabled'
const MAX_VISIBLE = 3
const MAX_HISTORY = 50

let enabled = (() => {
  if (typeof window === 'undefined') return true
  try {
    const raw = window.localStorage.getItem(ENABLED_STORAGE_KEY)
    return raw === null ? true : raw === '1'
  } catch {
    return true
  }
})()

let entries: ApiTraceEntry[] = []
let history: ApiTraceEntry[] = []
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function isApiTraceEnabled(): boolean {
  return enabled
}

export function setApiTraceEnabled(next: boolean): void {
  enabled = next
  if (!next) entries = []
  try {
    window.localStorage.setItem(ENABLED_STORAGE_KEY, next ? '1' : '0')
  } catch {
    /* ignore */
  }
  emit()
}

export function dismissApiTrace(id: string): void {
  entries = entries.filter((item) => item.id !== id)
  emit()
}

export function clearApiTraces(): void {
  entries = []
  emit()
}

export function useApiTraceState(): {
  enabled: boolean
  entries: ApiTraceEntry[]
  history: ApiTraceEntry[]
} {
  const snap = useSyncExternalStore(
    subscribe,
    () => snapshotRef,
    () => snapshotRef
  )
  return snap
}

let snapshotRef: {
  enabled: boolean
  entries: ApiTraceEntry[]
  history: ApiTraceEntry[]
} = { enabled, entries, history }

function updateSnapshot(): void {
  snapshotRef = { enabled, entries, history }
  emit()
}

export function clearApiTraceHistory(): void {
  history = []
  updateSnapshot()
}

function describeStateKey(key: string): string {
  if (key === 'bonbon:stores-directory:v2') return '全门店台账'
  if (key.startsWith('bonbon:customer-cases:zhaoshang')) return '招商客户流转'
  if (key.startsWith('bonbon:customer-cases:kefu')) return '客服客户流转'
  if (key.startsWith('bonbon:customer-cases:')) return '部门客户流转'
  if (key === 'bonbon:kefu-store-tasks:v2') return '客服筹建任务'
  if (key === 'bonbon:kefu-milestone-rules:v1') return '客服逾期规则'
  if (key === 'bonbon:kefu-store-filing:v1') return '客服门店建档'
  if (key.startsWith('bonbon:peixun-gantt')) return '培训排期甘特图'
  if (key.startsWith('bonbon:quyu-')) return '区域督导排班'
  if (key === 'bonbon.inspection-training.v1') return '加盟商与员工管理'
  if (key === 'bonbon.course-manage.v2') return '培训课件库'
  if (key === 'bonbon.location-reviews.v1') return '选址评审'
  if (key === 'bonbon.notifications.v1') return '站内通知'
  if (key === 'bonbon.accounts.v1') return '人员账号权限'
  if (key === 'bonbon:patrol-config:v1') return '巡店后台模板配置'
  if (key === 'bonbon:patrol-visits:v1') return '督导到店签到签离'
  if (key === 'bonbon:patrol-checkins:v1') return '现场打卡与特批'
  if (key.startsWith('bonbon:patrol-')) return '巡检报告'
  if (key.startsWith('bonbon:stores')) return '门店任务档案'
  if (key.includes('last-route')) return '最近访问页面'
  return key.replace(/^bonbon[:.]/, '')
}

export function resolveApiRouteLabels(
  method: string,
  path: string,
  stateKeys?: string[]
): { sourceLabel: string; targetLabel: string } {
  const m = method.toUpperCase()
  const clean = path.split('?')[0]

  if (clean === '/api/state') {
    if (m === 'GET') {
      return {
        sourceLabel: '全站数据 · 启动拉取',
        targetLabel: 'GET /api/state ← 后端数据库 (app_kv_states)'
      }
    }
    const labels = (stateKeys ?? []).map(describeStateKey)
    const unique = Array.from(new Set(labels))
    const sourceText =
      unique.length > 0
        ? `${unique.slice(0, 2).join('、')}${unique.length > 2 ? ` 等${unique.length}项` : ''} · 同步`
        : '业务数据 · 同步'
    return {
      sourceLabel: sourceText,
      targetLabel: 'PUT /api/state → 后端数据库 (app_kv_states)'
    }
  }

  if (clean === '/api/auth/login') {
    return {
      sourceLabel: '账号认证 · 登录校验',
      targetLabel: 'POST /api/auth/login → sys_users 表'
    }
  }
  if (clean === '/api/auth/register') {
    return {
      sourceLabel: '账号认证 · 自助注册',
      targetLabel: 'POST /api/auth/register → sys_users 表'
    }
  }
  if (clean.startsWith('/api/users')) {
    const action = m === 'POST' ? '新增账号' : m === 'PATCH' ? '更新权限/状态' : m === 'DELETE' ? '删除账号' : '查询人员'
    return {
      sourceLabel: `人员权限 · ${action}`,
      targetLabel: `${m} ${clean} → sys_users 表`
    }
  }
  if (clean.startsWith('/api/stores')) {
    if (clean.endsWith('/pin')) {
      return {
        sourceLabel: '全门店管理 · 切换置顶',
        targetLabel: 'PATCH /api/stores/:id/pin → stores 表'
      }
    }
    if (clean.endsWith('/advance')) {
      return {
        sourceLabel: '全门店管理 · 推进阶段',
        targetLabel: 'POST /api/stores/:id/advance → stores 表'
      }
    }
    if (clean.includes('/task-records')) {
      return {
        sourceLabel: '门店任务档案 · 保存/沟通',
        targetLabel: `${m} /api/stores/:id/task-records → store_task_records 表`
      }
    }
    const action =
      m === 'POST'
        ? '新增门店'
        : m === 'PUT'
          ? '更新门店'
          : m === 'DELETE'
            ? '删除门店'
            : '拉取门店台账'
    const arrow = m === 'GET' ? '←' : '→'
    return {
      sourceLabel: `全门店管理 · ${action}`,
      targetLabel: `${m} /api/stores ${arrow} stores 表`
    }
  }

  if (clean === '/api/health') {
    return {
      sourceLabel: '系统诊断 · 健康检查',
      targetLabel: 'GET /api/health → 后端服务与数据库'
    }
  }
  if (clean === '/api/admin/overview') {
    return {
      sourceLabel: '后台总览 · 数据库统计',
      targetLabel: 'GET /api/admin/overview ← 全库聚合'
    }
  }

  return {
    sourceLabel: `后端接口 · ${m}`,
    targetLabel: `${m} ${clean}`
  }
}

function formatResponsePreview(body: unknown): string | undefined {
  if (body === undefined) return undefined
  if (typeof body === 'string') {
    const trimmed = body.trim()
    if (!trimmed) return undefined
    return trimmed.length > 1600 ? `${trimmed.slice(0, 1600)}\n…（已截断）` : trimmed
  }
  try {
    const text = JSON.stringify(body, null, 2)
    return text.length > 1600 ? `${text.slice(0, 1600)}\n…（已截断）` : text
  } catch {
    return String(body)
  }
}

export function emitApiTrace(input: {
  method: string
  path: string
  ok: boolean
  status: number
  durationMs: number
  detail?: string
  stateKeys?: string[]
  responseBody?: unknown
}): void {
  if (typeof window === 'undefined') return
  const { sourceLabel, targetLabel } = resolveApiRouteLabels(
    input.method,
    input.path,
    input.stateKeys
  )
  const item: ApiTraceEntry = {
    id: `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    method: input.method.toUpperCase(),
    path: input.path,
    ok: input.ok,
    status: input.status,
    durationMs: Math.max(1, Math.round(input.durationMs)),
    sourceLabel,
    targetLabel,
    detail: input.detail,
    responsePreview: formatResponsePreview(input.responseBody),
    at: new Date().toLocaleTimeString('zh-CN', { hour12: false })
  }
  history = [item, ...history].slice(0, MAX_HISTORY)
  if (enabled) {
    entries = [item, ...entries].slice(0, MAX_VISIBLE)
  }
  updateSnapshot()
}

/* 重写 setApiTraceEnabled / dismissApiTrace / clearApiTraces 以同步 snapshotRef */
export function toggleApiTrace(): void {
  enabled = !enabled
  if (!enabled) entries = []
  try {
    window.localStorage.setItem(ENABLED_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    /* ignore */
  }
  updateSnapshot()
}

export function removeApiTrace(id: string): void {
  entries = entries.filter((item) => item.id !== id)
  updateSnapshot()
}

/*
 * 前端统一云端接口层
 * ------------------------------------------------------------------
 * 同域部署（如阿里云 Nginx 反代）时 VITE_API_BASE_URL 为空；
 * 后续前后端分离只需配置 VITE_API_BASE_URL=https://api.example.com 即可切换后端地址。
 */

import { emitApiTrace } from '@/lib/api-trace'

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
export const API_BASE_URL = RAW_BASE.trim().replace(/\/+$/, '')

const RAW_COS_STATE_URL = (import.meta.env.VITE_COS_LEARNER_STATE_URL as string | undefined) ?? ''
export const COS_LEARNER_STATE_URL = RAW_COS_STATE_URL.trim()
export const IS_STANDALONE_LEARNER =
  String(import.meta.env.VITE_STANDALONE_LEARNER ?? '').toLowerCase() === 'true'

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE_URL}${cleanPath}`
}

export interface CloudHealthResult {
  ok: boolean
  configured: boolean
  storage?: {
    postgres: boolean
    blob: boolean
  }
}

export interface CloudStateResult {
  ok: boolean
  configured: boolean
  rev?: number
  count?: number
  entries?: Record<string, string>
}

export interface CloudVersionResult {
  ok: boolean
  rev?: number
}

export async function checkCloudHealth(timeoutMs = 2500): Promise<CloudHealthResult> {
  if (typeof fetch !== 'function') return { ok: false, configured: false }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(apiUrl('/api/health'), {
      method: 'GET',
      signal: controller.signal
    })
    if (!res.ok) return { ok: false, configured: false }
    const data = (await res.json()) as Partial<CloudHealthResult>
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      storage: data.storage
    }
  } catch {
    return { ok: false, configured: false }
  } finally {
    window.clearTimeout(timer)
  }
}

export type CloudSyncScope = 'full' | 'auth' | 'external'

export async function fetchCloudStateVersion(timeoutMs = 3000): Promise<CloudVersionResult> {
  if (typeof fetch !== 'function') return { ok: false }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(apiUrl('/api/state/version'), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    })
    if (!res.ok) return { ok: false }
    const data = (await res.json()) as Partial<CloudVersionResult>
    return {
      ok: Boolean(data.ok),
      rev: typeof data.rev === 'number' ? data.rev : undefined
    }
  } catch {
    return { ok: false }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function fetchCloudState(
  timeoutMs = 15000,
  scope: CloudSyncScope = 'full',
  keys?: string[]
): Promise<CloudStateResult> {
  if (typeof fetch !== 'function') return { ok: false, configured: false }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  const started = performance.now()
  try {
    const useCosDirect = Boolean(COS_LEARNER_STATE_URL) && (IS_STANDALONE_LEARNER || scope === 'external')
    const query = new URLSearchParams()
    if (scope !== 'full') query.set('scope', scope)
    if (keys && keys.length > 0 && !useCosDirect) {
      query.set('keys', keys.join(','))
    }
    const qs = query.toString()
    const url = useCosDirect
      ? `${COS_LEARNER_STATE_URL}${COS_LEARNER_STATE_URL.includes('?') ? '&' : '?'}t=${Date.now()}`
      : apiUrl(`/api/state${qs ? `?${qs}` : ''}`)
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    })
    if (!res.ok) {
      emitApiTrace({
        method: 'GET',
        path: '/api/state',
        ok: false,
        status: res.status,
        durationMs: performance.now() - started,
        detail: `拉取失败 HTTP ${res.status}`
      })
      return { ok: false, configured: false }
    }
    const data = (await res.json()) as Partial<CloudStateResult>
    const count = typeof data.count === 'number' ? data.count : 0
    if (scope === 'full' && (!keys || keys.length === 0)) {
      const entryKeys =
        data.entries && typeof data.entries === 'object' ? Object.keys(data.entries) : []
      emitApiTrace({
        method: 'GET',
        path: '/api/state',
        ok: Boolean(data.ok),
        status: res.status,
        durationMs: performance.now() - started,
        detail: `已从后端加载 ${count} 项业务数据`,
        responseBody: {
          ok: Boolean(data.ok),
          configured: Boolean(data.configured),
          count,
          keys: entryKeys
        }
      })
    }
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      rev: typeof data.rev === 'number' ? data.rev : undefined,
      count,
      entries: data.entries && typeof data.entries === 'object' ? data.entries : {}
    }
  } catch {
    emitApiTrace({
      method: 'GET',
      path: '/api/state',
      ok: false,
      status: 0,
      durationMs: performance.now() - started,
      detail: '无法连接后端服务'
    })
    return { ok: false, configured: false }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function pushCloudState(entries: Record<string, string | null>): Promise<boolean> {
  if (typeof fetch !== 'function') return false
  const keys = Object.keys(entries)
  const started = performance.now()
  try {
    const res = await fetch(apiUrl('/api/state'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries })
    })
    if (!res.ok) {
      emitApiTrace({
        method: 'PUT',
        path: '/api/state',
        ok: false,
        status: res.status,
        durationMs: performance.now() - started,
        stateKeys: keys,
        detail: `写入失败 HTTP ${res.status}`
      })
      return false
    }
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
    const ok = Boolean(data?.ok)
    emitApiTrace({
      method: 'PUT',
      path: '/api/state',
      ok,
      status: res.status,
      durationMs: performance.now() - started,
      stateKeys: keys,
      detail: ok ? `已写入后端（${keys.length} 项变更）` : '后端返回失败',
      responseBody: data ?? { ok }
    })
    return ok
  } catch {
    emitApiTrace({
      method: 'PUT',
      path: '/api/state',
      ok: false,
      status: 0,
      durationMs: performance.now() - started,
      stateKeys: keys,
      detail: '网络断开或后端未启动'
    })
    return false
  }
}

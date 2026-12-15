/*
 * 前端统一云端接口层
 * ------------------------------------------------------------------
 * 同域部署（如 Vercel）时 VITE_API_BASE_URL 为空；
 * 后续前后端分离只需配置 VITE_API_BASE_URL=https://api.example.com 即可切换后端地址。
 */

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
  count?: number
  entries?: Record<string, string>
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

export async function fetchCloudState(
  timeoutMs = 3000,
  scope: CloudSyncScope = 'full'
): Promise<CloudStateResult> {
  if (typeof fetch !== 'function') return { ok: false, configured: false }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const useCosDirect = Boolean(COS_LEARNER_STATE_URL) && (IS_STANDALONE_LEARNER || scope === 'external')
    const url = useCosDirect
      ? `${COS_LEARNER_STATE_URL}${COS_LEARNER_STATE_URL.includes('?') ? '&' : '?'}t=${Date.now()}`
      : apiUrl(`/api/state${scope === 'full' ? '' : `?scope=${encodeURIComponent(scope)}`}`)
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    })
    if (!res.ok) return { ok: false, configured: false }
    const data = (await res.json()) as Partial<CloudStateResult>
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      count: typeof data.count === 'number' ? data.count : 0,
      entries: data.entries && typeof data.entries === 'object' ? data.entries : {}
    }
  } catch {
    return { ok: false, configured: false }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function pushCloudState(entries: Record<string, string | null>): Promise<boolean> {
  if (typeof fetch !== 'function') return false
  try {
    const res = await fetch(apiUrl('/api/state'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries })
    })
    if (!res.ok) return false
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null
    return Boolean(data?.ok)
  } catch {
    return false
  }
}

/*
 * 记住最后一次停留的业务路由：刷新 / 被托管环境重定向到根路径时恢复现场。
 * 用 localStorage 而不是 sessionStorage：预览环境刷新时可能重建页面上下文，
 * sessionStorage 会被清空，导致回到 /home；localStorage 在同源标签间都能保留。
 */
import { isStageKey } from '@/data/org'

const ROUTE_KEY = 'bonbon.last-route'

const EXCLUDED = ['/', '/index.html', '/login', '/register']

/* 旧版本遗留的 stage=all / 非法阶段值不进记忆，统一退回部门页（随后回落到 S1） */
function sanitize(saved: string): string {
  const stagePath = saved.match(/^(\/dept\/[^/?#]+)\/stage\/([^/?#]+)/)
  if (stagePath && !isStageKey(stagePath[2])) return stagePath[1]

  const [path, search] = saved.split('?')
  if (!search) return saved
  const params = new URLSearchParams(search)
  const stage = params.get('stage')
  if (stage && !isStageKey(stage)) params.delete('stage')
  const next = params.toString()
  return next ? `${path}?${next}` : path
}

export function rememberRoute(pathname: string, search: string): void {
  if (EXCLUDED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return
  try {
    localStorage.setItem(ROUTE_KEY, `${pathname}${search}`)
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function lastRoute(): string | null {
  try {
    const raw = localStorage.getItem(ROUTE_KEY) ?? sessionStorage.getItem(ROUTE_KEY)
    if (!raw || !raw.startsWith('/')) return null
    if (raw.startsWith('//') || raw.startsWith('/login') || raw.startsWith('/register')) return null
    return sanitize(raw)
  } catch {
    return null
  }
}

import { apiUrl } from '@/api/client'
import type { ApiResponse } from '@/services/api'

const BACKEND_JWT_KEY = 'bonbon:backend-jwt'

let inflightLogin: Promise<string | null> | null = null

export function getStoredBackendToken(): string | null {
  try {
    return window.localStorage.getItem(BACKEND_JWT_KEY)
  } catch {
    return null
  }
}

export function setStoredBackendToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(BACKEND_JWT_KEY, token)
    } else {
      window.localStorage.removeItem(BACKEND_JWT_KEY)
    }
  } catch {
    /* ignore storage errors */
  }
}

export async function loginBackend(
  username: string,
  password: string,
  remember = true
): Promise<string | null> {
  try {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, remember })
    })
    const json = (await res.json()) as ApiResponse<{ token: string }>
    if (res.ok && json.ok && json.data?.token) {
      setStoredBackendToken(json.data.token)
      return json.data.token
    }
  } catch {
    /* backend offline */
  }
  return null
}

async function ensureBackendToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh) {
    const existing = getStoredBackendToken()
    if (existing) return existing
  }
  if (!inflightLogin) {
    inflightLogin = loginBackend('admin', '123', true).finally(() => {
      inflightLogin = null
    })
  }
  return inflightLogin
}

export async function backendRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<ApiResponse<T> | null> {
  const token = await ensureBackendToken(false)
  if (!token) return null

  const execute = async (jwt: string) => {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${jwt}`)
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    return fetch(apiUrl(path), { ...init, headers })
  }

  try {
    let res = await execute(token)
    if (res.status === 401) {
      setStoredBackendToken(null)
      const fresh = await ensureBackendToken(true)
      if (!fresh) return null
      res = await execute(fresh)
    }
    return (await res.json()) as ApiResponse<T>
  } catch {
    return null
  }
}

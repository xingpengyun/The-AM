import { apiUrl } from '@/api/client'
import type { PatrolRectifyTask } from '@/data/patrol-rectify'
import type { PatrolCategory, PatrolReportRecord } from '@/data/patrol-reports'

export interface PaginatedResponse<T> {
  ok: boolean
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface PatrolReportQueryParams {
  page?: number
  pageSize?: number
  category?: PatrolCategory
  isSelfCheck?: boolean
  storeName?: string
  storeId?: string
  region?: string
  inspectorUsername?: string
  status?: string
  dateFrom?: string
  dateTo?: string
  q?: string
}

export interface RectifyTaskQueryParams {
  page?: number
  pageSize?: number
  status?: string
  overdueOnly?: boolean
  storeName?: string
  storeId?: string
  region?: string
  inspectorUsername?: string
  reportId?: string
  q?: string
}

export interface PatrolStorageStatsResponse {
  ok: boolean
  reportsCount: number
  rectifyCount: number
  media: {
    fileCount: number
    totalBytes: number
    retentionDays: number
  }
}

function buildQuery(params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return ''
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    qs.set(key, String(value))
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export async function fetchPatrolReportsPage(
  params?: PatrolReportQueryParams
): Promise<PaginatedResponse<PatrolReportRecord> | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(
      apiUrl(
        `/api/patrol/reports${buildQuery(params as Record<string, string | number | boolean | undefined>)}`
      ),
      { method: 'GET', cache: 'no-store' }
    )
    if (!res.ok) return null
    const data = (await res.json()) as Partial<PaginatedResponse<PatrolReportRecord>>
    if (!data.ok || !Array.isArray(data.items)) return null
    return {
      ok: true,
      items: data.items,
      total: typeof data.total === 'number' ? data.total : data.items.length,
      page: typeof data.page === 'number' ? data.page : 1,
      pageSize: typeof data.pageSize === 'number' ? data.pageSize : 500,
      totalPages: typeof data.totalPages === 'number' ? data.totalPages : 1
    }
  } catch {
    return null
  }
}

export async function upsertPatrolReportRemote(
  report: PatrolReportRecord
): Promise<PatrolReportRecord | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(apiUrl('/api/patrol/reports'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report)
    })
    if (!res.ok) return null
    const data = (await res.json()) as { ok?: boolean; item?: PatrolReportRecord }
    return data.ok && data.item ? data.item : null
  } catch {
    return null
  }
}

export async function patchPatrolReportRemote(
  id: string,
  patch: Partial<PatrolReportRecord>
): Promise<PatrolReportRecord | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(apiUrl(`/api/patrol/reports/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    })
    if (!res.ok) return null
    const data = (await res.json()) as { ok?: boolean; item?: PatrolReportRecord }
    return data.ok && data.item ? data.item : null
  } catch {
    return null
  }
}

export async function deletePatrolReportRemote(id: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false
  try {
    const res = await fetch(apiUrl(`/api/patrol/reports/${encodeURIComponent(id)}`), {
      method: 'DELETE'
    })
    return res.ok
  } catch {
    return false
  }
}

export async function fetchRectifyTasksPage(
  params?: RectifyTaskQueryParams
): Promise<PaginatedResponse<PatrolRectifyTask> | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(
      apiUrl(
        `/api/patrol/rectify-tasks${buildQuery(params as Record<string, string | number | boolean | undefined>)}`
      ),
      { method: 'GET', cache: 'no-store' }
    )
    if (!res.ok) return null
    const data = (await res.json()) as Partial<PaginatedResponse<PatrolRectifyTask>>
    if (!data.ok || !Array.isArray(data.items)) return null
    return {
      ok: true,
      items: data.items,
      total: typeof data.total === 'number' ? data.total : data.items.length,
      page: typeof data.page === 'number' ? data.page : 1,
      pageSize: typeof data.pageSize === 'number' ? data.pageSize : 500,
      totalPages: typeof data.totalPages === 'number' ? data.totalPages : 1
    }
  } catch {
    return null
  }
}

export async function upsertRectifyTaskRemote(
  task: PatrolRectifyTask
): Promise<PatrolRectifyTask | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(apiUrl(`/api/patrol/rectify-tasks/${encodeURIComponent(task.id)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task)
    })
    if (!res.ok) return null
    const data = (await res.json()) as { ok?: boolean; item?: PatrolRectifyTask }
    return data.ok && data.item ? data.item : null
  } catch {
    return null
  }
}

export async function deleteRectifyTasksByReportRemote(reportId: string): Promise<boolean> {
  if (typeof fetch !== 'function') return false
  try {
    const res = await fetch(
      apiUrl(`/api/patrol/rectify-tasks/by-report/${encodeURIComponent(reportId)}`),
      { method: 'DELETE' }
    )
    return res.ok
  } catch {
    return false
  }
}

export async function fetchPatrolStorageStats(): Promise<PatrolStorageStatsResponse | null> {
  if (typeof fetch !== 'function') return null
  try {
    const res = await fetch(apiUrl('/api/patrol/storage-stats'), {
      method: 'GET',
      cache: 'no-store'
    })
    if (!res.ok) return null
    const data = (await res.json()) as PatrolStorageStatsResponse
    return data.ok ? data : null
  } catch {
    return null
  }
}

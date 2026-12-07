import { randomUUID } from 'node:crypto'

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNAUTHORIZED'
  | 'STORAGE_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'INTERNAL_ERROR'

export interface ApiErrorItem {
  field?: string
  message: string
  code?: ApiErrorCode
}

export interface ApiSuccess<T> {
  ok: true
  code: 'OK'
  message: string
  data: T
  errors: []
  requestId: string
  serverTime: string
}

export interface ApiFailure {
  ok: false
  code: ApiErrorCode
  message: string
  data: null
  errors: ApiErrorItem[]
  requestId: string
  serverTime: string
}

export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasNext: boolean
}

export function ok<T>(data: T, message = 'ok', requestId?: string): ApiSuccess<T> {
  return {
    ok: true,
    code: 'OK',
    message,
    data,
    errors: [],
    requestId: requestId ?? randomUUID(),
    serverTime: new Date().toISOString()
  }
}

export function fail(
  code: ApiErrorCode,
  message: string,
  errors: ApiErrorItem[] = [],
  requestId?: string
): ApiFailure {
  return {
    ok: false,
    code,
    message,
    data: null,
    errors,
    requestId: requestId ?? randomUUID(),
    serverTime: new Date().toISOString()
  }
}

export function buildPageResult<T>(
  items: T[],
  page: number,
  pageSize: number,
  total: number
): PageResult<T> {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return {
    items,
    page,
    pageSize,
    total,
    totalPages,
    hasNext: page < totalPages
  }
}

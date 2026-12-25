import crypto from 'node:crypto'
import type { FastifyReply } from 'fastify'

export type ApiCode =
  | 'OK'
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UNAUTHORIZED'
  | 'STORAGE_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'INTERNAL_ERROR'

export type ApiErrorCode = Exclude<ApiCode, 'OK'>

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
  requestId: string
  serverTime: string
  errors: []
}

export interface ApiFailure {
  ok: false
  code: ApiErrorCode
  message: string
  data: null
  requestId: string
  serverTime: string
  errors: ApiErrorItem[]
}

export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasNext: boolean
}

function makeRequestId(): string {
  return `req_${crypto.randomBytes(6).toString('hex')}`
}

export function ok<T>(data: T, message = '操作成功'): ApiSuccess<T> {
  return {
    ok: true,
    code: 'OK',
    message,
    data,
    requestId: makeRequestId(),
    serverTime: new Date().toISOString(),
    errors: []
  }
}

export function fail(
  code: ApiErrorCode,
  message: string,
  errors: ApiErrorItem[] = []
): ApiFailure {
  return {
    ok: false,
    code,
    message,
    data: null,
    requestId: makeRequestId(),
    serverTime: new Date().toISOString(),
    errors
  }
}

export function sendOk<T>(reply: FastifyReply, data: T, message = '操作成功', statusCode = 200) {
  return reply.code(statusCode).send(ok(data, message))
}

export function sendFail(
  reply: FastifyReply,
  statusCode: number,
  code: ApiErrorCode,
  message: string,
  errors: ApiErrorItem[] = []
) {
  return reply.code(statusCode).send(fail(code, message, errors))
}

export function parsePageQuery(raw: { page?: unknown; pageSize?: unknown }): {
  page: number
  pageSize: number
  skip: number
} {
  const rawPage = Number(raw.page)
  const rawSize = Number(raw.pageSize)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1 ? Math.min(200, Math.floor(rawSize)) : 20
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize
  }
}

export function makePageResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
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

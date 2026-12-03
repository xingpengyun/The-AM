import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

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

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

export function sendSuccess<T>(
  res: ServerResponse,
  data: T,
  message = '操作成功',
  statusCode = 200
): void {
  sendJson(res, statusCode, {
    ok: true,
    code: 'OK',
    message,
    data,
    errors: [],
    requestId: randomUUID(),
    serverTime: new Date().toISOString()
  })
}

export function sendFailure(
  res: ServerResponse,
  code: ApiErrorCode,
  message: string,
  statusCode = 400,
  errors: ApiErrorItem[] = []
): void {
  sendJson(res, statusCode, {
    ok: false,
    code,
    message,
    data: null,
    errors,
    requestId: randomUUID(),
    serverTime: new Date().toISOString()
  })
}

export async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim()
  if (!raw) return {} as T
  return JSON.parse(raw) as T
}

export function paginate<T>(items: T[], pageRaw: string | null, pageSizeRaw: string | null) {
  const page = Math.max(1, Number.parseInt(pageRaw || '1', 10) || 1)
  const pageSize = Math.min(200, Math.max(1, Number.parseInt(pageSizeRaw || '50', 10) || 50))
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const start = (safePage - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    total,
    totalPages
  }
}

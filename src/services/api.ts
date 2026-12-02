/*
 * 统一接口契约
 * ------------------------------------------------------------------
 * 页面只依赖这一层的返回结构，当前由 localStorage 实现，后续接入真实后端时
 * 只要保证 HTTP 返回值符合 ApiResponse / 分页结构，页面代码无需改动。
 *
 * 约定：
 *   成功：{ ok: true,  code: 'OK', data: T,   message, requestId, serverTime, errors: [] }
 *   失败：{ ok: false, code: ApiCode, data: null, message, requestId, serverTime, errors }
 * 通过 ok 字段收窄类型，调用方必须先判空再使用 data。
 */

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

/* 错误码 → 默认提示文案（后端可在 message 中覆盖） */
export const apiErrorMessages: Record<ApiErrorCode, string> = {
  BAD_REQUEST: '请求参数有误',
  VALIDATION_ERROR: '提交内容未通过校验',
  NOT_FOUND: '目标数据不存在',
  CONFLICT: '数据已被修改，请刷新后重试',
  UNAUTHORIZED: '登录状态已失效，请重新登录',
  STORAGE_UNAVAILABLE: '本地存储不可用，请检查浏览器设置',
  NETWORK_ERROR: '网络异常，请稍后重试',
  INTERNAL_ERROR: '服务内部错误，请稍后重试'
}

export interface ApiErrorItem {
  /* 出错的字段名（表单可直接定位） */
  field?: string
  message: string
  code?: ApiErrorCode
}

interface ApiResponseMeta {
  /* 请求追踪号：排查问题时用于日志对照 */
  requestId: string
  /* 服务端时间（ISO 8601） */
  serverTime: string
}

export interface ApiSuccess<T> extends ApiResponseMeta {
  ok: true
  code: 'OK'
  message: string
  data: T
  errors: []
}

export interface ApiFailure extends ApiResponseMeta {
  ok: false
  code: ApiErrorCode
  message: string
  data: null
  errors: ApiErrorItem[]
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure

/* ---------------- 分页 ---------------- */

export interface PageQuery {
  /* 从 1 开始 */
  page?: number
  /* 单页条数，最大 MAX_PAGE_SIZE */
  pageSize?: number
}

export interface PageResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasNext: boolean
}

export const DEFAULT_PAGE = 1
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 200

export function normalizePageQuery(query?: PageQuery): Required<PageQuery> {
  const page = Math.max(1, Math.floor(query?.page ?? DEFAULT_PAGE))
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.floor(query?.pageSize ?? DEFAULT_PAGE_SIZE))
  )
  return { page, pageSize }
}

export function paginate<T>(items: T[], query?: PageQuery): PageResult<T> {
  const { page, pageSize } = normalizePageQuery(query)
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = (page - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    page,
    pageSize,
    total,
    totalPages,
    hasNext: page < totalPages
  }
}

/* ---------------- 响应构造 ---------------- */

let requestSeq = 0

export function nextRequestId(): string {
  requestSeq += 1
  return `req-${Date.now().toString(36)}-${requestSeq.toString(36)}`
}

function meta(): ApiResponseMeta {
  return { requestId: nextRequestId(), serverTime: new Date().toISOString() }
}

export function apiSuccess<T>(data: T, message = 'OK'): ApiSuccess<T> {
  return { ok: true, code: 'OK', message, data, errors: [], ...meta() }
}

export function apiFailure(
  code: ApiErrorCode,
  message: string = apiErrorMessages[code],
  errors: ApiErrorItem[] = []
): ApiFailure {
  return { ok: false, code, message, data: null, errors, ...meta() }
}

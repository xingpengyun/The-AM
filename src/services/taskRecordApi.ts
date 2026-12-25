/*
 * 门店与任务档案 API
 * ------------------------------------------------------------------
 * 业务模型：一个门店（加盟商）是一条独立记录，登记后各自沿 S1–S11 推进，
 * 每店拥有独立的阶段任务填报记录，互不影响。
 *
 * 同一套接口有两份实现：
 *   - createLocalTaskRecordApi：localStorage（当前演示环境）
 *   - createHttpTaskRecordApi ：fetch 真实后端（接口路径见方法注释）
 * 页面与 store 只依赖 TaskRecordApi 接口，切换实现不需要改页面。
 */
import {
  apiFailure,
  apiSuccess,
  normalizePageQuery,
  paginate,
  type ApiResponse,
  type PageQuery,
  type PageResult
} from '@/services/api'
import { stages } from '@/data/org'
import type { DepartmentKey, StageKey, TaskResult, TaskStatus } from '@/types/domain'

/* ---------------- DTO ---------------- */

export interface TaskCommunication {
  id: string
  channel: 'phone' | 'wechat'
  at: string
  /* 本次沟通的内容摘要 */
  summary?: string
}

/* 门店（加盟商）：登记一次生成一条记录，独立推进阶段 */
export interface Store {
  id: string
  /* 门店编号，如 MD-0001 */
  code: string
  name: string
  city: string
  /* 区域 / 商圈 */
  region: string
  /* 归属部门（当前演示按部门分开展示） */
  dept: DepartmentKey
  /* 当前推进到的阶段（s1–s11） */
  currentStage: StageKey
  createdAt: string
  updatedAt: string
}

export interface TaskRecord {
  /* 归属门店 */
  storeId: string
  /* 对应 StandardTask.id */
  id: string
  result: TaskResult
  status: TaskStatus
  executor: string
  /* 完成日期（yyyy-mm-dd） */
  completedAt: string
  /* 协同方确认（无协同方时为空） */
  partnerConfirm: string
  note: string
  /* 交付物核对勾选 */
  checked: boolean
  /* 附件文件名（仅演示，不保存文件本体） */
  attachments: string[]
  /* 线索表单等结构化摘要 */
  summary?: string
  /* L2 等任务的多次沟通记录（每次提交追加一条） */
  communications?: TaskCommunication[]
  /* L1 线索登记结构化表单字段（用于弹窗回显） */
  leadData?: {
    channel: string
    customer: string
    phone: string
    city: string
    format: string
    level: string
    assignee: string
    brief: string
    leadCardNo: string
  }
  /* L2a 意向位置登记结构化字段 */
  locationData?: {
    city: string
    district: string
    address: string
    area: string
    rent: string
    contact: string
  }
  /* L2c 三方商圈基础评估结构化字段 */
  surveyData?: {
    businessType: string
    footfall: string
    competitors: string
    consumption: string
    visibility: string
  }
  submittedAt: string
}

/* 保存请求体：storeId 由路径 / 外层参数确定，submittedAt 由服务端兜底 */
export type TaskRecordDraft = Omit<TaskRecord, 'storeId' | 'submittedAt'> & {
  submittedAt?: string
}

/* ---------------- 请求 / 响应 ---------------- */

export interface StoreListQuery extends PageQuery {
  dept?: DepartmentKey
  /* 只返回当前阶段为该阶段的门店 */
  stage?: StageKey
  /* 匹配编号 / 名称 / 城市 / 区域 */
  keyword?: string
}

export interface StoreCreateRequest {
  name: string
  city: string
  region?: string
  dept: DepartmentKey
  /* 初始阶段，缺省为 S1 */
  stage?: StageKey
  /* 门店编号，缺省按序号自动生成 */
  code?: string
}

export interface AdvanceStoreStageRequest {
  storeId: string
  /* 目标阶段；缺省为当前阶段的下一阶段 */
  stage?: StageKey
}

export interface StoreTaskRecordListQuery extends PageQuery {
  taskId?: string
  keyword?: string
}

export interface StoreTaskRecordSaveRequest {
  storeId: string
  record: TaskRecordDraft
}

export interface StoreCommunicationRequest {
  storeId: string
  taskId: string
  channel: TaskCommunication['channel']
  executor?: string
  summary?: string
}

export interface ClearStoreDataResult {
  removedStores: number
  removedRecords: number
}

/* ---------------- 接口契约 ---------------- */

export interface TaskRecordApi {
  /* GET /stores?page=&pageSize=&dept=&stage=&keyword= */
  listStores(query?: StoreListQuery): Promise<ApiResponse<PageResult<Store>>>
  /* GET /stores/:id */
  getStore(id: string): Promise<ApiResponse<Store>>
  /* POST /stores */
  createStore(request: StoreCreateRequest): Promise<ApiResponse<Store>>
  /* POST /stores/:id/advance */
  advanceStoreStage(request: AdvanceStoreStageRequest): Promise<ApiResponse<Store>>
  /* GET /stores/:id/task-records?page=&pageSize=&taskId=&keyword= */
  listStoreTaskRecords(
    storeId: string,
    query?: StoreTaskRecordListQuery
  ): Promise<ApiResponse<PageResult<TaskRecord>>>
  /* PUT /stores/:id/task-records/:taskId */
  saveStoreTaskRecord(request: StoreTaskRecordSaveRequest): Promise<ApiResponse<TaskRecord>>
  /* POST /stores/:id/task-records/:taskId/communications */
  appendStoreCommunication(request: StoreCommunicationRequest): Promise<ApiResponse<TaskRecord>>
  /* DELETE /stores 或 /stores/:id */
  clearStoreData(storeId?: string): Promise<ApiResponse<ClearStoreDataResult>>
}

/* ---------------- localStorage 实现 ---------------- */

export const STORES_STORAGE_KEY = 'bonbon:stores'
export const STORE_TASK_RECORDS_STORAGE_KEY = 'bonbon:store-task-records'
const STORES_SEEDED_KEY = 'bonbon:stores:seeded.v1'

const SEED_DEMO_STORES: StoreMap = {
  'store-demo-wuhan': {
    id: 'store-demo-wuhan',
    code: 'MD-0001',
    name: '武汉楚河汉街店',
    city: '武汉',
    region: '武昌区 · 楚河汉街',
    dept: 'quyu',
    currentStage: 's9',
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '今天 10:30'
  },
  'store-demo-hangzhou': {
    id: 'store-demo-hangzhou',
    code: 'MD-0002',
    name: '杭州湖滨银泰店',
    city: '杭州',
    region: '上城区 · 湖滨商圈',
    dept: 'yingjian',
    currentStage: 's5',
    createdAt: '2026-12-14T11:20:00.000Z',
    updatedAt: '昨天 16:45'
  },
  'store-demo-chengdu': {
    id: 'store-demo-chengdu',
    code: 'MD-0003',
    name: '成都春熙路太古里店',
    city: '成都',
    region: '锦江区 · 春熙路',
    dept: 'zhaoshang',
    currentStage: 's2',
    createdAt: '2026-12-20T14:15:00.000Z',
    updatedAt: '2天前'
  }
}

const TASK_STATUSES: TaskStatus[] = ['todo', 'doing', 'review', 'late', 'done']
const TASK_RESULTS: TaskResult[] = ['pass', 'conditional', 'rework', 'reject']
const STAGE_KEYS: StageKey[] = stages.map((stage) => stage.key)

type StoreMap = Record<string, Store>
type RecordMap = Record<string, TaskRecord>

function recordKey(storeId: string, taskId: string): string {
  return `${storeId}::${taskId}`
}

function readJson<T extends object>(key: string): { ok: true; value: T } | { ok: false; failure: ReturnType<typeof apiFailure> } {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return { ok: true, value: {} as T }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: true, value: {} as T }
    }
    return { ok: true, value: parsed as T }
  } catch {
    return {
      ok: false,
      failure: apiFailure('STORAGE_UNAVAILABLE', '读取本地门店数据失败，请检查浏览器存储权限')
    }
  }
}

function writeJson(key: string, value: object): ReturnType<typeof apiFailure> | null {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return null
  } catch {
    return apiFailure('STORAGE_UNAVAILABLE', '写入本地门店数据失败，请检查浏览器存储空间')
  }
}

function readStores(): { ok: true; value: StoreMap } | { ok: false; failure: ReturnType<typeof apiFailure> } {
  const res = readJson<StoreMap>(STORES_STORAGE_KEY)
  if (!res.ok) return res
  try {
    if (Object.keys(res.value).length === 0 && !window.localStorage.getItem(STORES_SEEDED_KEY)) {
      window.localStorage.setItem(STORES_STORAGE_KEY, JSON.stringify(SEED_DEMO_STORES))
      window.localStorage.setItem(STORES_SEEDED_KEY, '1')
      return { ok: true, value: { ...SEED_DEMO_STORES } }
    }
  } catch {
    /* 忽略本地存储权限异常 */
  }
  return res
}

function readRecords(): { ok: true; value: RecordMap } | { ok: false; failure: ReturnType<typeof apiFailure> } {
  return readJson<RecordMap>(STORE_TASK_RECORDS_STORAGE_KEY)
}

function validateDraft(record: TaskRecordDraft): ReturnType<typeof apiFailure> | null {
  if (!record.id) {
    return apiFailure('VALIDATION_ERROR', '缺少任务标识', [{ field: 'id', message: '任务标识不能为空' }])
  }
  if (!TASK_STATUSES.includes(record.status)) {
    return apiFailure('VALIDATION_ERROR', '任务状态不合法', [
      { field: 'status', message: `未知状态：${String(record.status)}` }
    ])
  }
  if (!TASK_RESULTS.includes(record.result)) {
    return apiFailure('VALIDATION_ERROR', '执行结果不合法', [
      { field: 'result', message: `未知执行结果：${String(record.result)}` }
    ])
  }
  return null
}

function nextStageOf(stage: StageKey): StageKey | null {
  const index = STAGE_KEYS.indexOf(stage)
  if (index < 0 || index >= STAGE_KEYS.length - 1) return null
  return STAGE_KEYS[index + 1]
}

function nextStoreCode(stores: StoreMap): string {
  let seq = Object.keys(stores).length + 1
  while (Object.values(stores).some((store) => store.code === `MD-${String(seq).padStart(4, '0')}`)) {
    seq += 1
  }
  return `MD-${String(seq).padStart(4, '0')}`
}

function uniqueId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function createLocalTaskRecordApi(): TaskRecordApi {
  return {
    async listStores(query) {
      const stored = readStores()
      if (!stored.ok) return stored.failure

      const { page, pageSize } = normalizePageQuery(query)
      const keyword = query?.keyword?.trim().toLowerCase() ?? ''

      const filtered = Object.values(stored.value)
        .filter((store) => {
          if (query?.dept && store.dept !== query.dept) return false
          if (query?.stage && store.currentStage !== query.stage) return false
          if (!keyword) return true
          return (
            store.name.toLowerCase().includes(keyword) ||
            store.code.toLowerCase().includes(keyword) ||
            store.city.toLowerCase().includes(keyword) ||
            store.region.toLowerCase().includes(keyword)
          )
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

      return apiSuccess(paginate(filtered, { page, pageSize }), '加载成功')
    },

    async getStore(id) {
      const stored = readStores()
      if (!stored.ok) return stored.failure
      const store = stored.value[id]
      if (!store) return apiFailure('NOT_FOUND', `未找到门店：${id}`)
      return apiSuccess(store, '加载成功')
    },

    async createStore(request) {
      const name = request.name.trim()
      const city = request.city.trim()
      const region = request.region?.trim() ?? ''
      const errors = [
        ...(name ? [] : [{ field: 'name', message: '门店名称不能为空' }]),
        ...(city ? [] : [{ field: 'city', message: '所在城市不能为空' }])
      ]
      if (errors.length > 0) {
        return apiFailure('VALIDATION_ERROR', '请补全门店信息', errors)
      }

      const stored = readStores()
      if (!stored.ok) return stored.failure

      const now = new Date().toISOString()
      const stage = request.stage && STAGE_KEYS.includes(request.stage) ? request.stage : STAGE_KEYS[0]
      const store: Store = {
        id: uniqueId('store'),
        code: request.code?.trim() || nextStoreCode(stored.value),
        name,
        city,
        region,
        dept: request.dept,
        currentStage: stage,
        createdAt: now,
        updatedAt: now
      }

      const failed = writeJson(STORES_STORAGE_KEY, { ...stored.value, [store.id]: store })
      if (failed) return failed
      return apiSuccess(store, '门店已登记')
    },

    async advanceStoreStage({ storeId, stage }) {
      const stored = readStores()
      if (!stored.ok) return stored.failure
      const current = stored.value[storeId]
      if (!current) return apiFailure('NOT_FOUND', `未找到门店：${storeId}`)

      const target = stage && STAGE_KEYS.includes(stage) ? stage : nextStageOf(current.currentStage)
      if (!target || target === current.currentStage) {
        return apiFailure('CONFLICT', '门店已处于最后一个阶段')
      }

      const updated: Store = { ...current, currentStage: target, updatedAt: new Date().toISOString() }
      const failed = writeJson(STORES_STORAGE_KEY, { ...stored.value, [storeId]: updated })
      if (failed) return failed
      return apiSuccess(updated, '阶段已推进')
    },

    async listStoreTaskRecords(storeId, query) {
      if (!storeId) {
        return apiFailure('VALIDATION_ERROR', '缺少门店标识', [
          { field: 'storeId', message: '门店标识不能为空' }
        ])
      }
      const stored = readRecords()
      if (!stored.ok) return stored.failure

      const { page, pageSize } = normalizePageQuery(query)
      const keyword = query?.keyword?.trim().toLowerCase() ?? ''

      const filtered = Object.values(stored.value)
        .filter((record) => {
          if (record.storeId !== storeId) return false
          if (query?.taskId && record.id !== query.taskId) return false
          if (!keyword) return true
          return (
            record.id.toLowerCase().includes(keyword) ||
            record.executor.toLowerCase().includes(keyword) ||
            (record.summary ?? '').toLowerCase().includes(keyword)
          )
        })
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))

      return apiSuccess(paginate(filtered, { page, pageSize }), '加载成功')
    },

    async saveStoreTaskRecord({ storeId, record: draft }) {
      if (!storeId) {
        return apiFailure('VALIDATION_ERROR', '缺少门店标识', [
          { field: 'storeId', message: '门店标识不能为空' }
        ])
      }
      const invalid = validateDraft(draft)
      if (invalid) return invalid

      const stores = readStores()
      if (!stores.ok) return stores.failure
      if (!stores.value[storeId]) return apiFailure('NOT_FOUND', `未找到门店：${storeId}`)

      const stored = readRecords()
      if (!stored.ok) return stored.failure

      const record: TaskRecord = {
        ...draft,
        storeId,
        submittedAt: draft.submittedAt ?? new Date().toISOString()
      }
      const failed = writeJson(STORE_TASK_RECORDS_STORAGE_KEY, {
        ...stored.value,
        [recordKey(storeId, record.id)]: record
      })
      if (failed) return failed
      return apiSuccess(record, '保存成功')
    },

    async appendStoreCommunication({ storeId, taskId, channel, executor = '', summary = '' }) {
      if (!storeId || !taskId) {
        return apiFailure('VALIDATION_ERROR', '缺少门店或任务标识', [
          { field: 'taskId', message: '门店与任务标识不能为空' }
        ])
      }

      const stores = readStores()
      if (!stores.ok) return stores.failure
      if (!stores.value[storeId]) return apiFailure('NOT_FOUND', `未找到门店：${storeId}`)

      const stored = readRecords()
      if (!stored.ok) return stored.failure

      const now = new Date().toISOString()
      const base: TaskRecord = stored.value[recordKey(storeId, taskId)] ?? {
        storeId,
        id: taskId,
        result: 'pass',
        status: 'todo',
        executor,
        completedAt: '',
        partnerConfirm: '',
        note: '',
        checked: false,
        attachments: [],
        submittedAt: now
      }
      const record: TaskRecord = {
        ...base,
        storeId,
        executor: base.executor || executor,
        status: base.status === 'done' ? 'done' : 'doing',
        communications: [
          ...(base.communications ?? []),
          {
            id: `${storeId}:${taskId}:comm:${Date.now()}`,
            channel,
            at: now,
            summary: summary.trim() || undefined
          }
        ],
        submittedAt: now
      }

      const failed = writeJson(STORE_TASK_RECORDS_STORAGE_KEY, {
        ...stored.value,
        [recordKey(storeId, taskId)]: record
      })
      if (failed) return failed
      return apiSuccess(record, '沟通记录已保存')
    },

    async clearStoreData(storeId) {
      const stores = readStores()
      if (!stores.ok) return stores.failure
      const stored = readRecords()
      if (!stored.ok) return stored.failure

      if (storeId) {
        if (!stores.value[storeId]) return apiFailure('NOT_FOUND', `未找到门店：${storeId}`)
        const nextStores: StoreMap = { ...stores.value }
        delete nextStores[storeId]
        let removedRecords = 0
        const nextRecords: RecordMap = {}
        Object.entries(stored.value).forEach(([key, record]) => {
          if (record.storeId === storeId) removedRecords += 1
          else nextRecords[key] = record
        })
        const failed =
          writeJson(STORES_STORAGE_KEY, nextStores) ??
          writeJson(STORE_TASK_RECORDS_STORAGE_KEY, nextRecords)
        if (failed) return failed
        return apiSuccess({ removedStores: 1, removedRecords }, '门店已删除')
      }

      const removedStores = Object.keys(stores.value).length
      const removedRecords = Object.keys(stored.value).length
      try {
        window.localStorage.removeItem(STORES_STORAGE_KEY)
        window.localStorage.removeItem(STORE_TASK_RECORDS_STORAGE_KEY)
      } catch {
        return apiFailure('STORAGE_UNAVAILABLE', '清空本地门店数据失败，请检查浏览器存储权限')
      }
      return apiSuccess({ removedStores, removedRecords }, '已清空')
    }
  }
}

/* ---------------- HTTP 实现 ---------------- */

function toStoreQueryString(query: StoreListQuery = {}): string {
  const { page, pageSize } = normalizePageQuery(query)
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('pageSize', String(pageSize))
  if (query.dept) params.set('dept', query.dept)
  if (query.stage) params.set('stage', query.stage)
  if (query.keyword) params.set('keyword', query.keyword)
  return params.toString()
}

function toRecordQueryString(query: StoreTaskRecordListQuery = {}): string {
  const { page, pageSize } = normalizePageQuery(query)
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('pageSize', String(pageSize))
  if (query.taskId) params.set('taskId', query.taskId)
  if (query.keyword) params.set('keyword', query.keyword)
  return params.toString()
}

export function createHttpTaskRecordApi(baseUrl: string): TaskRecordApi {
  const base = baseUrl.replace(/\/+$/, '')

  async function request<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
    try {
      const response = await fetch(`${base}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {})
        }
      })
      const payload: unknown = await response.json()
      if (payload && typeof payload === 'object' && 'ok' in payload && 'code' in payload) {
        return payload as ApiResponse<T>
      }
      return apiFailure('INTERNAL_ERROR', '接口返回格式不符合约定')
    } catch {
      return apiFailure('NETWORK_ERROR')
    }
  }

  return {
    listStores: (query) => request(`/stores?${toStoreQueryString(query)}`),
    getStore: (id) => request(`/stores/${encodeURIComponent(id)}`),
    createStore: (body) => request('/stores', { method: 'POST', body: JSON.stringify(body) }),
    advanceStoreStage: ({ storeId, ...body }) =>
      request(`/stores/${encodeURIComponent(storeId)}/advance`, {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    listStoreTaskRecords: (storeId, query) =>
      request(
        `/stores/${encodeURIComponent(storeId)}/task-records?${toRecordQueryString(query)}`
      ),
    saveStoreTaskRecord: ({ storeId, record }) =>
      request(
        `/stores/${encodeURIComponent(storeId)}/task-records/${encodeURIComponent(record.id)}`,
        { method: 'PUT', body: JSON.stringify({ record }) }
      ),
    appendStoreCommunication: ({ storeId, taskId, ...body }) =>
      request(
        `/stores/${encodeURIComponent(storeId)}/task-records/${encodeURIComponent(taskId)}/communications`,
        { method: 'POST', body: JSON.stringify(body) }
      ),
    clearStoreData: (storeId) =>
      request(storeId ? `/stores/${encodeURIComponent(storeId)}` : '/stores', {
        method: 'DELETE'
      })
  }
}

/*
 * 当前数据源：配置 VITE_API_BASE_URL 即切换到真实后端，否则走 localStorage。
 * 页面无需感知具体实现。
 */
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined

export const taskRecordApi: TaskRecordApi = apiBaseUrl
  ? createHttpTaskRecordApi(apiBaseUrl)
  : createLocalTaskRecordApi()

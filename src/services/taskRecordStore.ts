/*
 * 门店与任务档案共享 store
 * ------------------------------------------------------------------
 * 页面不直接读写 localStorage / fetch，而是：
 *   - 启动时 initTaskRecords() 通过 API 拉全部门店与各店任务档案进内存；
 *   - 渲染期用 useStores / useStore / useStoreRecords / useStoreTaskRecord 订阅快照；
 *   - 提交时调用 createStore / advanceStoreStage / saveStoreTaskRecord 等写方法，
 *     写成功后更新快照并通知所有订阅组件，门店列表与记录即时刷新；
 *   - 监听 storage 事件，多个标签页之间保持同步。
 */
import { useMemo, useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { apiSuccess, MAX_PAGE_SIZE, type ApiResponse } from '@/services/api'
import {
  STORE_TASK_RECORDS_STORAGE_KEY,
  STORES_STORAGE_KEY,
  taskRecordApi,
  type AdvanceStoreStageRequest,
  type ClearStoreDataResult,
  type Store,
  type StoreCommunicationRequest,
  type StoreCreateRequest,
  type StoreTaskRecordSaveRequest,
  type TaskRecord
} from '@/services/taskRecordApi'

export interface StoreDataSnapshot {
  status: 'idle' | 'loading' | 'ready' | 'error'
  /* 门店 id → 门店 */
  stores: Readonly<Record<string, Store>>
  /* `${storeId}::${taskId}` → 填报记录 */
  records: Readonly<Record<string, TaskRecord>>
  error: string | null
}

let snapshot: StoreDataSnapshot = { status: 'idle', stores: {}, records: {}, error: null }
const listeners = new Set<() => void>()

function publish(next: StoreDataSnapshot): void {
  snapshot = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): StoreDataSnapshot {
  return snapshot
}

function toStoreMap(stores: Store[]): Record<string, Store> {
  const map: Record<string, Store> = {}
  stores.forEach((store) => {
    map[store.id] = store
  })
  return map
}

function toRecordMap(records: TaskRecord[]): Record<string, TaskRecord> {
  const map: Record<string, TaskRecord> = {}
  records.forEach((record) => {
    map[`${record.storeId}::${record.id}`] = record
  })
  return map
}

/* 逐页拉取全部门店，再逐店拉取全部填报记录 */
async function fetchAll(): Promise<ApiResponse<{ stores: Store[]; records: TaskRecord[] }>> {
  const stores: Store[] = []
  let page = 1
  let totalPages = 1
  do {
    const response = await taskRecordApi.listStores({ page, pageSize: MAX_PAGE_SIZE })
    if (!response.ok) return response
    stores.push(...response.data.items)
    totalPages = response.data.totalPages
    page += 1
  } while (page <= totalPages)

  const records: TaskRecord[] = []
  for (const store of stores) {
    let recordPage = 1
    let recordTotalPages = 1
    do {
      const response = await taskRecordApi.listStoreTaskRecords(store.id, {
        page: recordPage,
        pageSize: MAX_PAGE_SIZE
      })
      if (!response.ok) return response
      records.push(...response.data.items)
      recordTotalPages = response.data.totalPages
      recordPage += 1
    } while (recordPage <= recordTotalPages)
  }

  return apiSuccess({ stores, records }, '加载成功')
}

let initPromise: Promise<void> | null = null
let storageBound = false

function handleStorage(event: StorageEvent): void {
  if (
    event.key !== null &&
    event.key !== STORES_STORAGE_KEY &&
    event.key !== STORE_TASK_RECORDS_STORAGE_KEY
  ) {
    return
  }
  void refreshStoreData()
}

function bindStorage(): void {
  if (storageBound) return
  storageBound = true
  window.addEventListener('storage', handleStorage)
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    void refreshStoreData()
  })
}

async function refreshStoreData(): Promise<void> {
  const response = await fetchAll()
  if (!response.ok) {
    publish({ ...snapshot, status: 'error', error: response.message })
    return
  }
  publish({
    status: 'ready',
    stores: toStoreMap(response.data.stores),
    records: toRecordMap(response.data.records),
    error: null
  })
}

export function initTaskRecords(): Promise<void> {
  if (initPromise) return initPromise
  initPromise = (async () => {
    bindStorage()
    publish({ ...snapshot, status: 'loading', error: null })
    await refreshStoreData()
  })()
  return initPromise
}

function patchStore(store: Store): void {
  publish({
    ...snapshot,
    status: 'ready',
    error: null,
    stores: { ...snapshot.stores, [store.id]: store }
  })
}

function patchRecord(record: TaskRecord): void {
  publish({
    ...snapshot,
    status: 'ready',
    error: null,
    records: { ...snapshot.records, [`${record.storeId}::${record.id}`]: record }
  })
}

/* ---------------- 写操作 ---------------- */

export async function createStore(request: StoreCreateRequest): Promise<ApiResponse<Store>> {
  const response = await taskRecordApi.createStore(request)
  if (response.ok) patchStore(response.data)
  return response
}

export async function advanceStoreStage(
  request: AdvanceStoreStageRequest
): Promise<ApiResponse<Store>> {
  const response = await taskRecordApi.advanceStoreStage(request)
  if (response.ok) patchStore(response.data)
  return response
}

export async function saveStoreTaskRecord(
  request: StoreTaskRecordSaveRequest
): Promise<ApiResponse<TaskRecord>> {
  const response = await taskRecordApi.saveStoreTaskRecord(request)
  if (response.ok) patchRecord(response.data)
  return response
}

export async function appendStoreCommunication(
  request: StoreCommunicationRequest
): Promise<ApiResponse<TaskRecord>> {
  const response = await taskRecordApi.appendStoreCommunication(request)
  if (response.ok) patchRecord(response.data)
  return response
}

export async function clearStoreData(
  storeId?: string
): Promise<ApiResponse<ClearStoreDataResult>> {
  const response = await taskRecordApi.clearStoreData(storeId)
  if (response.ok) {
    if (storeId) {
      const stores = { ...snapshot.stores }
      delete stores[storeId]
      const records: Record<string, TaskRecord> = {}
      Object.entries(snapshot.records).forEach(([key, record]) => {
        if (record.storeId !== storeId) records[key] = record
      })
      publish({ ...snapshot, status: 'ready', error: null, stores, records })
    } else {
      publish({ status: 'ready', stores: {}, records: {}, error: null })
    }
  }
  return response
}

/* ---------------- 订阅 hooks ---------------- */

export function useStoreSnapshot(): StoreDataSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/* 全部门店，按最近更新倒序 */
export function useStores(): Store[] {
  const { stores } = useStoreSnapshot()
  return useMemo(
    () => Object.values(stores).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [stores]
  )
}

export function useStore(id?: string): Store | undefined {
  const { stores } = useStoreSnapshot()
  return id ? stores[id] : undefined
}

/* 某门店的记录，按任务 id 索引 */
export function useStoreRecords(storeId?: string): Record<string, TaskRecord> {
  const { records } = useStoreSnapshot()
  return useMemo(() => {
    if (!storeId) return {}
    const map: Record<string, TaskRecord> = {}
    Object.values(records).forEach((record) => {
      if (record.storeId === storeId) map[record.id] = record
    })
    return map
  }, [records, storeId])
}

export function useStoreTaskRecord(
  storeId?: string,
  taskId?: string
): TaskRecord | undefined {
  const { records } = useStoreSnapshot()
  if (!storeId || !taskId) return undefined
  return records[`${storeId}::${taskId}`]
}

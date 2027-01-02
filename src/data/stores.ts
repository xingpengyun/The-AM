/*
 * 全门店管理台账数据与本地持久化 Store
 * ------------------------------------
 * 存储门店全量档案：门店名称、省/市、详细地址、归属仓库、合作模式（单店/代理）、
 * 城市等级、菜单定价、营销活动、管理费、开业时间、加盟商姓名、联系方式、备注、区域经理。
 */

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { getCustomerCases, type CustomerCase } from '@/data/customer-pipeline'
import { formatHandoverValue, L9A_HANDOVER_SECTIONS } from '@/data/handover-form'
import { pushLeadAssignNotification } from '@/data/notifications'
import { recordOperationLog } from '@/data/operation-logs'
import { peixunScheduleStore, quyuSupervisorStore } from '@/data/peixun-gantt'
import type { PageResult } from '@/services/api'
import { backendRequest } from '@/services/backendClient'
import { findRegionalManagerByProvince, getSession } from '@/utils/auth'

export type CooperationMode = '单店' | '代理'
export type CityTier = '一线' | '新一线' | '二线' | '三线' | '四线及以下'
export type StoreStatus = '营业中' | '筹备中' | '异常' | '闭店'

export interface StoreDrawingRecord {
  constructionFile?: string
  floorplanFile?: string
  renderingFile?: string
  renderingLink?: string
  drawingDate?: string
  pushedBy?: string
  pushedAt?: string
  sourceCaseId?: string
}

export type StoreTrainingResult = '通过' | '补考通过' | '未通过需复训'

export interface StoreTraineeScore {
  staffId?: string
  name: string
  role: string
  score: number
  passed: boolean
  remark?: string
}

export interface StoreTrainingRecord {
  id: string
  trainingStoreName: string
  startDate: string
  endDate: string
  result: StoreTrainingResult
  trainees: StoreTraineeScore[]
  summary?: string
  submittedBy?: string
  submittedAt: string
  sourceScheduleId?: string
}

export interface StoreRecord {
  id: string
  name: string
  status: StoreStatus
  province: string
  city: string
  /** 区 / 县 */
  district?: string
  /** 镇 / 街道 */
  town?: string
  address: string
  /** 巡店打卡定位地址（可仅定位到所在商场，与基础门店地址分离互不影响） */
  checkInAddress?: string
  /** 门店定位纬度（GCJ-02 高德坐标，用于督导巡店定位打卡） */
  lat?: number
  /** 门店定位经度（GCJ-02 高德坐标，用于督导巡店定位打卡） */
  lng?: number
  /** 督导巡店允许打卡半径（单位：米，默认 1000） */
  checkInRadius?: number
  warehouse: string
  cooperationMode: CooperationMode | ''
  cityTier: CityTier | ''
  menuPricing: string
  marketingActivity: string
  managementFee: string
  openedAt: string
  franchiseeName: string
  phone: string
  email?: string
  signDate?: string
  coopTerm?: string
  contractAmount?: string
  deposit?: string
  storeArea?: string
  rent?: string
  bizCircleType?: string
  bizManager?: string
  remark: string
  regionalManager: string
  pinned?: boolean
  pinnedAt?: string
  sourceCaseId?: string
  importedFields?: Array<{ key: string; label: string; value: string }>
  drawings?: StoreDrawingRecord
  trainingRecords?: StoreTrainingRecord[]
}

export interface StoreImportField {
  key: string
  label: string
  value: string
  defaultSelected: boolean
}

export const COOPERATION_MODES: CooperationMode[] = ['单店', '代理']
export const CITY_TIERS: CityTier[] = ['一线', '新一线', '二线', '三线', '四线及以下']
export const STORE_STATUSES: StoreStatus[] = ['营业中', '筹备中', '异常', '闭店']

export const WAREHOUSE_OPTIONS: string[] = [
  '广州仓',
  '北京仓',
  '上海仓'
]

export const MENU_PRICING_OPTIONS: string[] = [
  '新一线',
  '新二线',
  '新三线',
  '旧一线',
  '旧二线',
  '旧三线',
  '其他'
]

import { CHINA_REGIONS } from '@/data/china-regions'

export const PROVINCE_CITIES: Record<string, string[]> = Object.fromEntries(
  CHINA_REGIONS.map((reg) => [reg.province, reg.cities])
)

export const PROVINCE_LIST: string[] = CHINA_REGIONS.map((reg) => reg.province)

export const initialStoreRecords: StoreRecord[] = []

const STORAGE_KEY = 'bonbon:stores-directory:v2'

function loadStores(): StoreRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialStoreRecords
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return (parsed as Partial<StoreRecord>[]).map((item) => {
        const importedMap = new Map(
          (item.importedFields ?? []).map((f) => [f.key, f.value])
        )
        const importedPairs = (item.importedFields ?? [])
          .filter((f) => f.key !== 'remark')
          .map((f) => `${f.label}：${f.value}`)
        let cleanRemark = item.remark ?? ''
        if (cleanRemark && importedPairs.length > 0) {
          const parts = cleanRemark
            .split('；')
            .map((p) => p.trim())
            .filter((p) => p && !importedPairs.includes(p))
          cleanRemark = parts.join('；')
        }
        return {
          ...(item as StoreRecord),
          status: item.status ?? '营业中',
          email: item.email ?? importedMap.get('email') ?? '',
          signDate: item.signDate ?? importedMap.get('signDate') ?? '',
          coopTerm: item.coopTerm ?? importedMap.get('coopTerm') ?? '',
          contractAmount: item.contractAmount ?? importedMap.get('contractAmount') ?? '',
          deposit: item.deposit ?? importedMap.get('deposit') ?? '',
          storeArea: item.storeArea ?? importedMap.get('storeArea') ?? '',
          rent: item.rent ?? importedMap.get('rent') ?? '',
          bizCircleType: item.bizCircleType ?? importedMap.get('bizCircleType') ?? '',
          bizManager: item.bizManager ?? importedMap.get('bizManager') ?? '',
          remark: cleanRemark
        }
      })
    }
  } catch {
    /* ignore storage read errors */
  }
  return initialStoreRecords
}

let memoryStores: StoreRecord[] = loadStores()
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    memoryStores = loadStores()
    listeners.forEach((fn) => fn())
  })
}
let backendHydrated = false
let storageBound = false
let inFlightStoreWrites = 0

function ensureStorageSync(): void {
  if (storageBound || typeof window === 'undefined') return
  storageBound = true
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return
    memoryStores = loadStores()
    listeners.forEach((fn) => fn())
  })
}

function commit(next: StoreRecord[]): void {
  memoryStores = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage write errors */
  }
  listeners.forEach((fn) => fn())
}

export async function hydrateStoresFromBackend(): Promise<void> {
  const PAGE_SIZE = 500
  const MAX_PAGES = 20
  const first = await backendRequest<PageResult<StoreRecord>>(
    `/api/stores?page=1&pageSize=${PAGE_SIZE}`
  )
  if (!first || !first.ok || !Array.isArray(first.data.items)) return

  const merged: StoreRecord[] = [...first.data.items]
  const seen = new Set(merged.map((s) => s.id))
  const totalPages = Math.min(
    MAX_PAGES,
    Math.max(1, Number(first.data.totalPages) || 1)
  )

  if (totalPages > 1) {
    const restPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        backendRequest<PageResult<StoreRecord>>(
          `/api/stores?page=${i + 2}&pageSize=${PAGE_SIZE}`
        )
      )
    )
    for (const res of restPages) {
      if (!res || !res.ok || !Array.isArray(res.data.items)) continue
      for (const item of res.data.items) {
        if (!seen.has(item.id)) {
          seen.add(item.id)
          merged.push(item)
        }
      }
    }
  }

  if (inFlightStoreWrites > 0) return
  commit(merged)
}

function subscribe(listener: () => void): () => void {
  ensureStorageSync()
  listeners.add(listener)
  if (!backendHydrated && typeof window !== 'undefined') {
    backendHydrated = true
    void hydrateStoresFromBackend()
  }
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): StoreRecord[] {
  return memoryStores
}

export function getStoreRecordsSnapshot(): StoreRecord[] {
  return memoryStores
}

export function useStoresStore(): StoreRecord[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function notifyRegionalManagerForNewStore(
  record: StoreRecord,
  assignedBy?: string
): string | null {
  const managerName =
    record.regionalManager.trim() ||
    findRegionalManagerByProvince(record.province)?.displayName ||
    ''
  if (!managerName || managerName === '-') return null
  const areaText = [record.province, record.city].filter(Boolean).join(' · ')
  pushLeadAssignNotification({
    recipientName: managerName,
    kind: 'store_assigned',
    targetPath: `/stores?editStore=${encodeURIComponent(record.id)}&focus=general`,
    caseId: record.id,
    customerTitle: record.name,
    note: `新门店「${record.name}」${areaText ? `（${areaText}）` : ''}已按地区分配给您，请查收跟进`,
    assignedBy: assignedBy?.trim() || getSession()?.displayName || '系统自动分配',
    dept: 'quyu'
  })
  return managerName
}

export function addStoreRecord(input: Omit<StoreRecord, 'id'>): StoreRecord {
  const autoManager =
    !input.regionalManager?.trim() && input.province?.trim()
      ? findRegionalManagerByProvince(input.province)?.displayName ?? ''
      : input.regionalManager
  const created: StoreRecord = {
    ...input,
    regionalManager: autoManager,
    id: `st-${Date.now().toString(36)}`
  }
  commit([created, ...memoryStores])
  recordOperationLog({
    module: 'store',
    action: '新增门店档案',
    target: created.name,
    detail: `${created.province} ${created.city}`,
    level: 'info'
  })
  inFlightStoreWrites += 1
  void backendRequest<StoreRecord>('/api/stores', {
    method: 'POST',
    body: JSON.stringify(created)
  }).finally(() => {
    inFlightStoreWrites = Math.max(0, inFlightStoreWrites - 1)
  })
  return created
}

export function updateStoreRecord(id: string, patch: Omit<StoreRecord, 'id'>): void {
  const prev = memoryStores.find((item) => item.id === id)
  commit(memoryStores.map((item) => (item.id === id ? { ...item, ...patch, id } : item)))
  recordOperationLog({
    module: 'store',
    action: '修改门店档案',
    target: patch.name,
    detail: `${patch.province} ${patch.city}`,
    level: 'warning'
  })
  if (patch.openedAt && patch.openedAt.trim() !== (prev?.openedAt ?? '').trim()) {
    quyuSupervisorStore.syncOpeningDateForStore(id, patch.openedAt)
  }
  void backendRequest<StoreRecord>(`/api/stores/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch)
  })
}

export function deleteStoreRecord(id: string): void {
  const removed = memoryStores.find((item) => item.id === id)
  commit(memoryStores.filter((item) => item.id !== id))
  if (removed) {
    recordOperationLog({
      module: 'store',
      action: '删除门店档案',
      target: removed.name,
      detail: `${removed.province} ${removed.city}`,
      level: 'danger'
    })
  }
  peixunScheduleStore.deleteItemsByStore(id, removed?.name)
  quyuSupervisorStore.deleteItemsByStore(id, removed?.name)
  void backendRequest<{ id: string }>(`/api/stores/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  })
}

export function toggleStorePin(id: string): boolean {
  let nextPinned = false
  const now = new Date().toISOString()
  commit(
    memoryStores.map((item) => {
      if (item.id !== id) return item
      nextPinned = !item.pinned
      return {
        ...item,
        pinned: nextPinned,
        pinnedAt: nextPinned ? now : undefined
      }
    })
  )
  void backendRequest<StoreRecord>(`/api/stores/${encodeURIComponent(id)}/pin`, {
    method: 'PATCH'
  })
  return nextPinned
}

export function resetStoresDemo(): void {
  commit(initialStoreRecords)
}

export function findStoreBySourceCaseId(caseId: string): StoreRecord | undefined {
  return memoryStores.find((item) => item.sourceCaseId === caseId)
}

function parseRegion(raw: string): { province: string; city: string } {
  const parts = raw
    .split(/[·/\-\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  const province = parts[0] ?? ''
  const city = parts[1] ?? ''
  return { province, city }
}

const DEFAULT_IMPORT_KEYS = new Set([
  'customerName',
  'signDate',
  'contact',
  'signLevel',
  'signRegion',
  'signMall',
  'email',
  'coopTerm',
  'managementFee',
  'contractAmount',
  'deposit',
  'storeAddress',
  'storeArea',
  'rent',
  'bizCircleType',
  'bizManager'
])

export function listImportableFieldsFromCustomerCase(customerCase: CustomerCase): StoreImportField[] {
  const l9a = customerCase.steps['zhaoshang:s4:L9a']
  const l1 = customerCase.steps['zhaoshang:s1:L1']
  const extra = l9a?.extra ?? {}
  const result: StoreImportField[] = []

  for (const sec of L9A_HANDOVER_SECTIONS) {
    for (const f of sec.fields) {
      let raw = (extra[f.key] ?? '').trim()
      if (!raw && f.key === 'customerName') {
        raw = (l9a?.a ?? '').trim()
      }
      if (!raw && f.key === 'contact') {
        raw = (l1?.a ?? '').trim()
      }
      if (!raw) continue
      result.push({
        key: f.key,
        label: f.label,
        value: formatHandoverValue(f.key, raw),
        defaultSelected: DEFAULT_IMPORT_KEYS.has(f.key)
      })
    }
  }
  return result
}

export function suggestStoreNameFromCustomerCase(customerCase: CustomerCase): string {
  const l9a = customerCase.steps['zhaoshang:s4:L9a']
  const extra = l9a?.extra ?? {}
  const signMall = (extra.signMall || '').trim()
  if (signMall) {
    return `${signMall}${signMall.endsWith('店') ? '' : '店'}`
  }
  return ''
}

/**
 * 从招商移交客服的客户档案中按用户勾选字段提取「全门店管理」信息，未选或未提供的字段留空
 */
export function extractStoreInputFromCustomerCase(
  customerCase: CustomerCase,
  options?: { selectedKeys?: string[]; storeName?: string }
): Omit<StoreRecord, 'id'> {
  const fields = listImportableFieldsFromCustomerCase(customerCase)
  const selectedSet = options?.selectedKeys
    ? new Set(options.selectedKeys)
    : new Set(fields.filter((f) => f.defaultSelected).map((f) => f.key))

  const valueByKey = new Map<string, string>()
  for (const f of fields) {
    if (selectedSet.has(f.key)) {
      valueByKey.set(f.key, f.value)
    }
  }

  const signRegion = valueByKey.get('signRegion') ?? ''
  const { province, city } = signRegion ? parseRegion(signRegion) : { province: '', city: '' }
  const signMall = valueByKey.get('signMall') ?? ''
  const storeAddress = valueByKey.get('storeAddress') ?? ''
  const signLevel = valueByKey.get('signLevel') ?? ''
  const cooperationMode: CooperationMode | '' =
    signLevel === '代理' ? '代理' : signLevel === '单店' ? '单店' : ''

  const importedFields = fields
    .filter((f) => selectedSet.has(f.key))
    .map(({ key, label, value }) => ({ key, label, value }))

  const remark = (valueByKey.get('remark') ?? '').trim()

  return {
    name: options?.storeName?.trim() || suggestStoreNameFromCustomerCase(customerCase),
    status: '筹备中',
    province,
    city,
    address: storeAddress || signMall || '',
    warehouse: '',
    cooperationMode,
    cityTier: '',
    menuPricing: '',
    marketingActivity: '',
    managementFee: valueByKey.get('managementFee') ?? '',
    openedAt: '',
    franchiseeName: valueByKey.get('customerName') ?? '',
    phone: valueByKey.get('contact') ?? '',
    email: valueByKey.get('email') ?? '',
    signDate: valueByKey.get('signDate') ?? '',
    coopTerm: valueByKey.get('coopTerm') ?? '',
    contractAmount: valueByKey.get('contractAmount') ?? '',
    deposit: valueByKey.get('deposit') ?? '',
    storeArea: valueByKey.get('storeArea') ?? '',
    rent: valueByKey.get('rent') ?? '',
    bizCircleType: valueByKey.get('bizCircleType') ?? '',
    bizManager: valueByKey.get('bizManager') ?? '',
    regionalManager: province ? (findRegionalManagerByProvince(province)?.displayName ?? '') : '',
    remark,
    sourceCaseId: customerCase.id,
    importedFields
  }
}

export function createStoreFromCustomerCase(
  customerCase: CustomerCase,
  options?: { selectedKeys?: string[]; storeName?: string }
): {
  record: StoreRecord
  created: boolean
  notifiedManager: string | null
} {
  const existing = findStoreBySourceCaseId(customerCase.id)
  if (existing) {
    return { record: existing, created: false, notifiedManager: null }
  }
  const input = extractStoreInputFromCustomerCase(customerCase, options)
  const record = addStoreRecord(input)
  const notifiedManager = notifyRegionalManagerForNewStore(record)
  return { record, created: true, notifiedManager }
}

/* 设计部推送图纸后，自动同步到对应门店的图纸信息区（若台账暂无该门店，则自动建筹备中档案并挂载） */
export function attachDrawingsToStore(params: {
  storeName: string
  drawings: StoreDrawingRecord
}): { record: StoreRecord; created: boolean } {
  const cleanName = params.storeName.trim() || '未命名门店'
  const existing =
    (params.drawings.sourceCaseId
      ? memoryStores.find((s) => s.sourceCaseId === params.drawings.sourceCaseId)
      : undefined) ??
    memoryStores.find((s) => s.name.trim() === cleanName) ??
    memoryStores.find((s) => s.name.trim().includes(cleanName) || cleanName.includes(s.name.trim()))

  if (existing) {
    const mergedDrawings: StoreDrawingRecord = {
      ...existing.drawings,
      ...params.drawings
    }
    const nextRecord: StoreRecord = { ...existing, drawings: mergedDrawings }
    commit(memoryStores.map((item) => (item.id === existing.id ? nextRecord : item)))
    return { record: nextRecord, created: false }
  }

  const created = addStoreRecord({
    name: cleanName,
    status: '筹备中',
    province: '云南省',
    city: '昆明市',
    address: '-',
    warehouse: '-',
    cooperationMode: '',
    cityTier: '',
    menuPricing: '-',
    marketingActivity: '暂无活动',
    managementFee: '-',
    openedAt: '-',
    franchiseeName: '-',
    phone: '-',
    regionalManager: '-',
    remark: '由营建空间设计部图纸抄送自动建档',
    sourceCaseId: params.drawings.sourceCaseId,
    drawings: params.drawings
  })
  return { record: created, created: true }
}

/* 回填同步：把设计部历史已推送给客服部的图纸自动同步到对应门店档案，确保已有门店也能立刻展示图纸 */
export function syncPushedDrawingsFromCases(): void {
  const candidates = [...getCustomerCases('kefu'), ...getCustomerCases('yingjian')].filter(
    (c) =>
      c.handoffStatus === 'handed_over_kefu' &&
      Boolean(c.steps['yingjian:s5:4']?.extra)
  )
  if (candidates.length === 0) return

  let changed = false
  const nextStores = memoryStores.map((store) => {
    const hasDrawings = Boolean(
      store.drawings &&
        (store.drawings.constructionFile ||
          store.drawings.floorplanFile ||
          store.drawings.renderingFile ||
          store.drawings.renderingLink)
    )
    if (hasDrawings) return store

    const matched = candidates.find((c) => {
      const dr = c.steps['yingjian:s5:4']?.extra
      const drName = (dr?.storeName || c.title || '').trim()
      if (!drName) return false
      const stName = store.name.trim()
      return (
        c.id === store.sourceCaseId ||
        stName === drName ||
        stName.includes(drName) ||
        drName.includes(stName)
      )
    })
    if (!matched) return store

    const dr = matched.steps['yingjian:s5:4']?.extra
    if (!dr) return store
    changed = true
    return {
      ...store,
      drawings: {
        constructionFile: dr.constructionFile?.trim() || undefined,
        floorplanFile: dr.floorplanFile?.trim() || undefined,
        renderingFile: dr.renderingFile?.trim() || undefined,
        renderingLink: dr.renderingLink?.trim() || undefined,
        drawingDate: dr.drawingDate?.trim() || undefined,
        pushedBy: matched.submittedBy || '营建空间设计部',
        pushedAt: matched.handedOverAt || matched.updatedAt,
        sourceCaseId: matched.id
      }
    }
  })

  if (changed) {
    commit(nextStores)
  }
}

/* 培训考核提交后追加门店培训档案，供「全门店管理 -> 门店培训信息」持久留存 */
export function appendStoreTrainingRecord(params: {
  storeId?: string
  storeName: string
  record: Omit<StoreTrainingRecord, 'id' | 'submittedAt'>
}): StoreRecord | null {
  const cleanName = params.storeName.trim()
  const existing =
    (params.storeId ? memoryStores.find((s) => s.id === params.storeId) : undefined) ??
    (cleanName ? memoryStores.find((s) => s.name.trim() === cleanName) : undefined)

  if (!existing) return null

  const entry: StoreTrainingRecord = {
    ...params.record,
    id: `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    submittedAt: new Date().toISOString()
  }

  const nextRecords = [entry, ...(existing.trainingRecords ?? [])]
  const nextRecord: StoreRecord = {
    ...existing,
    trainingRecords: nextRecords
  }
  commit(memoryStores.map((item) => (item.id === existing.id ? nextRecord : item)))
  void backendRequest<StoreRecord>(`/api/stores/${encodeURIComponent(existing.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ trainingRecords: nextRecords })
  })
  return nextRecord
}

/*
 * 全门店管理台账数据与本地持久化 Store
 * ------------------------------------
 * 存储门店全量档案：门店名称、省/市、详细地址、归属仓库、合作模式（单店/代理）、
 * 城市等级、菜单定价、营销活动、管理费、开业时间、加盟商姓名、联系方式、备注、区域经理。
 */

import { useSyncExternalStore } from 'react'
import type { CustomerCase } from '@/data/customer-pipeline'
import { formatHandoverValue, L9A_HANDOVER_SECTIONS } from '@/data/handover-form'

export type CooperationMode = '单店' | '代理'
export type CityTier = '一线' | '新一线' | '二线' | '三线' | '四线及以下'
export type StoreStatus = '营业中' | '筹备中' | '闭店'

export interface StoreRecord {
  id: string
  name: string
  status: StoreStatus
  province: string
  city: string
  address: string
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
}

export interface StoreImportField {
  key: string
  label: string
  value: string
  defaultSelected: boolean
}

export const COOPERATION_MODES: CooperationMode[] = ['单店', '代理']
export const CITY_TIERS: CityTier[] = ['一线', '新一线', '二线', '三线', '四线及以下']
export const STORE_STATUSES: StoreStatus[] = ['营业中', '筹备中', '闭店']

export const WAREHOUSE_OPTIONS: string[] = [
  '昆明总仓',
  '成都分仓',
  '广州分仓',
  '杭州分仓',
  '上海分仓',
  '北京分仓',
  '武汉分仓',
  '西安分仓'
]

export const MENU_PRICING_OPTIONS: string[] = [
  'A类一线标准价',
  'B类核心商圈价',
  'C类区域普惠价',
  'D类校园/下沉价'
]

export const PROVINCE_CITIES: Record<string, string[]> = {
  云南省: ['昆明市', '大理市', '丽江市', '曲靖市', '玉溪市', '西双版纳州'],
  四川省: ['成都市', '绵阳市', '德阳市', '宜宾市', '乐山市', '南充市'],
  广东省: ['广州市', '深圳市', '佛山市', '东莞市', '珠海市', '中山市'],
  浙江省: ['杭州市', '宁波市', '温州市', '嘉兴市', '绍兴市', '金华市'],
  江苏省: ['南京市', '苏州市', '无锡市', '常州市', '南通市', '扬州市'],
  上海市: ['上海市'],
  北京市: ['北京市'],
  湖北省: ['武汉市', '宜昌市', '襄阳市', '荆州市'],
  湖南省: ['长沙市', '株洲市', '湘潭市', '衡阳市', '岳阳市'],
  福建省: ['福州市', '厦门市', '泉州市', '漳州市'],
  山东省: ['济南市', '青岛市', '烟台市', '潍坊市', '临沂市'],
  陕西省: ['西安市', '咸阳市', '宝鸡市', '渭南市'],
  重庆市: ['重庆市'],
  河南省: ['郑州市', '洛阳市', '开封市', '南阳市'],
  安徽省: ['合肥市', '芜湖市', '蚌埠市', '马鞍山市'],
  河北省: ['石家庄市', '唐山市', '保定市', '廊坊市'],
  辽宁省: ['沈阳市', '大连市', '鞍山市'],
  江西省: ['南昌市', '赣州市', '九江市'],
  广西壮族自治区: ['南宁市', '桂林市', '柳州市'],
  贵州省: ['贵阳市', '遵义市']
}

export const PROVINCE_LIST: string[] = Object.keys(PROVINCE_CITIES)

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

function commit(next: StoreRecord[]): void {
  memoryStores = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage write errors */
  }
  listeners.forEach((fn) => fn())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): StoreRecord[] {
  return memoryStores
}

export function useStoresStore(): StoreRecord[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function addStoreRecord(input: Omit<StoreRecord, 'id'>): StoreRecord {
  const created: StoreRecord = {
    ...input,
    id: `st-${Date.now().toString(36)}`
  }
  commit([created, ...memoryStores])
  return created
}

export function updateStoreRecord(id: string, patch: Omit<StoreRecord, 'id'>): void {
  commit(memoryStores.map((item) => (item.id === id ? { ...item, ...patch, id } : item)))
}

export function deleteStoreRecord(id: string): void {
  commit(memoryStores.filter((item) => item.id !== id))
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
    status: '营业中',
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
    regionalManager: '',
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
} {
  const existing = findStoreBySourceCaseId(customerCase.id)
  if (existing) {
    return { record: existing, created: false }
  }
  const input = extractStoreInputFromCustomerCase(customerCase, options)
  const record = addStoreRecord(input)
  return { record, created: true }
}

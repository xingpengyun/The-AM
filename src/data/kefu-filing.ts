import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'

export interface FilingFileItem {
  name: string
  size: number
  type: string
  dataUrl: string
}

export interface StoreFilingRecord {
  storeId: string
  status: 'draft' | 'submitted'
  updatedAt: string
  submittedAt?: string
  submittedBy?: string
  /* 一、基础信息 */
  storeName: string
  address: string
  businessPhone: string
  businessHours: string
  openedAt: string
  /* 二、结算信息 */
  businessLicenseFile: FilingFileItem | null
  legalBankAccountFile: FilingFileItem | null
  legalIdFrontFile: FilingFileItem | null
  legalIdBackFile: FilingFileItem | null
  bankName: string
  bankReservedPhone: string
  /* 三、授权信息 */
  authLoginPhone: string
}

const STORAGE_KEY = 'bonbon:kefu-store-filing:v1'

type Listener = () => void
const listeners = new Set<Listener>()

function readAll(): Record<string, StoreFilingRecord> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, StoreFilingRecord>)
      : {}
  } catch {
    return {}
  }
}

let memoryMap: Record<string, StoreFilingRecord> = readAll()

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    memoryMap = readAll()
    emit()
  })
}

function emit(): void {
  for (const fn of listeners) fn()
}

function commit(next: Record<string, StoreFilingRecord>): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    memoryMap = next
    emit()
    return true
  } catch {
    return false
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): Record<string, StoreFilingRecord> {
  return memoryMap
}

export function useStoreFilings(): Record<string, StoreFilingRecord> {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function getStoreFiling(storeId: string): StoreFilingRecord | undefined {
  return memoryMap[storeId]
}

export function saveStoreFilingDraft(record: StoreFilingRecord): boolean {
  const nextRecord: StoreFilingRecord = {
    ...record,
    status: 'draft',
    updatedAt: new Date().toISOString()
  }
  return commit({ ...memoryMap, [record.storeId]: nextRecord })
}

export function submitStoreFilingToOnline(
  record: StoreFilingRecord,
  submittedBy?: string
): boolean {
  const now = new Date().toISOString()
  const nextRecord: StoreFilingRecord = {
    ...record,
    status: 'submitted',
    updatedAt: now,
    submittedAt: now,
    submittedBy
  }
  return commit({ ...memoryMap, [record.storeId]: nextRecord })
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { pushLeadAssignNotification } from '@/data/notifications'

export interface FilingFileItem {
  name: string
  size: number
  type: string
  dataUrl: string
}

export type StoreFilingStatus = 'draft' | 'submitted' | 'completed'

export interface StoreFilingRecord {
  storeId: string
  status: StoreFilingStatus
  updatedAt: string
  submittedAt?: string
  submittedBy?: string
  completedAt?: string
  completedBy?: string
  meituanStoreId?: string
  onlineNote?: string
  returnedAt?: string
  returnedBy?: string
  returnReason?: string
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
    submittedBy,
    returnReason: undefined,
    returnedAt: undefined,
    returnedBy: undefined
  }
  return commit({ ...memoryMap, [record.storeId]: nextRecord })
}

export function completeStoreFiling(
  storeId: string,
  payload?: {
    meituanStoreId?: string
    onlineNote?: string
    completedBy?: string
  }
): StoreFilingRecord | null {
  const existing = memoryMap[storeId]
  if (!existing) return null
  const now = new Date().toISOString()
  const completedBy = payload?.completedBy?.trim() || '云南线上运营部'
  const meituanStoreId = payload?.meituanStoreId?.trim() || undefined
  const onlineNote = payload?.onlineNote?.trim() || undefined
  const nextRecord: StoreFilingRecord = {
    ...existing,
    status: 'completed',
    updatedAt: now,
    completedAt: now,
    completedBy,
    meituanStoreId,
    onlineNote,
    returnReason: undefined,
    returnedAt: undefined,
    returnedBy: undefined
  }
  if (!commit({ ...memoryMap, [storeId]: nextRecord })) return null

  const noteParts = ['美团建档已完成']
  if (meituanStoreId) noteParts.push(`门店ID：${meituanStoreId}`)
  if (onlineNote) noteParts.push(onlineNote)

  pushLeadAssignNotification({
    recipientName: '客服部',
    targetRole: 'kefu_team',
    kind: 'kefu_handoff',
    dept: 'kefu',
    targetPath: '/dept/kefu?stage=s5',
    caseId: `filing-done-${storeId}`,
    customerTitle: existing.storeName,
    assignedBy: completedBy,
    note: noteParts.join(' · ')
  })

  return nextRecord
}

export function returnStoreFilingToKefu(
  storeId: string,
  reason: string,
  returnedBy?: string
): StoreFilingRecord | null {
  const existing = memoryMap[storeId]
  if (!existing) return null
  const now = new Date().toISOString()
  const operator = returnedBy?.trim() || '云南线上运营部'
  const cleanReason = reason.trim()
  const nextRecord: StoreFilingRecord = {
    ...existing,
    status: 'draft',
    updatedAt: now,
    returnedAt: now,
    returnedBy: operator,
    returnReason: cleanReason || '资料需补充'
  }
  if (!commit({ ...memoryMap, [storeId]: nextRecord })) return null

  pushLeadAssignNotification({
    recipientName: '客服部',
    targetRole: 'kefu_team',
    kind: 'kefu_handoff',
    dept: 'kefu',
    targetPath: '/dept/kefu?stage=s5',
    caseId: `filing-return-${storeId}`,
    customerTitle: existing.storeName,
    assignedBy: operator,
    note: `美团建档资料退回补充：${cleanReason || '请核对资料后重新提交'}`
  })

  return nextRecord
}

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'

export interface LocationComment {
  id: string
  author: string
  roleLabel: string
  content: string
  createdAt: string
}

export interface LocationReviewItem {
  id: string
  mallName: string
  address: string
  province: string
  city: string
  lng: number
  lat: number
  submitter: string
  supervisor: string
  remark?: string
  status: 'pending' | 'reviewed'
  comments: LocationComment[]
  createdAt: string
  updatedAt: string
}

const STORAGE_KEY = 'bonbon.location-reviews.v1'

let cachedRaw: string | null = null
let cachedList: LocationReviewItem[] = []
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedRaw = null
    emitChange()
  })
}

function readAll(): LocationReviewItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === cachedRaw) return cachedList
    cachedRaw = raw
    if (!raw) {
      cachedList = []
      return cachedList
    }
    const parsed: unknown = JSON.parse(raw)
    cachedList = Array.isArray(parsed) ? (parsed as LocationReviewItem[]) : []
    return cachedList
  } catch {
    return []
  }
}

function writeAll(list: LocationReviewItem[]): void {
  const raw = JSON.stringify(list)
  try {
    window.localStorage.setItem(STORAGE_KEY, raw)
  } catch {
    /* 忽略存储异常 */
  }
  cachedRaw = raw
  cachedList = list
  emitChange()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useLocationReviews(): LocationReviewItem[] {
  return useSyncExternalStore(subscribe, readAll, () => [])
}

export function addLocationReview(
  input: Omit<LocationReviewItem, 'id' | 'status' | 'comments' | 'createdAt' | 'updatedAt'>
): LocationReviewItem {
  const now = new Date().toISOString()
  const item: LocationReviewItem = {
    ...input,
    id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status: 'pending',
    comments: [],
    createdAt: now,
    updatedAt: now
  }
  writeAll([item, ...readAll()])
  return item
}

export function addLocationComment(
  id: string,
  comment: Omit<LocationComment, 'id' | 'createdAt'>
): LocationReviewItem | null {
  const now = new Date().toISOString()
  let updatedItem: LocationReviewItem | null = null
  const next = readAll().map((item) => {
    if (item.id !== id) return item
    const nextComment: LocationComment = {
      ...comment,
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now
    }
    updatedItem = {
      ...item,
      status: 'reviewed',
      comments: [...item.comments, nextComment],
      updatedAt: now
    }
    return updatedItem
  })
  if (updatedItem) writeAll(next)
  return updatedItem
}

export function removeLocationReview(id: string): void {
  writeAll(readAll().filter((item) => item.id !== id))
}

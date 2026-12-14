/*
 * 培训管理（课件上传、分类编排、移动端课程预览）本地持久化 Store
 * ------------------------------------------------------------------
 * 1. 已保存的分类与课件列表持久化至 localStorage，左侧「课程预览」与外部员工
 *    登录端均读取已保存（published）数据。
 * 2. 上传的视频 / PDF 文件通过 URL.createObjectURL 缓存在内存 Map 中，保证大文件
 *    不撑爆 localStorage 配额，且在当前会话内可直接在移动端预览中播放视频 / 查看 PDF。
 */

import { useSyncExternalStore } from 'react'
import { uploadCloudFile } from '@/api/cloud-upload'
import type { CourseCategory, CourseTone, CoursewareItem, CoursewareType } from '@/types/domain'

const STORAGE_KEY = 'bonbon.course-manage.v2'
const MEDIA_DB_NAME = 'bonbon.course-media.v1'
const MEDIA_STORE_NAME = 'blobs'
const CLOUD_MEDIA_URLS_KEY = 'bonbon:media-cloud-urls:v1'

export interface CourseManageState {
  categories: CourseCategory[]
  courses: CoursewareItem[]
  lastSavedAt: string
}

const sessionMediaUrls = new Map<string, string>()

function readCloudMediaUrls(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(CLOUD_MEDIA_URLS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function writeCloudMediaUrl(courseId: string, url: string | null): void {
  try {
    const next = { ...readCloudMediaUrls() }
    if (url) {
      next[courseId] = url
    } else {
      delete next[courseId]
    }
    window.localStorage.setItem(CLOUD_MEDIA_URLS_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
}

for (const [id, cloudUrl] of Object.entries(readCloudMediaUrls())) {
  if (cloudUrl) sessionMediaUrls.set(id, cloudUrl)
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(MEDIA_DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function persistMediaBlob(key: string, blob: Blob): Promise<void> {
  const db = await openMediaDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
      tx.objectStore(MEDIA_STORE_NAME).put(blob, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

async function deletePersistedMediaBlob(key: string): Promise<void> {
  const db = await openMediaDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
      tx.objectStore(MEDIA_STORE_NAME).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

export function registerSessionMediaUrl(courseId: string, url: string, file?: Blob): void {
  const prev = sessionMediaUrls.get(courseId)
  if (prev && prev !== url && prev.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(prev)
    } catch {
      /* ignore revoke errors */
    }
  }
  sessionMediaUrls.set(courseId, url)
  if (file) {
    void persistMediaBlob(courseId, file)
    const isVideo =
      file instanceof File
        ? inferCourseTypeFromFile(file.name, file.type) === 'video'
        : file.type.startsWith('video/')
    const fallbackName = file instanceof File && file.name ? file.name : `${courseId}.bin`
    void uploadCloudFile(file, isVideo ? 'videos' : 'courses', fallbackName).then((uploaded) => {
      if (!uploaded) return
      writeCloudMediaUrl(courseId, uploaded.url)
      const prevUrl = sessionMediaUrls.get(courseId)
      if (prevUrl && prevUrl !== uploaded.url && prevUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prevUrl)
        } catch {
          /* ignore revoke errors */
        }
      }
      sessionMediaUrls.set(courseId, uploaded.url)
      if (cachedState.courses.some((c) => c.id === courseId)) {
        commitState({
          ...cachedState,
          courses: cachedState.courses.map((c) =>
            c.id === courseId ? { ...c, mediaUrl: uploaded.url } : c
          )
        })
      } else {
        cachedState = { ...cachedState }
        emitChange()
      }
    })
  }
}

export function removeSessionMediaUrl(courseId: string): void {
  const prev = sessionMediaUrls.get(courseId)
  if (prev && prev.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(prev)
    } catch {
      /* ignore revoke errors */
    }
  }
  sessionMediaUrls.delete(courseId)
  writeCloudMediaUrl(courseId, null)
  void deletePersistedMediaBlob(courseId)
}

export function resolveCourseMediaUrl(course: Pick<CoursewareItem, 'id' | 'mediaUrl'>): string | undefined {
  return sessionMediaUrls.get(course.id) ?? course.mediaUrl
}

const initialCategories: CourseCategory[] = [
  { id: 'cat-store-skills', name: '门店技巧管理', tone: 'blue' },
  { id: 'cat-online-ops', name: '线上运营', tone: 'mint' },
  { id: 'cat-front-sop', name: '前厅操作标准sop', tone: 'lavender' },
  { id: 'cat-product-sop', name: '产品制作标准sop', tone: 'coral' },
  { id: 'cat-food-safety', name: '食品安全与门店安全', tone: 'lemon' },
  { id: 'cat-law-study', name: '法律法规学习', tone: 'blue' },
  { id: 'cat-equip-maint', name: '设备维护保养', tone: 'mint' },
  { id: 'cat-direct-soc', name: '阿蛮直营SOC', tone: 'lavender' },
  { id: 'cat-beef-thaw', name: '冷冻牛肉片缓化SOP', tone: 'coral' },
  { id: 'cat-takeout-launch', name: '外卖上线标准及流程', tone: 'lemon' },
  { id: 'cat-online-training', name: '线上专项培训', tone: 'blue' },
  { id: 'cat-takeout-pack', name: '外卖打包流程SOP', tone: 'mint' }
]

const initialCourses: CoursewareItem[] = []

function formatNow(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function defaultState(): CourseManageState {
  return {
    categories: initialCategories,
    courses: initialCourses,
    lastSavedAt: '2026-12-03 16:20'
  }
}

function loadState(): CourseManageState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<CourseManageState>
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.courses)) {
      return defaultState()
    }
    return {
      categories: parsed.categories,
      courses: parsed.courses,
      lastSavedAt: typeof parsed.lastSavedAt === 'string' ? parsed.lastSavedAt : formatNow()
    }
  } catch {
    return defaultState()
  }
}

let cachedState: CourseManageState = loadState()
const listeners = new Set<() => void>()

function emitChange(): void {
  listeners.forEach((fn) => fn())
}

/* 启动时从浏览器 IndexedDB 自动恢复已上传的视频 / 文档 / 海报，刷新与重启浏览器不丢失 */
async function hydrateMediaFromIndexedDB(): Promise<void> {
  const db = await openMediaDb()
  if (!db) return
  let restoredAny = false
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly')
      const req = tx.objectStore(MEDIA_STORE_NAME).openCursor()
      req.onsuccess = () => {
        const cursor = req.result
        if (!cursor) {
          resolve()
          return
        }
        const key = String(cursor.key)
        const val = cursor.value
        if (val instanceof Blob && !sessionMediaUrls.has(key)) {
          sessionMediaUrls.set(key, URL.createObjectURL(val))
          restoredAny = true
        }
        cursor.continue()
      }
      req.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
  if (restoredAny) {
    cachedState = { ...cachedState }
    emitChange()
  }
}

void hydrateMediaFromIndexedDB()

function commitState(next: CourseManageState): void {
  cachedState = next
  try {
    const serializableCourses = next.courses.map((c) => ({
      ...c,
      mediaUrl: c.mediaUrl?.startsWith('blob:') ? undefined : c.mediaUrl,
      posterUrl: c.posterUrl?.startsWith('blob:') ? undefined : c.posterUrl,
      attachments: c.attachments?.map((att) => ({
        ...att,
        mediaUrl: att.mediaUrl?.startsWith('blob:') ? undefined : att.mediaUrl,
        videoUrl: att.videoUrl?.startsWith('blob:') ? undefined : att.videoUrl
      }))
    }))
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...next,
        courses: serializableCourses
      })
    )
  } catch {
    /* ignore storage quota errors */
  }
  emitChange()
}

export function useCourseManageStore(): CourseManageState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => cachedState,
    () => cachedState
  )
}

export function saveCourseManageLayout(
  categories: CourseCategory[],
  courses: CoursewareItem[]
): CourseManageState {
  const next: CourseManageState = {
    categories: categories.map((c) => ({ ...c })),
    courses: courses.map((c) => ({ ...c })),
    lastSavedAt: formatNow()
  }
  commitState(next)
  return next
}

export function resetCourseManageDemo(): void {
  commitState(defaultState())
}

export function inferCourseTypeFromFile(fileName: string, mimeType = ''): CoursewareType {
  const lower = fileName.toLowerCase()
  if (mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi)$/.test(lower)) {
    return 'video'
  }
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    return 'pdf'
  }
  return 'doc'
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '1.0 MB'
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const courseToneOrder: CourseTone[] = ['blue', 'mint', 'lavender', 'coral', 'lemon']

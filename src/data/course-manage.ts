/*
 * 培训管理（课件上传、分类编排、移动端课程预览）本地持久化 Store
 * ------------------------------------------------------------------
 * 1. 已保存的分类与课件列表持久化至 localStorage，左侧「课程预览」与外部员工
 *    登录端均读取已保存（published）数据。
 * 2. 上传的视频 / PDF 文件通过 URL.createObjectURL 缓存在内存 Map 中，保证大文件
 *    不撑爆 localStorage 配额，且在当前会话内可直接在移动端预览中播放视频 / 查看 PDF。
 */

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { uploadCloudFile } from '@/api/cloud-upload'
import { toast } from '@/lib/toast'
import type { CourseCategory, CourseTone, CoursewareItem, CoursewareType } from '@/types/domain'

export type CourseEditionKey = 'new_tier' | 'old_tier'

export interface CourseEditionMeta {
  key: CourseEditionKey
  label: string
  shortLabel: string
  tiersLabel: string
}

export const COURSE_EDITIONS: CourseEditionMeta[] = [
  {
    key: 'new_tier',
    label: '新版菜单组',
    shortLabel: '新一线/二/三线',
    tiersLabel: '新一线 · 新二线 · 新三线'
  },
  {
    key: 'old_tier',
    label: '旧版菜单组',
    shortLabel: '旧一线/二/三线',
    tiersLabel: '旧一线 · 旧二线 · 旧三线'
  }
]

export function resolveCourseEditionByMenuPricing(menuPricing?: string): CourseEditionKey {
  const val = (menuPricing ?? '').trim()
  if (val === '旧一线' || val === '旧二线' || val === '旧三线' || val.startsWith('旧')) {
    return 'old_tier'
  }
  return 'new_tier'
}

const EDITION_STORAGE_KEYS: Record<CourseEditionKey, string> = {
  new_tier: 'bonbon.course-manage.v2',
  old_tier: 'bonbon.course-manage.old-tier.v1'
}
const MEDIA_DB_NAME = 'bonbon.course-media.v1'
const MEDIA_STORE_NAME = 'blobs'
const CLOUD_MEDIA_URLS_KEY = 'bonbon:media-cloud-urls:v1'

export interface CourseManageState {
  categories: CourseCategory[]
  courses: CoursewareItem[]
  lastSavedAt: string
}

export type MediaUploadStatus = 'uploading' | 'uploaded' | 'error'

export interface MediaUploadProgress {
  status: MediaUploadStatus
  percent?: number
  error?: string
}

const sessionMediaUrls = new Map<string, string>()
const mediaUploadStatuses = new Map<string, MediaUploadProgress>()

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

function isRemoteUrl(url: string | undefined): url is string {
  return Boolean(url && /^(https?:\/\/|\/api\/uploads\/)/i.test(url))
}

function getKnownCloudUrl(mediaKey: string): string | undefined {
  const inSession = sessionMediaUrls.get(mediaKey)
  if (isRemoteUrl(inSession)) return inSession
  const inStorage = readCloudMediaUrls()[mediaKey]
  if (isRemoteUrl(inStorage)) {
    sessionMediaUrls.set(mediaKey, inStorage)
    return inStorage
  }
  return undefined
}

function patchCoursesWithCloudUrl(
  courses: CoursewareItem[],
  mediaKey: string,
  cloudUrl: string
): { courses: CoursewareItem[]; changed: boolean } {
  let changed = false
  const nextCourses = courses.map((c) => {
    let courseChanged = false
    let nextCourse = c

    if (c.id === mediaKey && c.mediaUrl !== cloudUrl) {
      nextCourse = { ...nextCourse, mediaUrl: cloudUrl }
      courseChanged = true
    }
    if (`${c.id}-poster` === mediaKey && c.posterUrl !== cloudUrl) {
      nextCourse = { ...nextCourse, posterUrl: cloudUrl }
      courseChanged = true
    }
    if (c.attachments && c.attachments.length > 0) {
      let attListChanged = false
      const nextAttachments = c.attachments.map((att) => {
        let nextAtt = att
        if (att.id === mediaKey && att.mediaUrl !== cloudUrl) {
          nextAtt = { ...nextAtt, mediaUrl: cloudUrl }
          attListChanged = true
        }
        if (`${att.id}-video` === mediaKey && att.videoUrl !== cloudUrl) {
          nextAtt = { ...nextAtt, videoUrl: cloudUrl }
          attListChanged = true
        }
        return nextAtt
      })
      if (attListChanged) {
        nextCourse = { ...nextCourse, attachments: nextAttachments }
        courseChanged = true
      }
    }

    if (courseChanged) changed = true
    return nextCourse
  })

  return { courses: nextCourses, changed }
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
    const isPoster = courseId.endsWith('-poster') || file.type.startsWith('image/')
    const fallbackName = file instanceof File && file.name ? file.name : `${courseId}.bin`
    const displayName =
      file instanceof File && file.name
        ? file.name.replace(/\.[^.]+$/, '') || file.name
        : isVideo
          ? '视频'
          : isPoster
            ? '主题海报'
            : '文档'
    mediaUploadStatuses.set(courseId, { status: 'uploading', percent: 0 })
    refreshCachedRefs()
    emitChange()
    toast(
      isVideo
        ? `正在上传视频「${displayName}」至腾讯云，请勿关闭页面…`
        : isPoster
          ? '正在上传主题海报至腾讯云…'
          : `正在上传文档「${displayName}」至腾讯云，请勿关闭页面…`,
      'info'
    )
    let lastError = ''
    void uploadCloudFile(file, isVideo ? 'videos' : 'courses', fallbackName, {
      onProgress: (percent) => {
        const current = mediaUploadStatuses.get(courseId)
        if (!current || current.status !== 'uploading' || current.percent !== percent) {
          mediaUploadStatuses.set(courseId, { status: 'uploading', percent })
          refreshCachedRefs()
          emitChange()
        }
      },
      onError: (reason) => {
        lastError = reason
      }
    }).then((uploaded) => {
      if (!uploaded) {
        mediaUploadStatuses.set(courseId, {
          status: 'error',
          error: lastError || '云端上传未成功'
        })
        refreshCachedRefs()
        emitChange()
        toast(
          lastError
            ? `云端上传失败：${lastError}`
            : '云端上传未成功（仅保存在当前电脑，手机端暂不可见）',
          'error'
        )
        return
      }
      writeCloudMediaUrl(courseId, uploaded.url)
      mediaUploadStatuses.set(courseId, { status: 'uploaded', percent: 100 })
      const prevUrl = sessionMediaUrls.get(courseId)
      if (prevUrl && prevUrl !== uploaded.url && prevUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prevUrl)
        } catch {
          /* ignore revoke errors */
        }
      }
      sessionMediaUrls.set(courseId, uploaded.url)
      let patchedAny = false
      for (const ed of ['new_tier', 'old_tier'] as const) {
        const patched = patchCoursesWithCloudUrl(cachedStates[ed].courses, courseId, uploaded.url)
        if (patched.changed) {
          patchedAny = true
          commitState(ed, {
            ...cachedStates[ed],
            courses: patched.courses
          })
        }
      }
      if (!patchedAny) {
        refreshCachedRefs()
        emitChange()
      }
      toast(
        isVideo
          ? `视频「${displayName}」上传成功，手机端刷新即可观看`
          : isPoster
            ? '主题海报上传成功，手机端刷新即可查看'
            : `文档「${displayName}」上传成功，手机端刷新即可查看`,
        'success'
      )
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
  mediaUploadStatuses.delete(courseId)
  writeCloudMediaUrl(courseId, null)
  void deletePersistedMediaBlob(courseId)
}

export function getCourseMediaUploadStatus(
  mediaKey: string,
  fallbackUrl?: string
): MediaUploadProgress | null {
  const progress = mediaUploadStatuses.get(mediaKey)
  if (progress) return progress
  if (isRemoteUrl(getKnownCloudUrl(mediaKey) ?? fallbackUrl)) {
    return { status: 'uploaded', percent: 100 }
  }
  return null
}

export function resolveCourseMediaUrl(course: Pick<CoursewareItem, 'id' | 'mediaUrl'>): string | undefined {
  const sessionUrl = sessionMediaUrls.get(course.id)
  if (sessionUrl) return sessionUrl
  const cloudUrl = getKnownCloudUrl(course.id)
  if (cloudUrl) return cloudUrl
  return course.mediaUrl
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

function loadState(edition: CourseEditionKey): CourseManageState {
  try {
    const raw = window.localStorage.getItem(EDITION_STORAGE_KEYS[edition])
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

const cachedStates: Record<CourseEditionKey, CourseManageState> = {
  new_tier: loadState('new_tier'),
  old_tier: loadState('old_tier')
}
const listeners = new Set<() => void>()

function refreshCachedRefs(): void {
  cachedStates.new_tier = { ...cachedStates.new_tier }
  cachedStates.old_tier = { ...cachedStates.old_tier }
}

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
    refreshCachedRefs()
    emitChange()
  }
}

void hydrateMediaFromIndexedDB()

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    for (const [id, cloudUrl] of Object.entries(readCloudMediaUrls())) {
      if (cloudUrl) sessionMediaUrls.set(id, cloudUrl)
    }
    cachedStates.new_tier = loadState('new_tier')
    cachedStates.old_tier = loadState('old_tier')
    emitChange()
  })
}

function resolveSerializableUrl(mediaKey: string, currentUrl: string | undefined): string | undefined {
  if (isRemoteUrl(currentUrl)) return currentUrl
  return getKnownCloudUrl(mediaKey)
}

function commitState(edition: CourseEditionKey, next: CourseManageState): void {
  const serializableCourses = next.courses.map((c) => ({
    ...c,
    mediaUrl: resolveSerializableUrl(c.id, c.mediaUrl),
    posterUrl: resolveSerializableUrl(`${c.id}-poster`, c.posterUrl),
    attachments: c.attachments?.map((att) => ({
      ...att,
      mediaUrl: resolveSerializableUrl(att.id, att.mediaUrl),
      videoUrl: resolveSerializableUrl(`${att.id}-video`, att.videoUrl)
    }))
  }))
  const normalizedState: CourseManageState = {
    ...next,
    courses: serializableCourses
  }
  cachedStates[edition] = normalizedState
  try {
    window.localStorage.setItem(EDITION_STORAGE_KEYS[edition], JSON.stringify(normalizedState))
  } catch {
    /* ignore storage quota errors */
  }
  emitChange()
}

export function useCourseManageStore(edition: CourseEditionKey = 'new_tier'): CourseManageState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => cachedStates[edition],
    () => cachedStates[edition]
  )
}

export function saveCourseManageLayout(
  categories: CourseCategory[],
  courses: CoursewareItem[],
  edition: CourseEditionKey = 'new_tier'
): CourseManageState {
  const next: CourseManageState = {
    categories: categories.map((c) => ({ ...c })),
    courses: courses.map((c) => ({ ...c })),
    lastSavedAt: formatNow()
  }
  commitState(edition, next)
  return next
}

export function resetCourseManageDemo(edition: CourseEditionKey = 'new_tier'): void {
  commitState(edition, defaultState())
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

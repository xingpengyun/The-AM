/*
 * 培训管理（课件上传、分类编排、移动端课程预览）本地持久化 Store
 * ------------------------------------------------------------------
 * 1. 已保存的分类与课件列表持久化至 localStorage，左侧「课程预览」与外部员工
 *    登录端均读取已保存（published）数据。
 * 2. 上传的视频 / PDF 文件通过 URL.createObjectURL 缓存在内存 Map 中，保证大文件
 *    不撑爆 localStorage 配额，且在当前会话内可直接在移动端预览中播放视频 / 查看 PDF。
 */

import { useSyncExternalStore } from 'react'
import type { CourseCategory, CourseTone, CoursewareItem, CoursewareType } from '@/types/domain'

const STORAGE_KEY = 'bonbon.course-manage.v2'

export interface CourseManageState {
  categories: CourseCategory[]
  courses: CoursewareItem[]
  lastSavedAt: string
}

const sessionMediaUrls = new Map<string, string>()

export function registerSessionMediaUrl(courseId: string, url: string): void {
  const prev = sessionMediaUrls.get(courseId)
  if (prev && prev !== url && prev.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(prev)
    } catch {
      /* ignore revoke errors */
    }
  }
  sessionMediaUrls.set(courseId, url)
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

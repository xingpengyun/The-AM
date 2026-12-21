import { useSyncExternalStore } from 'react'

/*
 * 全局桌面端视距缩放（UI Scale）偏好：
 * - 默认 'auto'：在桌面端（>= 1024px）以 ~1720px 宽屏视距为基准，
 *   按视口宽度温和缩放至 0.78–1.00，确保不同分辨率 / Windows 125%–150% 缩放下
 *   都能保持一致的舒展信息密度。
 * - 用户可随时在顶栏切换为 85% / 92% / 100% / 110% 或恢复自适应。
 */
export type UiScalePreference = 'auto' | 'compact' | 'comfort' | 'standard' | 'large'

export interface UiScaleOption {
  value: UiScalePreference
  label: string
  zoom: number | null
}

export const UI_SCALE_OPTIONS: readonly UiScaleOption[] = [
  { value: 'auto', label: '默认 · 90%', zoom: 0.9 },
  { value: 'compact', label: '紧凑 · 85%', zoom: 0.85 },
  { value: 'comfort', label: '舒适 · 90%', zoom: 0.9 },
  { value: 'standard', label: '标准 · 100%', zoom: 1.0 },
  { value: 'large', label: '大号 · 110%', zoom: 1.1 }
] as const

const STORAGE_KEY = 'bonbon.ui-scale.v2'
const DEFAULT_DESKTOP_ZOOM = 0.9
const DESKTOP_BREAKPOINT = 1024

const listeners = new Set<() => void>()
let pref: UiScalePreference = 'auto'
let effectiveZoom = 1
let initialized = false
let rafId = 0

function isValidPref(val: string | null): val is UiScalePreference {
  return (
    val === 'auto' ||
    val === 'compact' ||
    val === 'comfort' ||
    val === 'standard' ||
    val === 'large'
  )
}

function readSavedPref(): UiScalePreference {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return isValidPref(raw) ? raw : 'auto'
  } catch {
    return 'auto'
  }
}

function computeZoom(nextPref: UiScalePreference): number {
  if (typeof window === 'undefined') return 1
  if (window.innerWidth < DESKTOP_BREAKPOINT) return 1
  if (nextPref === 'compact') return 0.85
  if (nextPref === 'comfort') return 0.9
  if (nextPref === 'standard') return 1.0
  if (nextPref === 'large') return 1.1
  // auto（默认）：桌面端在浏览器 100% 缩放下固定等同 90% 视距
  return DEFAULT_DESKTOP_ZOOM
}

function applyScale(nextPref: UiScalePreference): void {
  const nextZoom = computeZoom(nextPref)
  effectiveZoom = nextZoom
  const root = document.documentElement
  root.dataset.uiScale = nextPref
  root.style.setProperty('--ui-zoom', String(nextZoom))
  root.style.setProperty('--ui-inv-zoom', String(Math.round((1 / nextZoom) * 10000) / 10000))
}

function notify(): void {
  listeners.forEach((fn) => fn())
}

function handleResize(): void {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(() => {
    rafId = 0
    const prev = effectiveZoom
    applyScale(pref)
    if (prev !== effectiveZoom) notify()
  })
}

export function initUiScale(): void {
  if (initialized) return
  initialized = true
  pref = readSavedPref()
  applyScale(pref)
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleResize, { passive: true })
  }
}

export function setUiScalePreference(next: UiScalePreference): void {
  pref = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
  applyScale(pref)
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useUiScalePreference(): UiScalePreference {
  return useSyncExternalStore(subscribe, () => pref, () => 'auto')
}

export function useEffectiveUiZoom(): number {
  return useSyncExternalStore(subscribe, () => effectiveZoom, () => 1)
}

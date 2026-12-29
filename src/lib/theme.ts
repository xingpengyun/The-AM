import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

/*
 * 登录页与工作区主题保持双向同步：在登录页或工作区任意一处切换浅色/深色，
 * 都会同步持久化并生效，避免登录页选了深色进系统又弹回浅色。
 */
export type Theme = 'light' | 'dark'
export type ThemePreference = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'bonbon.theme.v1'
const WORKSPACE_STORAGE_KEY = 'bonbon.workspace-theme.v1'

const listeners = new Set<() => void>()
const workspaceListeners = new Set<() => void>()
let current: Theme = 'light'
let workspacePref: ThemePreference = 'light'
let workspaceCurrent: Theme = 'light'
let workspaceActive = false
let initialized = false

function getSystemTheme(): Theme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function resolveWorkspacePref(pref: ThemePreference): Theme {
  return pref === 'system' ? getSystemTheme() : pref
}

function readSaved(key: string): Theme | null {
  try {
    const saved = localStorage.getItem(key)
    return saved === 'dark' || saved === 'light' ? saved : null
  } catch {
    return null
  }
}

function readSavedPref(key: string): ThemePreference | null {
  try {
    const saved = localStorage.getItem(key)
    return saved === 'dark' || saved === 'light' || saved === 'system' ? saved : null
  } catch {
    return null
  }
}

function persist(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
}

function apply(next: Theme): void {
  const root = document.documentElement
  root.dataset.theme = next
  root.classList.toggle('dark', next === 'dark')
  root.style.colorScheme = next

  const themeBg = next === 'dark' ? '#09090b' : '#ffffff'
  root.style.backgroundColor = themeBg
  if (document.body) {
    document.body.style.backgroundColor = themeBg
  }
  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (metaTheme) {
    metaTheme.content = themeBg
  }
  const metaStatus = document.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-status-bar-style"]'
  )
  if (metaStatus) {
    metaStatus.content = next === 'dark' ? 'black-translucent' : 'default'
  }
}

function emit(listenersToNotify: Set<() => void>): void {
  listenersToNotify.forEach((listener) => listener())
}

export function initTheme(): void {
  if (initialized) return
  initialized = true
  current = readSaved(STORAGE_KEY) ?? 'light'
  apply(current)
  /* 多标签页同步；工作区激活时只更新各自的暂存值 */
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      const next = event.newValue === 'dark' ? 'dark' : 'light'
      if (next === current) return
      current = next
      if (!workspaceActive) apply(next)
      emit(listeners)
      return
    }
    if (event.key !== WORKSPACE_STORAGE_KEY) return
    const nextPref: ThemePreference =
      event.newValue === 'dark' || event.newValue === 'system' ? event.newValue : 'light'
    const nextResolved = resolveWorkspacePref(nextPref)
    if (nextPref === workspacePref && nextResolved === workspaceCurrent) return
    workspacePref = nextPref
    workspaceCurrent = nextResolved
    if (workspaceActive) apply(nextResolved)
    emit(workspaceListeners)
  })

  /* 监听操作系统深浅色切换，偏好为「跟随系统」时实时生效 */
  if (typeof window !== 'undefined' && window.matchMedia) {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onSystemChange = () => {
      if (workspacePref !== 'system') return
      const nextResolved = getSystemTheme()
      if (nextResolved === workspaceCurrent) return
      workspaceCurrent = nextResolved
      if (workspaceActive) apply(nextResolved)
      emit(workspaceListeners)
    }
    mql.addEventListener('change', onSystemChange)
  }
}

export function activateWorkspaceTheme(): void {
  workspacePref = readSavedPref(WORKSPACE_STORAGE_KEY) ?? readSaved(STORAGE_KEY) ?? 'light'
  workspaceCurrent = resolveWorkspacePref(workspacePref)
  current = workspaceCurrent
  workspaceActive = true
  document.body.classList.add('workspace-active')
  apply(workspaceCurrent)
  emit(listeners)
  emit(workspaceListeners)
}

export function deactivateWorkspaceTheme(): void {
  workspaceActive = false
  document.body.classList.remove('workspace-active')
  apply(current)
}

export function getTheme(): Theme {
  return current
}

export function setTheme(next: Theme): void {
  if (next === current && next === workspaceCurrent && workspacePref === next) return
  current = next
  workspacePref = next
  workspaceCurrent = next
  apply(next)
  emit(listeners)
  emit(workspaceListeners)
  queueMicrotask(() => {
    persist(STORAGE_KEY, next)
    persist(WORKSPACE_STORAGE_KEY, next)
  })
}

function runThemeTransition(originSelector: string, nextDark: boolean, commit: () => void): void {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => {
      finished: Promise<void>
    }
  }
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    commit()
    return
  }

  /* 动效原点取主题按钮中心：切深色时从按钮向外扩散（开），切浅色时旧深色向按钮收缩（收） */
  const rect = document.querySelector<HTMLElement>(originSelector)?.getBoundingClientRect()
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 48
  const y = rect ? rect.top + rect.height / 2 : 36
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  const root = document.documentElement
  const dirClass = nextDark ? 'theme-to-dark' : 'theme-to-light'
  root.style.setProperty('--theme-origin-x', `${x}px`)
  root.style.setProperty('--theme-origin-y', `${y}px`)
  root.style.setProperty('--theme-radius', `${Math.ceil(radius)}px`)
  root.classList.add('theme-switching', dirClass)

  try {
    const transition = doc.startViewTransition(() => flushSync(commit))
    void transition.finished
      .catch(() => {})
      .finally(() => root.classList.remove('theme-switching', 'theme-to-dark', 'theme-to-light'))
  } catch {
    root.classList.remove('theme-switching', 'theme-to-dark', 'theme-to-light')
    commit()
  }
}

export function toggleTheme(): void {
  const next: Theme = current === 'dark' ? 'light' : 'dark'
  runThemeTransition('.auth-theme-btn, .theme-toggle', next === 'dark', () => setTheme(next))
}

export function getWorkspaceTheme(): Theme {
  return workspaceCurrent
}

export function getWorkspaceThemePreference(): ThemePreference {
  return workspacePref
}

export function setWorkspaceThemePreference(nextPref: ThemePreference): void {
  const nextResolved = resolveWorkspacePref(nextPref)
  if (nextPref === workspacePref && nextResolved === workspaceCurrent && current === nextResolved) {
    return
  }
  workspacePref = nextPref
  workspaceCurrent = nextResolved
  current = nextResolved
  apply(nextResolved)
  emit(listeners)
  emit(workspaceListeners)
  queueMicrotask(() => {
    persist(WORKSPACE_STORAGE_KEY, nextPref)
    persist(STORAGE_KEY, nextResolved)
  })
}

export function setWorkspaceTheme(next: Theme): void {
  setWorkspaceThemePreference(next)
}

export function toggleWorkspaceTheme(): void {
  const next: Theme = workspaceCurrent === 'dark' ? 'light' : 'dark'
  runThemeTransition('.px-theme-toggle', next === 'dark', () => setWorkspaceTheme(next))
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function subscribeWorkspace(listener: () => void): () => void {
  workspaceListeners.add(listener)
  return () => workspaceListeners.delete(listener)
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => 'light')
}

export function useWorkspaceTheme(): Theme {
  return useSyncExternalStore(subscribeWorkspace, getWorkspaceTheme, () => 'light')
}

export function useWorkspaceThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribeWorkspace, getWorkspaceThemePreference, () => 'light')
}

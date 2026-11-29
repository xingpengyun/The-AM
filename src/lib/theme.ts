import { useSyncExternalStore } from 'react'

/*
 * 登录页与工作区主题分别保存：工作区默认浅色（设计规范底色 #f7f8fa），
 * 返回登录页时恢复登录页自身主题。两套令牌都定义在 CSS 里。
 */
export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'bonbon.theme.v1'
const WORKSPACE_STORAGE_KEY = 'bonbon.workspace-theme.v1'

const listeners = new Set<() => void>()
const workspaceListeners = new Set<() => void>()
let current: Theme = 'light'
let workspaceCurrent: Theme = 'light'
let workspaceActive = false
let initialized = false

function readSaved(key: string): Theme | null {
  try {
    const saved = localStorage.getItem(key)
    return saved === 'dark' || saved === 'light' ? saved : null
  } catch {
    return null
  }
}

function persist(key: string, theme: Theme): void {
  try {
    localStorage.setItem(key, theme)
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
}

function apply(next: Theme): void {
  const root = document.documentElement
  root.dataset.theme = next
  root.classList.toggle('dark', next === 'dark')
  root.style.colorScheme = next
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
    const next = event.newValue === 'light' ? 'light' : 'dark'
    if (next === workspaceCurrent) return
    workspaceCurrent = next
    if (workspaceActive) apply(next)
    emit(workspaceListeners)
  })
}

export function activateWorkspaceTheme(): void {
  workspaceCurrent = readSaved(WORKSPACE_STORAGE_KEY) ?? 'light'
  workspaceActive = true
  document.body.classList.add('workspace-active')
  apply(workspaceCurrent)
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
  if (next === current) return
  current = next
  if (!workspaceActive) apply(next)
  persist(STORAGE_KEY, next)
  emit(listeners)
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark')
}

export function getWorkspaceTheme(): Theme {
  return workspaceCurrent
}

export function setWorkspaceTheme(next: Theme): void {
  if (next === workspaceCurrent) return
  workspaceCurrent = next
  apply(next)
  persist(WORKSPACE_STORAGE_KEY, next)
  emit(workspaceListeners)
}

export function toggleWorkspaceTheme(): void {
  setWorkspaceTheme(workspaceCurrent === 'dark' ? 'light' : 'dark')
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

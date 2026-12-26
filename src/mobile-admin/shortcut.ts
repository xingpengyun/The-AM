import { useSyncExternalStore } from 'react'
import type { IconName } from '@/data/icons'
import { departmentByKey, departments } from '@/data/org'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  resolveQuyuRole,
  type Session
} from '@/utils/auth'

export interface MobileQuickShortcutOption {
  key: string
  label: string
  desc: string
  to: string
  icon: IconName
}

const STORAGE_PREFIX = 'bonbon.mobile.quickShortcut.v1:'
const listeners = new Set<() => void>()

function storageKeyFor(session: Session | null): string {
  return `${STORAGE_PREFIX}${session?.username || 'guest'}`
}

export function listQuickShortcutOptions(session: Session | null): MobileQuickShortcutOption[] {
  if (!session) return []
  const options: MobileQuickShortcutOption[] = []

  if (canAccessModule('patrol', session)) {
    options.push({
      key: 'patrol',
      label: '现场巡店',
      desc: '开店 / 线下 / 线上巡检打卡',
      to: '/patrol',
      icon: 'clipboard'
    })
  }
  if (canAccessModule('course_manage', session)) {
    options.push({
      key: 'academy',
      label: '阿蛮学院',
      desc: '门店课程学习与荣誉通行证',
      to: '/course-manage',
      icon: 'graduation'
    })
  }
  if (canAccessStores(session)) {
    options.push({
      key: 'stores',
      label: '全门店台账',
      desc: '跨部门筹建与营业台账',
      to: '/stores',
      icon: 'store'
    })
  }

  const scope = allowedDepartmentsOf(session)
  const visibleDepts =
    !scope || scope.length === 0
      ? departments
      : departments.filter((d) => scope.includes(d.key))

  for (const d of visibleDepts) {
    options.push({
      key: `dept:${d.key}`,
      label: `${d.short}工作台`,
      desc: d.name,
      to: `/dept/${d.key}`,
      icon: 'briefcase'
    })
  }

  return options
}

export function getDefaultQuickShortcutKey(session: Session | null): string {
  if (!session) return 'workbench'
  const quyuRole = resolveQuyuRole(session)
  if (
    canAccessModule('patrol', session) &&
    (quyuRole === 'supervisor' || session.role === 'region_admin' || session.department === 'quyu')
  ) {
    return 'patrol'
  }
  const scope = allowedDepartmentsOf(session)
  const firstDept = scope && scope.length > 0 ? scope[0] : session.department
  if (firstDept && departmentByKey[firstDept]) {
    return `dept:${firstDept}`
  }
  if (canAccessModule('patrol', session)) return 'patrol'
  return 'dept:quyu'
}

function readShortcutKey(): string {
  const session = getSession()
  const fallback = getDefaultQuickShortcutKey(session)
  if (typeof window === 'undefined') return fallback
  try {
    const saved = window.localStorage.getItem(storageKeyFor(session))
    if (!saved) return fallback
    const valid = listQuickShortcutOptions(session)
    if (valid.some((o) => o.key === saved)) return saved
    return fallback
  } catch {
    return fallback
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(STORAGE_PREFIX)) listener()
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage)
    }
  }
}

export function useMobileQuickShortcut(): {
  activeKey: string
  activeOption: MobileQuickShortcutOption | null
  options: MobileQuickShortcutOption[]
} {
  const session = getSession()
  const activeKey = useSyncExternalStore(subscribe, readShortcutKey, readShortcutKey)
  const options = listQuickShortcutOptions(session)
  const activeOption = options.find((o) => o.key === activeKey) ?? options[0] ?? null
  return { activeKey, activeOption, options }
}

export function setMobileQuickShortcut(key: string): void {
  const session = getSession()
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKeyFor(session), key)
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((fn) => fn())
}

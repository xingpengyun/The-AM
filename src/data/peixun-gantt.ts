/*
 * 培训认证（S6）甘特图排期数据与本地持久化 Store
 * ---------------------------------------------
 * 按「筹备中」门店维护培训排期条目，支持增删改、日期平移与按门店筛选。
 */

import { useSyncExternalStore } from 'react'
import type { StoreRecord } from '@/data/stores'

export type PeixunGanttTone = 'coral' | 'amber' | 'emerald' | 'violet' | 'sky'

export interface PeixunGanttItem {
  id: string
  storeId: string
  storeName: string
  title: string
  description: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  tone: PeixunGanttTone
  assignees: string[]
  completed?: boolean
}

export const PEIXUN_TONE_META: Record<
  PeixunGanttTone,
  { label: string; short: string }
> = {
  coral: { label: '建档与开通', short: '紧急/启动' },
  amber: { label: '课程与实操', short: '进行中' },
  emerald: { label: '考核与认证', short: '验收' },
  violet: { label: '带训与督导', short: '协同' },
  sky: { label: '补训与复训', short: '跟进' }
}

const STORAGE_KEY = 'bonbon:peixun-gantt:v1'
const SEEDED_STORES_KEY = 'bonbon:peixun-gantt-seeded:v1'

export function formatDateISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y || 2026, (m || 1) - 1, d || 1)
}

export function addDaysISO(iso: string, delta: number): string {
  const d = parseDateISO(iso)
  d.setDate(d.getDate() + delta)
  return formatDateISO(d)
}

export function diffDaysISO(startIso: string, endIso: string): number {
  const a = parseDateISO(startIso)
  const b = parseDateISO(endIso)
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

function todayISO(): string {
  return formatDateISO(new Date())
}

function buildDefaultDemoItems(): PeixunGanttItem[] {
  const today = todayISO()
  return [
    {
      id: 'px-demo-1',
      storeId: '',
      storeName: '通用模板',
      title: '加盟商建档与培训易开通',
      description: '接收客服移交档案，发放工服并开通线上培训易账号',
      startDate: addDaysISO(today, -4),
      endDate: addDaysISO(today, 0),
      tone: 'coral',
      assignees: ['林教', '陈导', '周助']
    },
    {
      id: 'px-demo-2',
      storeId: '',
      storeName: '通用模板',
      title: '门店带训与实操演练',
      description: '安排带训督导进店，完成出品标准、动线与收银实操训练',
      startDate: addDaysISO(today, -1),
      endDate: addDaysISO(today, 5),
      tone: 'coral',
      assignees: ['陈导', '王督', '林教']
    },
    {
      id: 'px-demo-3',
      storeId: '',
      storeName: '通用模板',
      title: '饮品与烘焙SOP理论课',
      description: '食安规范、原料效期管理与门店核心出品标准集中授课',
      startDate: addDaysISO(today, -2),
      endDate: addDaysISO(today, 1),
      tone: 'amber',
      assignees: ['林教', '赵师']
    },
    {
      id: 'px-demo-4',
      storeId: '',
      storeName: '通用模板',
      title: '店长认证理论与实操初考',
      description: '完成店长岗位笔试与高峰期模拟出杯考核，上传成绩截图',
      startDate: addDaysISO(today, 0),
      endDate: addDaysISO(today, 3),
      tone: 'amber',
      assignees: ['王督', '林教', '李助']
    },
    {
      id: 'px-demo-5',
      storeId: '',
      storeName: '通用模板',
      title: '开业前综合验收与复训闭环',
      description: '核验全员 80 分达标情况，针对薄弱岗位安排补训与区督确认',
      startDate: addDaysISO(today, 4),
      endDate: addDaysISO(today, 8),
      tone: 'violet',
      assignees: ['陈导', '王督']
    },
    {
      id: 'px-demo-6',
      storeId: '',
      storeName: '通用模板',
      title: '首批学员入训报到与物料核对',
      description: '核对学员名单、培训门店排班与教材工服签收记录',
      startDate: addDaysISO(today, -3),
      endDate: addDaysISO(today, 0),
      tone: 'emerald',
      assignees: ['周助', '赵师', '李助']
    }
  ]
}

function buildSeedItemsForStore(store: StoreRecord, indexOffset: number): PeixunGanttItem[] {
  const today = todayISO()
  const shift = (indexOffset % 3) * 2 - 2
  const manager = store.regionalManager?.trim() || '王督'
  const franchisee = store.franchiseeName?.trim() || '店长'
  const shortFranchisee = franchisee.slice(0, 2)
  const shortManager = manager.slice(0, 2)

  return [
    {
      id: `px-${store.id}-1`,
      storeId: store.id,
      storeName: store.name,
      title: `${store.name} · 档案接收与工服开通`,
      description: '确认加盟商资料，发放工服并完成培训易账号初始化',
      startDate: addDaysISO(today, -4 + shift),
      endDate: addDaysISO(today, -1 + shift),
      tone: 'coral',
      assignees: ['林教', shortFranchisee, '周助']
    },
    {
      id: `px-${store.id}-2`,
      storeId: store.id,
      storeName: store.name,
      title: `${store.name} · 门店带训与实操排期`,
      description: '带训督导跟岗教学，覆盖出品 SOP、设备维护与收银动线',
      startDate: addDaysISO(today, -1 + shift),
      endDate: addDaysISO(today, 4 + shift),
      tone: 'amber',
      assignees: ['陈导', shortManager, shortFranchisee]
    },
    {
      id: `px-${store.id}-3`,
      storeId: store.id,
      storeName: store.name,
      title: `${store.name} · 店长与全员考核认证`,
      description: '两次实操与理论考核评分，提交区域督导确认达标',
      startDate: addDaysISO(today, 3 + shift),
      endDate: addDaysISO(today, 6 + shift),
      tone: 'emerald',
      assignees: [shortManager, '林教']
    },
    {
      id: `px-${store.id}-4`,
      storeId: store.id,
      storeName: store.name,
      title: `${store.name} · 开业前复训与闭环验收`,
      description: '针对未达 80 分学员安排补训，输出最终认证结论',
      startDate: addDaysISO(today, 6 + shift),
      endDate: addDaysISO(today, 9 + shift),
      tone: 'violet',
      assignees: ['陈导', '周助', shortManager]
    }
  ]
}

function readItems(): PeixunGanttItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PeixunGanttItem[]) : []
  } catch {
    return []
  }
}

function readSeededIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEDED_STORES_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set()
  } catch {
    return new Set()
  }
}

function saveSeededIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(SEEDED_STORES_KEY, JSON.stringify([...ids]))
  } catch {
    /* ignore */
  }
}

let cachedItems: PeixunGanttItem[] = readItems()
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) fn()
}

function persist(next: PeixunGanttItem[]) {
  cachedItems = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
  emit()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function getSnapshot(): PeixunGanttItem[] {
  return cachedItems
}

export function usePeixunGanttStore(): PeixunGanttItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * 为尚未初始化排期的「筹备中」门店自动播种默认培训排期；
 * 若当前尚无任何筹备中门店且本地也无任何排期，则播种演示排期，避免甘特图空白。
 */
export function ensurePeixunGanttSeed(preparingStores: StoreRecord[]): void {
  const seededIds = readSeededIds()
  let changed = false
  let next = [...cachedItems]

  if (preparingStores.length > 0) {
    // 如果之前仅有演示占位条目，有真实筹备门店后自动替换为门店真实排期
    const onlyDemo = next.length > 0 && next.every((it) => it.id.startsWith('px-demo-'))
    if (onlyDemo) {
      next = []
      changed = true
    }

    preparingStores.forEach((store, idx) => {
      if (!seededIds.has(store.id)) {
        const hasAny = next.some((it) => it.storeId === store.id)
        if (!hasAny) {
          next.push(...buildSeedItemsForStore(store, idx))
          changed = true
        }
        seededIds.add(store.id)
      }
    })

    if (changed) {
      saveSeededIds(seededIds)
      persist(next)
    } else {
      saveSeededIds(seededIds)
    }
    return
  }

  if (next.length === 0 && !seededIds.has('__demo__')) {
    seededIds.add('__demo__')
    saveSeededIds(seededIds)
    persist(buildDefaultDemoItems())
  }
}

export function addPeixunGanttItem(input: Omit<PeixunGanttItem, 'id'>): PeixunGanttItem {
  const item: PeixunGanttItem = {
    ...input,
    id: `px-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  }
  persist([...cachedItems, item])
  return item
}

export function updatePeixunGanttItem(
  id: string,
  patch: Partial<Omit<PeixunGanttItem, 'id'>>
): void {
  persist(
    cachedItems.map((it) => (it.id === id ? { ...it, ...patch } : it))
  )
}

export function deletePeixunGanttItem(id: string): void {
  persist(cachedItems.filter((it) => it.id !== id))
}
